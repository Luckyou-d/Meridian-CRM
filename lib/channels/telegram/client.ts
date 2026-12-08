/**
 * O transporte do Bot API. Só isto — nenhuma regra de negócio aqui.
 *
 * Quem decide se pode enviar (janela, cap, horário, retry, throttle) é a cadeia
 * `before_send`; quem decide o que o canal permite é `capabilitiesOf`. Este
 * arquivo traduz envelope → HTTP e devolve o que o Telegram disse.
 */
import type { TelegramCredentials } from "./env";

const API_BASE = "https://api.telegram.org";

/**
 * Curto de propósito: o Telegram responde em centenas de ms, e uma mensagem
 * presa não pode segurar o worker até o timeout do processo.
 */
const TIMEOUT_MS = 15_000;

/**
 * Falha do transporte, com o que o chamador precisa para decidir.
 *
 * `retryAfter` é o único campo que muda COMPORTAMENTO: 429 com `retry_after` é
 * limite de taxa (tentar de novo depois resolve) e não defeito de payload
 * (tentar de novo não resolve). Colapsar os dois faria o retry queimar o
 * orçamento contra uma parede que não cede.
 */
export class TelegramApiError extends Error {
  constructor(
    readonly description: string,
    readonly errorCode: number,
    readonly retryAfter: number | null,
  ) {
    super(description);
    this.name = "TelegramApiError";
  }
}

interface RespostaBotApi<T> {
  ok?: boolean;
  result?: T;
  error_code?: number;
  description?: string;
  parameters?: { retry_after?: number };
}

async function chamar<T>(
  creds: TelegramCredentials,
  metodo: string,
  corpo: Record<string, unknown>,
): Promise<T> {
  const resposta = await fetch(`${API_BASE}/bot${creds.token}/${metodo}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corpo),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  // O Bot API devolve JSON em sucesso E em erro; um 502 de proxy, não. `ok`
  // ausente é tratado como falha, e não como sucesso silencioso.
  const dados = (await resposta.json().catch(() => null)) as RespostaBotApi<T> | null;

  if (!dados || dados.ok !== true) {
    throw new TelegramApiError(
      dados?.description ?? `http_${resposta.status}`,
      dados?.error_code ?? resposta.status,
      dados?.parameters?.retry_after ?? null,
    );
  }
  return dados.result as T;
}

export async function enviarTexto(
  creds: TelegramCredentials,
  chatId: string,
  texto: string,
): Promise<{ messageId: number }> {
  const resultado = await chamar<{ message_id: number }>(creds, "sendMessage", {
    chat_id: chatId,
    text: texto,
    // O CRM manda link cru quando precisa; prévia de página é ruído no inbox.
    disable_web_page_preview: true,
  });
  return { messageId: resultado.message_id };
}

/** "digitando…" — decoração do canal, não parte do envio. */
export async function sinalizarDigitando(
  creds: TelegramCredentials,
  chatId: string,
): Promise<void> {
  await chamar<boolean>(creds, "sendChatAction", { chat_id: chatId, action: "typing" });
}

/**
 * Registro do webhook no Bot API.
 *
 * `secret_token` é o que o Telegram devolve em
 * `X-Telegram-Bot-Api-Secret-Token` a cada entrega — é o ÚNICO material de
 * autenticação da entrada, porque o corpo não é assinado. Quem chama passa um
 * segredo gerado aqui e nunca o reenvia em claro para lugar nenhum.
 *
 * `allowed_updates` fica explícito para não receber o que o canal não trata
 * (chat_member, inline_query…): evento que chega e é ignorado custa uma
 * requisição e uma linha de log, e esconde que o parser não cobre aquele tipo.
 */
export async function setTelegramWebhook(
  creds: TelegramCredentials,
  url: string,
  secretToken: string,
): Promise<{ url: string; pendingUpdates: number }> {
  const resultado = await chamar<{ url?: string; pending_update_count?: number }>(
    creds,
    "setWebhook",
    {
      url,
      secret_token: secretToken,
      allowed_updates: ["message", "edited_message"],
      drop_pending_updates: false,
    },
  );
  return { url: resultado?.url ?? url, pendingUpdates: resultado?.pending_update_count ?? 0 };
}

/** Remove o webhook. `false` quando o Telegram diz que não havia nada registrado. */
export async function deleteTelegramWebhook(creds: TelegramCredentials): Promise<void> {
  await chamar<boolean>(creds, "deleteWebhook", { drop_pending_updates: false });
}

/** O que o Telegram acha que está registrado — para reconciliar, não para adivinhar. */
export async function getTelegramWebhookInfo(
  creds: TelegramCredentials,
): Promise<{ url: string; pendingUpdates: number; lastError: string | null }> {
  const info = await chamar<{
    url?: string;
    pending_update_count?: number;
    last_error_message?: string;
  }>(creds, "getWebhookInfo", {});
  return {
    url: info?.url ?? "",
    pendingUpdates: info?.pending_update_count ?? 0,
    lastError: info?.last_error_message ?? null,
  };
}
