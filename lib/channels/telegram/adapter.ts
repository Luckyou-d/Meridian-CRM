/**
 * O tradutor de formato do Telegram — e nada mais.
 *
 * Sem `if` de negócio: janela, cap, horário comercial e throttle são da cadeia
 * `before_send`. O que o canal permite é respondido por `capabilitiesOf`.
 */
import type { ChannelAdapter, OutboundEnvelope, RecipientInput } from "../types";
import { enviarTexto, sinalizarDigitando } from "./client";
import { telegramCredentials } from "./env";

/** O marcador que `resolveRecipient` devolve para conversa privada. */
const PROVIDER_THREAD = "provider-thread";

export const telegramAdapter: ChannelAdapter = {
  provider: "telegram",

  /**
   * O Telegram endereça por `chat_id`, NUNCA por telefone — e o chat de uma
   * conversa privada só existe depois do primeiro contato.
   *
   * Devolver `phoneNumber` aqui criaria um destinatário que a API recusa (o
   * Telegram não aceita telefone como endereço de envio). Por isso a conversa
   * privada responde com o marcador, e quem envia usa o
   * `providerConversationId` gravado na linha — o mesmo desenho do adapter
   * social, pelo mesmo motivo.
   *
   * Grupo é diferente: o `chat_id` do grupo é conhecido e estável, e é ele que
   * a coluna guarda.
   */
  resolveRecipient(input: RecipientInput): string | null {
    if (input.isGroup) return input.groupChatId ?? null;
    return PROVIDER_THREAD;
  },

  isConfigured(): boolean {
    return telegramCredentials() !== null;
  },

  codes: {
    notConfigured: "telegram_not_configured",
    sendFailed: "telegram_error",
    unknownError: "telegram_unknown",
  },

  async send(envelope: OutboundEnvelope): Promise<{ externalId: string | null }> {
    const creds = telegramCredentials();
    // Transporte ausente é NOOP, não erro — mesmo critério do WAHA: numa
    // instalação sem o canal configurado o produto não pode parar.
    if (!creds) return { externalId: null };

    // Só texto nesta fatia. Recusar explicitamente é melhor que mandar um
    // anexo que o cliente não recebe e o CRM marca como enviado.
    if (envelope.kind !== "text") {
      throw new Error(`telegram_unsupported_kind: ${envelope.kind}`);
    }

    const destino =
      envelope.providerConversationId ?? (envelope.to === PROVIDER_THREAD ? null : envelope.to);
    if (!destino) throw new Error("telegram_missing_chat_id");

    const texto = (envelope.body ?? "").trim();
    if (!texto) throw new Error("telegram_empty_body");

    const { messageId } = await enviarTexto(creds, destino, texto);
    // `message_id` é inteiro no fio; o contrato do envelope é string.
    return { externalId: String(messageId) };
  },

  /**
   * "digitando…" antes da primeira bolha do turno da IA.
   *
   * NOOP quando não há `chat_id` conhecido: o indicador é decoração, e a
   * mensagem é o produto. Lançar aqui faria uma conversa nova falhar antes de
   * existir.
   */
  async signalTyping(input: { sessionRef: string; recipient: string }): Promise<void> {
    const creds = telegramCredentials();
    if (!creds) return;
    if (input.recipient === PROVIDER_THREAD) return;
    await sinalizarDigitando(creds, input.recipient);
  },
};
