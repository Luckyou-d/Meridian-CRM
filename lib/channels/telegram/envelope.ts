/**
 * O contrato do fio do Telegram, conferido ANTES de qualquer leitura.
 *
 * Mesma razão do `lerEnvelopeZernio`: `JSON.parse(raw) as TelegramUpdate` não
 * checa nada em tempo de execução. E aqui a falha tem um desfecho pior que o
 * de um campo mal lido — `update_id` é a CHAVE DE IDEMPOTÊNCIA. Um payload sem
 * ele vira `undefined`, e o índice único colapsa eventos distintos em uma linha
 * só: o segundo cliente a escrever some com carimbo de normalidade.
 *
 * A recusa nomeia os CAMPOS e nunca os valores — payload de cliente não entra
 * em log.
 */

export type TelegramChatType = "private" | "group" | "supergroup" | "channel";

export interface TelegramChat {
  id: number;
  type: TelegramChatType;
  title?: string;
}

export interface TelegramFrom {
  id: number;
  is_bot?: boolean;
  first_name?: string;
  last_name?: string;
  username?: string;
}

export interface TelegramMessage {
  message_id: number;
  date: number;
  chat: TelegramChat;
  from?: TelegramFrom;
  text?: string;
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  edited_message?: TelegramMessage;
}

export type LeituraDoTelegram =
  | { ok: true; update: TelegramUpdate }
  | { ok: false; motivo: "json_invalido" | "contrato_violado"; campos: string[] };

const TIPOS_DE_CHAT: readonly string[] = ["private", "group", "supergroup", "channel"];

/** `Number.isSafeInteger` e não `typeof === "number"`: `NaN` e `1.5` passariam. */
function ehInteiro(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isSafeInteger(valor);
}

function camposDaMensagem(mensagem: Record<string, unknown>, prefixo: string): string[] {
  const faltando: string[] = [];
  if (!ehInteiro(mensagem.message_id)) faltando.push(`${prefixo}.message_id`);
  if (!ehInteiro(mensagem.date)) faltando.push(`${prefixo}.date`);

  const chat = mensagem.chat;
  if (!chat || typeof chat !== "object") {
    faltando.push(`${prefixo}.chat`);
  } else {
    const c = chat as Record<string, unknown>;
    if (!ehInteiro(c.id)) faltando.push(`${prefixo}.chat.id`);
    if (typeof c.type !== "string" || !TIPOS_DE_CHAT.includes(c.type)) {
      faltando.push(`${prefixo}.chat.type`);
    }
  }
  return faltando;
}

export function lerEnvelopeTelegram(raw: string): LeituraDoTelegram {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, motivo: "json_invalido", campos: [] };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, motivo: "contrato_violado", campos: ["<root>"] };
  }

  const update = parsed as Record<string, unknown>;
  const faltando: string[] = [];

  // `update_id` é inteiro não-negativo por contrato, e é o que vira chave de
  // idempotência. Negativo é aceito pela API? Não é o ponto: se chegar, o fio
  // mudou e a recusa é o desfecho honesto.
  if (!ehInteiro(update.update_id) || update.update_id < 0) faltando.push("update_id");

  for (const chave of ["message", "edited_message"] as const) {
    const valor = update[chave];
    if (valor === undefined) continue;
    if (!valor || typeof valor !== "object" || Array.isArray(valor)) {
      faltando.push(chave);
      continue;
    }
    faltando.push(...camposDaMensagem(valor as Record<string, unknown>, chave));
  }

  if (faltando.length > 0) return { ok: false, motivo: "contrato_violado", campos: faltando };
  return { ok: true, update: parsed as TelegramUpdate };
}

/** Mensagem já normalizada para o que a ingestão consome. */
export interface TelegramInbound {
  /** Chave de idempotência. O Telegram reentrega enquanto não receber 2xx. */
  updateId: number;
  messageId: number;
  /** `chat_id` como string: é identificador OPACO, não telefone. */
  chatId: string;
  isGroup: boolean;
  fromId: string | null;
  fromName: string | null;
  text: string;
  /** ISO-8601 UTC, derivado do `date` em segundos. */
  timestamp: string;
}

/**
 * `null` quando o update não é uma mensagem de texto nova.
 *
 * Duas exclusões deliberadas nesta fatia:
 *
 *  - `edited_message` não entra: edição é correção de linha que já existe, não
 *    mensagem nova. Tratá-la como nova criaria uma conversa do nada.
 *  - mídia sem `text` não entra: o canal aceita, mas a ingestão de anexo é uma
 *    fatia própria (download, limite de bytes, Storage). Fingir que entrou
 *    seria pior que devolver `null` — quem chama registra "evento sem
 *    interesse", que é verdade.
 */
export function mensagemDeEntrada(update: TelegramUpdate): TelegramInbound | null {
  const mensagem = update.message;
  if (!mensagem) return null;

  const texto = typeof mensagem.text === "string" ? mensagem.text.trim() : "";
  if (!texto) return null;

  const nome = mensagem.from
    ? [mensagem.from.first_name, mensagem.from.last_name].filter(Boolean).join(" ") ||
      mensagem.from.username ||
      null
    : null;

  return {
    updateId: update.update_id,
    messageId: mensagem.message_id,
    chatId: String(mensagem.chat.id),
    isGroup: mensagem.chat.type !== "private",
    fromId: mensagem.from ? String(mensagem.from.id) : null,
    fromName: nome,
    text: texto,
    timestamp: new Date(mensagem.date * 1000).toISOString(),
  };
}
