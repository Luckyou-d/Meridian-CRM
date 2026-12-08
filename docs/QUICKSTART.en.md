# Quick start (15 minutes)

Goal: go from nothing to **signing in to the workbench in a browser**.

This is not the full deployment guide (that is [`docs/SETUP.md`](./SETUP.md), which covers all variables). This is the minimum viable path: 8 variables, one migration command, one account.

[简体中文](./QUICKSTART.md) · [Back to README](../README.en.md)

---

## 0. Prerequisites

| Needed | Check | Notes |
|---|---|---|
| Node.js 22 | `node -v` | `.nvmrc` is in the repo, `nvm use` picks it up |
| pnpm 9 | `pnpm -v` | `npm i -g pnpm@9` |
| `psql` | `psql --version` | only to apply the schema; Docker alternative in step 5 |
| A Supabase project | — | free tier is enough, see step 1 |

---

## 1. Create the Supabase project

1. <https://supabase.com> → **New project**
2. **Database version: Postgres 16** (the repo is verified on 15 and 17; 16 is the middle)
3. Region closest to you
4. Wait for provisioning (~2 minutes)

Four values, all under **Project Settings**:

| Variable | Where |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | API → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | API → `anon` `public` |
| `SUPABASE_SERVICE_ROLE_KEY` | API → `service_role` `secret` |
| `SUPABASE_DB_URL` | Database → Connection string → **URI** |

> The password inside `SUPABASE_DB_URL` is the database password you set at creation. Lost it? Database → Reset password.

---

## 2. Clone and install

```bash
git clone https://github.com/Luckyou-d/Meridian-CRM.git
cd Meridian-CRM
nvm use 22
pnpm install --frozen-lockfile
```

---

## 3. Generate four local secrets

```bash
echo "INTERNAL_SECRET=$(openssl rand -hex 32)"
echo "CPF_ENCRYPTION_KEY=$(openssl rand -base64 32)"
echo "AI_CRED_AES_KEY=$(openssl rand -base64 32)"
echo "WAHA_BYO_ENCRYPTION_KEY=$(openssl rand -base64 32)"
```

> ⚠️ Once `AI_CRED_AES_KEY` has encrypted credentials it cannot be lost — model credentials stored with it become unreadable and must be re-entered.

---

## 4. Write `.env.local`

```bash
cp .env.example .env.local
```

Fill only these (the same list is at the top of `.env.example`):

```bash
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...
SUPABASE_DB_URL=postgresql://postgres:PASSWORD@db.xxxx.supabase.co:5432/postgres

INTERNAL_SECRET=...
CPF_ENCRYPTION_KEY=...
AI_CRED_AES_KEY=...
WAHA_BYO_ENCRYPTION_KEY=...

NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Everything else can stay empty — **empty is degradation, not a crash**.

---

## 5. Apply the database schema

```bash
pnpm db:migrate
```

This applies `supabase/baseline.sql` to your database (and is safe to re-run).

> **Do not use `supabase db push`.** The earliest migrations are historical stubs, so a fresh project would appear to migrate while remaining incomplete — the header of `scripts/db-migrate.sh` says exactly this.

### No `psql`?

Run it once through Docker (replace `$URL` with your connection string):

```bash
docker run --rm -v "$PWD/supabase:/sql" postgres:16 \
  psql "$URL" -v ON_ERROR_STOP=1 -f /sql/baseline.sql
```

---

## 6. Create the first account

The app has **no sign-up page** — the first user comes from a script (idempotent, safe to re-run):

```bash
OWNER_EMAIL='you@example.com' \
OWNER_PASSWORD='a-strong-password-12+' \
OWNER_ORG_NAME='My Company' \
pnpm exec tsx scripts/bootstrap-owner.ts
```

It creates: auth user → organisation → admin membership → platform admin. Sign in afterwards and onboarding guides the rest.

---

## 7. Start

```bash
# terminal 1: web
pnpm dev

# terminal 2: agent execution process (needed to actually run tasks)
pnpm worker
```

Open <http://localhost:3000/app> and sign in with the account from step 6.

---

## 8. Bind a model and run the first task

1. Go to **AI → Credentials** and bind a model provider (OpenAI / Anthropic / Google / a compatible endpoint all work)
2. Go to **AI → Workbench**
3. Pick a built-in agent and a CRM object → start a task
4. Watch context, tool calls, approvals and data changes on the same timeline

> Without a model credential you can still sign in and browse — the agent simply produces nothing. That is not a failure.

---

## 9. Verify the install

| Check | Expected |
|---|---|
| `pnpm typecheck` | 0 errors |
| `pnpm lint` | 0 errors |
| `pnpm test:unit` | green (slow locally; `pnpm exec vitest run lib/channels` gives a quick signal) |
| `pnpm test:db` | needs Docker; applies the baseline twice, install then update |
| Browser | `/app` signs in, the sidebar navigates |

---

## 10. Common failures

| Symptom | Cause | Fix |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL é obrigatória` | `.env.local` not read | file must be at the repo root and `pnpm dev` started from there |
| Bounced back to sign-in immediately | cookie does not match `NEXT_PUBLIC_APP_URL` | use `http://localhost:3000`, do not mix with `127.0.0.1` |
| `pnpm db:migrate` says `psql: command not found` | no psql | use the Docker variant in step 5 |
| Migration fails with `permission denied for schema public` | connection string uses a non-owner role | use Supabase's `postgres` user |
| Workbench spins forever | `pnpm worker` is not running | start it in a second terminal |
| Log says `rate limit in-memory` | Upstash not configured | fine for a single instance; required with several workers |

---

## 11. Optional: add Redis

```bash
UPSTASH_REDIS_REST_URL=https://xxxx.upstash.io
UPSTASH_REDIS_REST_TOKEN=xxxx
```

Without it the rate limiter lives in process memory — fine for one process, wrong for several workers.

---

## 12. Connecting Telegram

Prerequisites: `NEXT_PUBLIC_APP_URL` must be a public **https** address (Telegram only accepts https webhooks), and `TELEGRAM_BOT_TOKEN` must be set (format `<bot_id>:<secret>`).

Connecting does three things: create one `channel_sessions` row (with the encrypted webhook secret), register the webhook with the Bot API (including `secret_token`), and from then on persist each inbound message idempotently on `update_id`.

### The three actions

| Method | Path | Effect |
|---|---|---|
| `POST` | `/api/v1/channels/telegram` | connect (idempotent: reconciles instead of creating a second row) |
| `GET` | `/api/v1/channels/telegram` | read state (compares `getWebhookInfo` against the local row) |
| `DELETE` | `/api/v1/channels/telegram` | disconnect (`deleteWebhook` + archive the row) |

All three require an **organisation admin** session (cookie).

### How to run it

Sign in to `/app`, then from the browser console (same origin, cookies included):

```js
// connect
await (await fetch("/api/v1/channels/telegram", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ nome_do_canal: "Telegram · support bot" }),
})).json()
// → { already_connected, channel_id, webhook_url, pending_updates }

// state
await (await fetch("/api/v1/channels/telegram")).json()
// → { connected, status, bot_id, webhook_url, pending_updates, last_error }
```

`connected: false` with a non-empty `webhook_url` means the local row exists but Telegram has nothing registered (or registered something else) — `last_error` carries the `getWebhookInfo` text. Running `POST` again realigns them.

### Verify a message arrives

Send the bot one message from your phone, then query:

```sql
select c.channel, c.provider_conversation_id, m.external_id, m.body
  from messages m
  join conversations c on c.id = m.conversation_id
 where c.channel = 'telegram'
 order by m.created_at desc limit 5;
```

`external_id` looks like `telegram:<bot>:<update_id>` — a redelivered update with the same id inserts exactly once.

### Not done yet

- **No settings card**: the API is the only entry point today. The card would live on `/app/connections`.
- **Groups**: the capability matrix says `limited`, and ingest answers `grupo_nao_suportado`.
- **Media**: anything other than text returns `evento_sem_interesse` rather than pretending to store it.

Design details in `lib/channels/telegram/` and [FORK-NOTES](./FORK-NOTES.md).

## Next

- Full configuration (WhatsApp, Feishu, Mem0/WeKnora/Langfuse, Docker deployment): [`docs/SETUP.md`](./SETUP.md)
- Architecture and design discipline: [`docs/architecture/`](./architecture), [`docs/doctrine/`](./doctrine)
- One-command self-host: `hostgator-setup-kit/install.sh`
