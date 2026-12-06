/**
 * Ingestão de uma mensagem de texto do Telegram no CRM.
 *
 * O que este módulo NÃO faz, e é decisão: não reaproveita
 * `fn_upsert_wa_conversation`. Aquela RPC grava `channel = 'whatsapp'` fixo no
 * INSERT, e o caminho social a contorna atualizando a coluna logo depois — dois
 * passos com uma janela em que a linha diz "whatsapp". Para um canal novo, a
 * escolha é escrever a linha já certa e pagar ~25 linhas de upsert aqui, em vez
 * de herdar a janela e a correção posterior.
 *
 * A identidade é OPACA e mora em `contacts.social_identity`, com o prefixo do
 * bot: `telegram:<bot>:<chat_id>`. Ela NÃO entra em `phone_number` — chat_id não
 * é telefone, e misturar os dois contamina o índice de telefone e a deduplicação
 * de contatos que o WhatsApp usa.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { logger } from "@/lib/logger";
import type { TelegramInbound } from "./envelope";

export type TelegramIngestResult =
  | { status: "ingested"; conversation_id: string; message_id: string }
  | { status: "duplicate"; message_id: string }
  | { status: "ignored"; reason: string };

/** Prefixo da identidade opaca. O bot entra na chave: dois bots, dois contatos. */
export function telegramIdentity(botId: string, chatId: string): string {
  return `telegram:${botId}:${chatId}`;
}

/**
 * A chave de idempotência gravada em `messages.external_id`.
 *
 * `update_id` e não `message_id`: é o que o Telegram reentrega. O `message_id` é
 * por chat e se repete entre chats diferentes — usá-lo colidiria duas conversas
 * distintas no índice único.
 */
export function telegramExternalId(botId: string, updateId: number): string {
  return `telegram:${botId}:${updateId}`;
}

interface IngestInput {
  organizationId: string;
  channelSessionId: string;
  botId: string;
  inbound: TelegramInbound;
}

async function upsertContact(
  admin: SupabaseClient,
  organizationId: string,
  identity: string,
  name: string | null,
): Promise<string | null> {
  const { data: existente, error: erroLeitura } = await admin
    .from("contacts")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("social_identity", identity)
    .maybeSingle();
  if (erroLeitura) throw new Error("telegram_contact_lookup_failed");
  if (existente) return existente.id as string;

  const { data, error } = await admin
    .from("contacts")
    .insert({
      organization_id: organizationId,
      social_identity: identity,
      name,
      display_name: name,
      source: "telegram",
    })
    .select("id")
    .single();

  // Corrida de dois webhooks simultâneos do mesmo contato: quem perde lê a
  // linha de quem ganhou. Sem isto, o segundo evento derrubaria a ingestão com
  // 500 e o Telegram reentregaria para sempre.
  if (error?.code === "23505") {
    const { data: vencedor, error: erroRetry } = await admin
      .from("contacts")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("social_identity", identity)
      .single();
    if (erroRetry || !vencedor) throw new Error("telegram_contact_race_failed");
    return vencedor.id as string;
  }
  if (error || !data) throw new Error("telegram_contact_create_failed");
  return data.id as string;
}

async function upsertConversation(
  admin: SupabaseClient,
  input: {
    organizationId: string;
    contactId: string;
    channelSessionId: string;
    chatId: string;
  },
): Promise<string | null> {
  const { data: existente, error: erroLeitura } = await admin
    .from("conversations")
    .select("id")
    .eq("organization_id", input.organizationId)
    .eq("contact_id", input.contactId)
    .eq("channel_session_id", input.channelSessionId)
    .eq("is_group", false)
    .maybeSingle();
  if (erroLeitura) throw new Error("telegram_conversation_lookup_failed");

  if (existente) {
    // Gravada SEMPRE, sem condição de "só se mudou": em SQL, `NULL <> 'valor'`
    // é NULL, e a conversa recém-criada tem a coluna NULL. Foi assim que o
    // canal social ficou com a coluna nula e responder era impossível.
    await admin
      .from("conversations")
      .update({ provider_conversation_id: input.chatId, channel: "telegram" })
      .eq("id", existente.id);
    return existente.id as string;
  }

  const { data, error } = await admin
    .from("conversations")
    .insert({
      organization_id: input.organizationId,
      contact_id: input.contactId,
      channel_session_id: input.channelSessionId,
      channel: "telegram",
      status: "open",
      is_group: false,
      unread_count_for_assignee: 0,
      provider_conversation_id: input.chatId,
      metadata: {},
    })
    .select("id")
    .single();

  if (error?.code === "23505") {
    const { data: vencedora, error: erroRetry } = await admin
      .from("conversations")
      .select("id")
      .eq("organization_id", input.organizationId)
      .eq("contact_id", input.contactId)
      .eq("channel_session_id", input.channelSessionId)
      .eq("is_group", false)
      .single();
    if (erroRetry || !vencedora) throw new Error("telegram_conversation_race_failed");
    return vencedora.id as string;
  }
  if (error || !data) throw new Error("telegram_conversation_create_failed");
  return data.id as string;
}

export async function ingestTelegramInbound(
  admin: SupabaseClient,
  input: IngestInput,
): Promise<TelegramIngestResult> {
  const { inbound } = input;

  // Grupo é recusado explicitamente, não silenciosamente: `conversations` tem
  // índice único PARCIAL (`where is_group = false`), então grupo é outra
  // pergunta de modelagem — quem é o contato de um grupo, quem é o assignee.
  // Devolver `ignored` aqui deixa o desfecho visível; inventar um contato
  // "grupo" poluiria a lista de clientes.
  if (inbound.isGroup) return { status: "ignored", reason: "grupo_nao_suportado" };

  const identity = telegramIdentity(input.botId, inbound.chatId);
  const contactId = await upsertContact(admin, input.organizationId, identity, inbound.fromName);
  if (!contactId) return { status: "ignored", reason: "contato_indisponivel" };

  const conversationId = await upsertConversation(admin, {
    organizationId: input.organizationId,
    contactId,
    channelSessionId: input.channelSessionId,
    chatId: inbound.chatId,
  });
  if (!conversationId) return { status: "ignored", reason: "conversa_indisponivel" };

  const externalId = telegramExternalId(input.botId, inbound.updateId);
  const { data, error } = await admin
    .from("messages")
    .insert({
      organization_id: input.organizationId,
      conversation_id: conversationId,
      contact_id: contactId,
      channel_session_id: input.channelSessionId,
      external_id: externalId,
      type: "text",
      direction: "inbound",
      status: "received",
      body: inbound.text,
      sent_at: inbound.timestamp,
      metadata: { telegram_update_id: inbound.updateId, telegram_message_id: inbound.messageId },
    })
    .select("id")
    .single();

  // Reentrega do MESMO update: o índice único é a idempotência. 23505 aqui não é
  // erro — é o desfecho correto de um evento já aplicado, e responder 200 é o
  // que faz o Telegram parar de reentregar.
  if (error?.code === "23505") {
    const { data: existente } = await admin
      .from("messages")
      .select("id")
      .eq("organization_id", input.organizationId)
      .eq("external_id", externalId)
      .maybeSingle();
    return { status: "duplicate", message_id: (existente?.id as string) ?? "" };
  }
  if (error || !data) {
    logger.error("telegram: falha ao gravar mensagem", {
      organization_id: input.organizationId,
      conversation_id: conversationId,
      erro: error?.code ?? "sem_codigo",
    });
    throw new Error("telegram_message_insert_failed");
  }

  // Marca a conversa (última mensagem, não lidos) pela RPC existente: ela é
  // agnóstica de canal e já resolve o caso "chegou depois de lida".
  await admin.rpc("fn_mark_conversation_message", {
    p_conv: conversationId,
    p_direction: "inbound",
    p_preview: inbound.text.slice(0, 160),
    p_at: inbound.timestamp,
  });

  return { status: "ingested", conversation_id: conversationId, message_id: data.id as string };
}
