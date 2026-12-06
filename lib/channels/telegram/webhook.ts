/**
 * A verificação de origem do webhook do Telegram.
 *
 * O esquema NÃO é HMAC, e é por isso que ele mora em arquivo próprio: o Telegram
 * não assina o corpo. Ele devolve, no header `X-Telegram-Bot-Api-Secret-Token`,
 * exatamente o `secret_token` que quem registrou o webhook escolheu no
 * `setWebhook`. Chamar isso de "assinatura" e reaproveitar a comparação do WAHA
 * daria uma verificação que nunca falha — ou seja, nenhuma.
 *
 * A comparação é em tempo constante: comparar strings com `===` vaza, pelo tempo
 * de resposta, quantos caracteres iniciais bateram. Um atacante com paciência
 * reconstrói o segredo byte a byte.
 */
import { timingSafeEqual } from "node:crypto";

export const TELEGRAM_SECRET_HEADER = "x-telegram-bot-api-secret-token";

/**
 * `false` para header ausente, segredo ausente, ou tamanhos diferentes.
 *
 * Tamanho diferente não vira `timingSafeEqual` porque ela LANÇA nesse caso — e
 * um throw dentro do caminho de autenticação viraria 500, que o Telegram
 * reentrega. Recusa é 401; falha nossa é 500. Confundir os dois faz o provedor
 * repetir para sempre um payload que nunca vai passar.
 */
export function verifyTelegramSecret(header: string | null | undefined, secret: string | null): boolean {
  if (!header || !secret) return false;
  const recebido = Buffer.from(header, "utf8");
  const esperado = Buffer.from(secret, "utf8");
  if (recebido.length !== esperado.length) return false;
  return timingSafeEqual(recebido, esperado);
}
