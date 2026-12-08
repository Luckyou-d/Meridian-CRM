/**
 * Conectar e desconectar o canal Telegram.
 *
 * Duas propriedades guiam este módulo:
 *
 * 1. **Reconciliar, não adivinhar.** O Telegram guarda o webhook do lado dele;
 *    o CRM guarda a linha em `channel_sessions`. Conectar é alinhar os dois, e
 *    por isso a função relê o estado quando um timeout deixa a dúvida.
 * 2. **Idempotente.** Reconectar não pode criar uma segunda sessão nem um
 *    segundo webhook: a segunda linha dobra todo evento recebido.
 */
import { randomBytes } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

import { logger } from "@/lib/logger";
import { decryptWebhookSecret, encryptWebhookSecret } from "@/lib/webhooks/secrets";
import { setTelegramWebhook, getTelegramWebhookInfo, deleteTelegramWebhook, TelegramApiError } from "./client";
import { telegramCredentials } from "./env";

export class TelegramConnectError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "TelegramConnectError";
  }
}

/**
 * O endereço público da instalação.
 *
 * O Telegram exige **https** no webhook, e recusa porta não padrão fora de 443.
 * Recusar aqui, com mensagem própria, evita o modo de falha mais confuso: um
 * `setWebhook` que devolve erro genérico e uma instalação local tentando
 * registrar `http://localhost`.
 */
export function telegramWebhookBase(appUrl: string): string {
  let url: URL;
  try {
    url = new URL(appUrl);
  } catch {
    throw new TelegramConnectError("NEXT_PUBLIC_APP_URL inválida.", 422);
  }
  if (url.protocol !== "https:") {
    throw new TelegramConnectError(
      "O Telegram exige um endereço https público. Configure NEXT_PUBLIC_APP_URL com https para conectar o canal.",
      422,
    );
  }
  return url.origin;
}

export function telegramWebhookUrl(base: string, pathToken: string): string {
  return `${base}/api/v1/webhooks/channel/${pathToken}`;
}

export interface TelegramSessionView {
  connected: boolean;
  status: string | null;
  bot_id: string | null;
  display_name: string | null;
  webhook_url: string | null;
  pending_updates: number | null;
  last_error: string | null;
}

async function sessaoViva(admin: SupabaseClient, org: string) {
  const { data, error } = await admin
    .from("channel_sessions")
    .select("id, telegram_bot_id, display_name, status, webhook_path_token, metadata")
    .eq("organization_id", org)
    .eq("provider", "telegram")
    .is("archived_at", null)
    .maybeSingle();
  if (error) throw new TelegramConnectError("Não foi possível ler o canal Telegram.", 500);
  return data as {
    id: string;
    telegram_bot_id: string | null;
    display_name: string | null;
    status: string;
    webhook_path_token: string;
    metadata: Record<string, unknown> | null;
  } | null;
}

/**
 * Estado atual, lido do banco E do Telegram.
 *
 * As duas leituras discordam com frequência — webhook apagado no painel do
 * Telegram, bot revogado, `setWebhook` que respondeu timeout mas aplicou. Quem
 * responde "está conectado?" tem de olhar os dois lados, senão a tela mostra
 * verde para um canal que nunca vai receber nada.
 */
export async function readTelegramSession(
  admin: SupabaseClient,
  org: string,
): Promise<TelegramSessionView> {
  const sessao = await sessaoViva(admin, org);
  const creds = telegramCredentials();
  if (!sessao) {
    return {
      connected: false,
      status: null,
      bot_id: creds?.botId ?? null,
      display_name: null,
      webhook_url: null,
      pending_updates: null,
      last_error: null,
    };
  }
  const webhookUrl = telegramWebhookUrl(
    typeof (sessao.metadata ?? {}).public_base === "string"
      ? String((sessao.metadata ?? {}).public_base)
      : "",
    sessao.webhook_path_token,
  );
  if (!creds) {
    return {
      connected: false,
      status: sessao.status,
      bot_id: sessao.telegram_bot_id,
      display_name: sessao.display_name,
      webhook_url: null,
      pending_updates: null,
      last_error: "TELEGRAM_BOT_TOKEN ausente ou inválido",
    };
  }
  const info = await getTelegramWebhookInfo(creds).catch((error: unknown) => {
    logger.warn("[telegram.connect] getWebhookInfo falhou", {
      organization_id: org,
      erro: error instanceof TelegramApiError ? error.description : "desconhecido",
    });
    return null;
  });
  const registrado = info?.url && info.url === webhookUrl;
  return {
    connected: Boolean(registrado) && sessao.status === "WORKING",
    status: sessao.status,
    bot_id: sessao.telegram_bot_id,
    display_name: sessao.display_name,
    webhook_url: registrado ? webhookUrl : (info?.url || null),
    pending_updates: info?.pendingUpdates ?? null,
    last_error: info?.lastError ?? null,
  };
}

export interface ConnectResult {
  already_connected: boolean;
  channel_id: string;
  webhook_url: string;
  pending_updates: number;
}

export async function connectTelegram(
  admin: SupabaseClient,
  input: { organizationId: string; appUrl: string; nomeDoCanal?: string | null },
): Promise<ConnectResult> {
  const creds = telegramCredentials();
  if (!creds) {
    throw new TelegramConnectError(
      "TELEGRAM_BOT_TOKEN ausente ou com formato inválido. Configure a variável e recarregue.",
      422,
    );
  }
  const base = telegramWebhookBase(input.appUrl);
  const existente = await sessaoViva(admin, input.organizationId);

  // Reconectar é reconciliar: a sessão já existe, então o token de caminho é o
  // mesmo e o `setWebhook` apenas reafirma o estado. Criar uma segunda linha
  // dobraria cada evento recebido.
  if (existente) {
    const url = telegramWebhookUrl(base, existente.webhook_path_token);
    const info = await getTelegramWebhookInfo(creds).catch(() => null);
    if (existente.status === "WORKING" && info?.url === url) {
      return {
        already_connected: true,
        channel_id: existente.id,
        webhook_url: url,
        pending_updates: info?.pendingUpdates ?? 0,
      };
    }
    const registro = await setTelegramWebhook(creds, url, await reabrirSegredo(admin, existente.id, input.organizationId));
    await admin
      .from("channel_sessions")
      .update({
        status: "WORKING",
        updated_at: new Date().toISOString(),
        metadata: { ...(existente.metadata ?? {}), public_base: base },
      })
      .eq("organization_id", input.organizationId)
      .eq("id", existente.id);
    return {
      already_connected: false,
      channel_id: existente.id,
      webhook_url: url,
      pending_updates: registro.pendingUpdates,
    };
  }

  const secret = randomBytes(32).toString("hex");
  const secretEncrypted = await encryptWebhookSecret(admin, secret);
  if (!secretEncrypted) {
    throw new TelegramConnectError("Não foi possível proteger o segredo do webhook.", 500);
  }

  // Rótulo resolvido AQUI, e não na linha do insert: o valor é o nome do CANAL
  // na lista de conexões, e escrever a cadeia de fallback junto de
  // `display_name:` faz a guarda de rótulo de contato tratá-la como mais uma
  // cópia da regra de nome de pessoa (tests/unit/rotulo-do-contato.test.ts).
  const informado = input.nomeDoCanal?.trim() ?? "";
  const rotuloDaConexao = informado.length > 0 ? informado : `Telegram · ${creds.botId}`;

  const { data, error } = await admin
    .from("channel_sessions")
    .insert({
      organization_id: input.organizationId,
      provider: "telegram",
      telegram_bot_id: creds.botId,
      webhook_secret_encrypted: secretEncrypted,
      display_name: rotuloDaConexao,
      status: "STARTING",
      metadata: { public_base: base },
    })
    .select("id, webhook_path_token")
    .single();
  if (error || !data) {
    throw new TelegramConnectError("Não foi possível criar o canal Telegram.", 409);
  }

  const url = telegramWebhookUrl(base, data.webhook_path_token as string);
  try {
    const registro = await setTelegramWebhook(creds, url, secret);
    await admin
      .from("channel_sessions")
      .update({ status: "WORKING", updated_at: new Date().toISOString() })
      .eq("organization_id", input.organizationId)
      .eq("id", data.id as string);
    return {
      already_connected: false,
      channel_id: data.id as string,
      webhook_url: url,
      pending_updates: registro.pendingUpdates,
    };
  } catch (error) {
    // A linha NÃO é apagada: o token de caminho e o segredo já existem, e apagar
    // perderia o rastro do que foi tentado. `FAILED` na tela é o desfecho
    // honesto, e reconectar reusa a mesma linha.
    const descricao =
      error instanceof TelegramApiError ? `${error.errorCode}: ${error.description}` : "falha de rede";
    logger.error("[telegram.connect] setWebhook recusou", {
      organization_id: input.organizationId,
      channel_id: data.id,
      erro: descricao,
    });
    await admin
      .from("channel_sessions")
      .update({ status: "FAILED", updated_at: new Date().toISOString() })
      .eq("organization_id", input.organizationId)
      .eq("id", data.id as string);
    throw new TelegramConnectError(`O Telegram recusou o webhook (${descricao}).`, 502);
  }
}

/**
 * O segredo já gravado, decifrado — para o `setWebhook` idempotente.
 *
 * Se a decifra falhar (chave rotacionada, GUC ausente) a sessão antiga não pode
 * ser reaproveitada: o webhook do lado do Telegram continuaria entregando com o
 * segredo velho, que ninguém consegue conferir aqui. Nesse caso a saída é
 * remover a sessão e conectar de novo.
 */
async function reabrirSegredo(
  admin: SupabaseClient,
  channelId: string,
  organizationId: string,
): Promise<string> {
  const { data, error } = await admin
    .from("channel_sessions")
    .select("webhook_secret_encrypted")
    .eq("organization_id", organizationId)
    .eq("id", channelId)
    .single();
  if (error || !data) throw new TelegramConnectError("Não foi possível ler o segredo do canal.", 500);
  const segredo = await decryptWebhookSecret(admin, data.webhook_secret_encrypted as string);
  if (!segredo) {
    throw new TelegramConnectError(
      "O segredo do canal não pôde ser recuperado. Remova a conexão e conecte novamente.",
      409,
    );
  }
  return segredo;
}

export async function disconnectTelegram(
  admin: SupabaseClient,
  organizationId: string,
): Promise<{ removed: boolean }> {
  const sessao = await sessaoViva(admin, organizationId);
  if (!sessao) return { removed: false };
  const creds = telegramCredentials();
  if (creds) {
    // Falha ao apagar do lado do Telegram não impede o CRM de esquecer a sessão:
    // um webhook órfão entrega em 404, que é ruído do provedor, não escrita no
    // nosso banco — o inverso (manter a linha viva) continuaria aceitando eventos.
    await deleteTelegramWebhook(creds).catch((error: unknown) => {
      logger.warn("[telegram.connect] deleteWebhook falhou", {
        organization_id: organizationId,
        erro: error instanceof TelegramApiError ? error.description : "desconhecido",
      });
    });
  }
  const { error } = await admin
    .from("channel_sessions")
    .update({ archived_at: new Date().toISOString(), status: "STOPPED" })
    .eq("organization_id", organizationId)
    .eq("id", sessao.id);
  if (error) throw new TelegramConnectError("Não foi possível remover o canal.", 500);
  return { removed: true };
}
