-- Telegram (Bot API) como canal de mensagem de primeira parte.
--
-- Por que coluna própria em vez de reaproveitar `zernio_account_id`: o Telegram
-- não é intermediado por ninguém. O identificador é o id do NOSSO bot, que vem
-- no prefixo do token do BotFather — não uma conta de parceiro. Reaproveitar a
-- coluna do intermediário faria a próxima leitura de `session-ref` devolver um
-- id que a API do Telegram não conhece.
--
-- O destinatário (chat_id) NÃO ganha coluna: ele é identidade OPACA, exatamente
-- o que `contacts.social_identity` já modela ("never interpreted as a telephone
-- or WhatsApp identity"). Criar `contacts.telegram_identity` abriria uma segunda
-- tabela de identidades opacas para a mesma pergunta.
--
-- Idempotência: nada a criar. `messages_org_external_id_unique
-- (organization_id, external_id)` já existe e cobre a chave de idempotência do
-- canal (`telegram:<bot>:<update_id>`) — um índice parcial novo aqui seria a
-- mesma pergunta respondida duas vezes.

alter table public.channel_sessions
  add column if not exists telegram_bot_id text;

alter table public.channel_sessions drop constraint if exists channel_sessions_provider_check;
alter table public.channel_sessions add constraint channel_sessions_provider_check
  check (provider in ('waha', 'meta_cloud', 'zernio', 'zernio_social', 'wacalls', 'telegram'));

alter table public.channel_sessions drop constraint if exists channel_sessions_provider_ref_check;
alter table public.channel_sessions add constraint channel_sessions_provider_ref_check check (
  (provider = 'waha'       and waha_session_name    is not null) or
  (provider = 'meta_cloud' and meta_phone_number_id is not null) or
  (provider in ('zernio', 'zernio_social') and zernio_account_id is not null) or
  (provider = 'wacalls'    and wacalls_session_id    is not null) or
  (provider = 'telegram'   and telegram_bot_id       is not null)
);

alter table public.conversations drop constraint if exists conversations_channel_check;
alter table public.conversations add constraint conversations_channel_check
  check (channel in ('whatsapp', 'instagram', 'facebook', 'telegram'));

comment on column public.channel_sessions.telegram_bot_id is
  'Id numérico do bot (prefixo do token do BotFather). Espelhado em lib/channels/session-ref.ts.';

notify pgrst, 'reload schema';
