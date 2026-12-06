/** Networks offered by the partner. Inbox support is deliberately narrower than OAuth. */
export const SOCIAL_NETWORKS = [
  { id: "instagram", label: "Instagram", inbox: true },
  { id: "facebook", label: "Facebook", inbox: true },
  { id: "linkedin", label: "LinkedIn", inbox: false },
  { id: "twitter", label: "X", inbox: false },
  { id: "tiktok", label: "TikTok", inbox: false },
  { id: "youtube", label: "YouTube", inbox: false },
  { id: "threads", label: "Threads", inbox: false },
  { id: "reddit", label: "Reddit", inbox: false },
  { id: "pinterest", label: "Pinterest", inbox: false },
  { id: "bluesky", label: "Bluesky", inbox: false },
  { id: "googlebusiness", label: "Google Business", inbox: false },
  // `telegram` NÃO está aqui de propósito (migration 0409). Ele virou canal de
  // PRIMEIRA PARTE, servido pelo Bot API, e o identificador `telegram` em
  // `conversations.channel` passou a significar ESSE transporte.
  //
  // Manter a entrada do parceiro com o mesmo id não seria redundância inofensiva:
  // `lib/channels/zernio/ingest.ts` grava a plataforma CRUA na coluna, então uma
  // thread do parceiro chamada `telegram` cairia no adapter do Bot API, que
  // endereçaria por um chat_id que o Telegram não conhece. O erro apareceria
  // como "mensagem enviada" no CRM e nada no celular do cliente.
  { id: "snapchat", label: "Snapchat", inbox: false },
  { id: "discord", label: "Discord", inbox: false },
  { id: "slack", label: "Slack", inbox: false },
] as const;
export type SocialPlatform = (typeof SOCIAL_NETWORKS)[number]["id"];
export const SOCIAL_PROVIDER_LABEL = "Zernio";
export const SOCIAL_PROVIDER = "zernio_social" as const;
export const inboxSupported = (platform: string): boolean =>
  SOCIAL_NETWORKS.some((network) => network.id === platform && network.inbox);
export function socialMessageId(account: string, id: string): string {
  return `social:${account}:${id}`;
}
