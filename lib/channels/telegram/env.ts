/**
 * Credencial do canal Telegram.
 *
 * Baseada em env, como o WAHA: uma instalação = um bot. Quando houver mais de
 * um bot por instalação, a credencial passa a viver em `channel_sessions`
 * (como no `zernio`), e o `sessionRef` — o id do bot, já usado como
 * `telegram_bot_id` — é a chave para procurá-la. O adapter não muda nesse dia;
 * muda só a fonte da credencial.
 */

/**
 * Formato do token do BotFather: `<bot_id numérico>:<segredo>`.
 *
 * O id tem 8–10 dígitos na prática; o piso de 5 aceita bots antigos sem abrir
 * para qualquer coisa. O segredo tem ~35 caracteres de `[A-Za-z0-9_-]`.
 */
const FORMATO_DO_TOKEN = /^\d{5,}:[A-Za-z0-9_-]{30,}$/;

export interface TelegramCredentials {
  /** O `sessionRef` desta instalação: a parte numérica do token. */
  botId: string;
  token: string;
}

/**
 * `null` quando o token falta ou não tem o formato — e `null` aqui significa
 * "não configurado", não "tentar assim mesmo".
 *
 * Um token truncado devolveria 401 em TODA mensagem, e o operador concluiria
 * que o canal está de pé porque a linha em `channel_sessions` existe. Falhar
 * fechado na leitura é o único ponto em que esse desfecho ainda é barato.
 */
export function telegramCredentials(): TelegramCredentials | null {
  const token = (process.env.TELEGRAM_BOT_TOKEN ?? "").trim();
  if (!FORMATO_DO_TOKEN.test(token)) return null;
  return { botId: token.slice(0, token.indexOf(":")), token };
}
