<div align="center">

<img src="./assets/logo.svg" width="76" height="76" alt="Meridian CRM">

# Meridian CRM

**An AI-native CRM for cross-border customer operations — channel differences collapse into one capability contract, and agents read facts, analyse opportunities and produce sourced reports inside a bounded scope.**

[▶ Live demo](https://meridian.harveydu.top) · [Architecture](#architecture) · [Quick start](#quick-start) · [Adding a channel](#adding-a-channel) · [Docs](./docs) · [简体中文](./README.md)

</div>

---

### Intro video

<p align="center"><a href="https://luckyou-d.github.io/Meridian-CRM/video.html"><img src="./docs/media/video-poster.jpg" alt="Meridian CRM explainer: channel capability contract, controlled execution, evaluation gates" width="1000" /></a></p>

<p align="center"><a href="https://luckyou-d.github.io/Meridian-CRM/video.html">▶ Watch the product intro</a> · 58s · 1080p · <a href="https://github.com/Luckyou-d/Meridian-CRM/raw/main/docs/media/explainer.mp4">Download</a></p>

![Contact list](./docs/screenshots/demo-workbench.png)

<p align="center"><sub><b>Customers and leads</b> · reach channels, linked opportunity, AI state and items awaiting confirmation, in one table (<a href="https://meridian.harveydu.top">live demo</a>)</sub></p>

### Screens

<details>
<summary><b>More screenshots (8: workbench, ontology and evaluation, memory, inbox, funnel, overview, radar, mobile)</b></summary>

| **Agent workbench**: controlled action / needs approval, MISSION outbound guard, scenarios launched from cards | **Ontology and evaluation**: metric catalogue, dual-database PG15+PG17 gate, seven scores |
|---|---|
| ![Agent workbench](./docs/screenshots/demo-workbench-agent.png) | ![Ontology and evaluation](./docs/screenshots/demo-ontology-eval.png) |

| **Customer memory and rules**: which facts may enter context, which need a human decision | **Inbox**: multi-channel threads, human takeover alongside AI |
|---|---|
| ![Customer memory and rules](./docs/screenshots/demo-memory.png) | ![Inbox](./docs/screenshots/demo-inbox.png) |

| **Sales funnel**: stage progression, stalled items flagged | **Overview**: awaiting decisions, stalled, today's schedule |
|---|---|
| ![Sales funnel](./docs/screenshots/demo-funnel.png) | ![Overview](./docs/screenshots/demo-overview.png) |

| **Stall radar**: who should have followed up but did not | **Mobile inbox**: the same data on a narrow screen |
|---|---|
| ![Stall radar](./docs/screenshots/demo-radar.png) | ![Mobile inbox](./docs/screenshots/demo-mobile.png) |

**Architecture tour** (the page the demo opens with)

![Architecture tour](./docs/screenshots/demo-architecture.png)

</details>

> Every screenshot comes from the static demo in `demo/`: the data is fictional, interaction only writes to localStorage, and **nothing is ever sent out**.
> The demo shows **interface shape**, not a running system; verification evidence for the real system lives in [docs/FORK-NOTES.md](./docs/FORK-NOTES.md).

---

## What it is

Cross-border sellers do not only talk to customers on WhatsApp: customers in different regions are spread across several messaging channels, and each channel has its own window rules, template approval, ban risk and identity format. The same sending policy is compliant on one channel and gets rejected or rate-limited on another.

Meridian CRM keeps customer and opportunity facts in the CRM and collapses the channel differences into a **capability contract**, so the agent loop and the outbound guardrails above it only ask "what does this channel allow", never "which channel is this". Inside a selected scope an agent reads confirmed memory and product evidence, investigates an opportunity alongside specialists, and produces a report with sources and missing pieces; execution traces and layered evaluation accumulate as regressions that can be replayed when a human fixes material, tools or process.

> `demo/` is a backend-free interactive demo (a static site, already deployed); the repository root is the real system: database, execution kernel, tool port and tests.

**Core capabilities**

- **Agent workbench**: start from a customer or an opportunity, watch context, tool calls, approvals and the resulting CRM change on one timeline; refresh and keep reading.
- **Controlled execution**: tools are classified by effect (read-only / reversible write / customer outbound / irreversible); reads and writes go through the tool port, and scope and organisation boundaries hold through the whole execution.
- **Durable tasks**: one model response is not a finished task. Execution is split into the model loop, business governance and a durable Worker, which own reasoning, authorisation and queue lease/recovery respectively.
- **Layered knowledge and memory**: human-confirmed customer facts are authoritative in SQL; external memory services only contribute optional ordering; company knowledge retrieval is bound to the source version actually observed.
- **Evaluation regressions**: deterministic checks plus an independent semantic judge; a stored review may only be reused when it matches the run material and the evaluation version.

## Architecture

```
Natural-language task + CRM object
          │
          ▼
Context assembly: CRM · knowledge · memory · Skills · past Runs
          │
          ▼
Agent execution kernel  ◄──────────  tool results / human approval
          │                              ▲
          ▼                              │
Business Harness: scope · effect class · approval · budget · recovery
          │
          ▼
Tool port (MCP) ─────► business operation ─────► Observation
          │
          ▼
CRM state change + Run events + trace + evaluation
```

| Layer | Location | Responsibility |
|---|---|---|
| Application | `app/`, `components/` | Next.js App Router: UI + route handlers |
| Execution kernel | `lib/agent-runtime/`, `lib/agent-engine/` | Model and tool loop, business Harness, guardrail chain |
| Tool port | `lib/mcp/` | MCP tool contract, schemas, authorisation and audit |
| Data | `supabase/` | Postgres + RLS, tenant isolation; `baseline.sql` is re-appliable |
| Channels | `lib/channels/` | Channel capability matrix and adapters; collapses channel differences |
| Async execution | `workers/`, `scripts/` | Queue consumers, cron, durable jobs |

Deeper design notes: [docs/architecture](./docs/architecture), [docs/doctrine](./docs/doctrine), [docs/threat-model.md](./docs/threat-model.md).

## Repository layout

```
.
├── app/ components/ lib/ workers/   # the real system (Next.js + agent runtime + worker)
├── supabase/                        # migrations and the re-appliable baseline.sql
├── tests/                           # unit tests + database invariants (RLS, contract agreement)
├── demo/                            # interactive demo site (static, no backend, deployed separately)
│   ├── public/                      # demo pages
│   └── src/worker.js                # edge worker (custom domain)
├── hostgator-setup-kit/             # self-host install / update / backup scripts
├── docs/                            # architecture, deployment, threat model
├── Dockerfile*                      # web / worker / scheduler images
└── docker-compose*.yml
```

> `demo/` and the root are two separate artefacts: `demo/` only reads fixtures and recordings and never calls a real model; only the root system talks to a database and a model.

## Quick start

### Zero config: look at the demo

Open the [live demo](https://meridian.harveydu.top), or serve the static site locally:

```bash
node scripts/serve-agent-demo.mjs     # or point any static server at demo/public
```

### Run the real system locally

Prerequisites: **Node.js 22**, **pnpm**, one Supabase project (database + Auth + Storage), one Upstash Redis.

> 📘 Full walkthrough in **[docs/QUICKSTART.md](./docs/QUICKSTART.md)** (15 minutes, 8 variables). Summary below.

```bash
git clone https://github.com/Luckyou-d/Meridian-CRM.git
cd Meridian-CRM
nvm use 22
pnpm install --frozen-lockfile
cp .env.example .env.local
```

Minimum required (everything else may stay empty; it degrades instead of crashing):

```bash
# from Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_DB_URL=              # Settings → Database → URI

# generated locally, keep them safe
INTERNAL_SECRET=              # openssl rand -hex 32
CPF_ENCRYPTION_KEY=           # openssl rand -base64 32
AI_CRED_AES_KEY=              # openssl rand -base64 32
WAHA_BYO_ENCRYPTION_KEY=      # openssl rand -base64 32

# app URL
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Apply the schema and start:

```bash
pnpm db:migrate        # applies supabase/baseline.sql (re-appliable)
pnpm dev               # web
pnpm worker            # agent execution process (another terminal)
pnpm dev:crons         # local scheduling (optional)
```

Open <http://localhost:3000/app>, sign in, bind a model credential on the organisation page, pick a built-in agent and a CRM object.

The first account is created by a script (the app has no sign-up page):

```bash
OWNER_EMAIL='you@example.com' OWNER_PASSWORD='a-strong-password-12+' \
OWNER_ORG_NAME='My Company' pnpm exec tsx scripts/bootstrap-owner.ts
```

> Configuration reference: [docs/QUICKSTART.md](./docs/QUICKSTART.md) and [docs/SETUP.md](./docs/SETUP.md).

## Adding a channel

Adding a channel is not "add an `if`". It means filling four contracts at once — miss any one and neither the compiler nor the unit tests complain, but production fails silently:

| # | Location | What to change | If you miss it |
|---|---|---|---|
| 1 | `lib/channels/types.ts` | add the channel to the provider union | it does not exist at the type level |
| 2 | `lib/channels/capabilities.ts` | declare one capability row (window, templates, ban risk, identity…) | the compiler refuses (`Record` is exhaustive) |
| 3 | `supabase/migrations/` | extend the `channel_sessions` and `conversations.channel` CHECKs | webhooks redeliver forever (23514) |
| 4 | `lib/channels/<name>/` + webhook route | verification (fail-closed), idempotency key, adapter | redelivery creates duplicate threads |

`tests/invariants/canal-da-conversa-banco-x-catalogo.test.ts` compares the database constraint against the runtime channel catalogue — skip step 3 and it goes red.

### Telegram is the worked example

This repository's `telegram` channel (Bot API, no third-party broker) was built exactly this way and can be read as a template:

- **The compiler counts the contract surfaces for you.** Adding one member to `ChannelProvider` makes `tsc` report **six** places that must take a position (capability matrix, provider classification, adapter registry, template source, two existing tests). That is not noise; it is the list of places where a silent failure would otherwise hide.
- **One name must not mean two transports.** `telegram` was also listed in the partner network catalogue (`inbox: false`). Once it became a first-party channel that entry had to go — otherwise a partner thread written into `conversations.channel` would be routed to the Bot API adapter and sent to a chat id the other side does not know.
- **Verification does not abstract.** WAHA signs the body with HMAC-SHA512; Telegram echoes a `X-Telegram-Bot-Api-Secret-Token` header. Treating "verification" as one thing buys you fake security.
- **Identity is opaque.** The chat id lives in `contacts.social_identity`, **not** in the phone column — otherwise the phone index and deduplication get polluted across channels.

## Tests

```bash
pnpm typecheck        # TypeScript
pnpm lint             # ESLint
pnpm test:unit        # unit tests
pnpm test:shell       # structural guards
pnpm test:db          # database invariants + RLS isolation (needs Docker)
pnpm test:e2e         # browser tests (Playwright)
```

`pnpm test:db` spins up a throwaway Postgres, applies `supabase/baseline.sql` twice (install and update) to prove idempotency, then runs the invariant suite.

## Self-hosting

```bash
bash hostgator-setup-kit/install.sh      # interactive install (Docker + Compose)
bash hostgator-setup-kit/update.sh       # upgrade
bash hostgator-setup-kit/backup.sh       # backup
```

Images are pinned by version through `APP_IMAGE` / `WORKER_IMAGE` / `SCHEDULER_IMAGE` in `.env` — do not use a moving tag.

> ⚠️ **GHCR packages are private by default** (a public repository does not change that). After the first publish, flip all four packages to Public, otherwise `docker compose pull` on the VPS is denied:
> `https://github.com/users/Luckyou-d/packages/container/pi-native-crm/settings` → Danger Zone → Change visibility.
> `install.sh` resolves the latest published version itself (`ultima_versao_publicada` in `_common.sh`), so `:stable` is only a fallback.

## Docs

| Document | Contents |
|---|---|
| [docs/QUICKSTART.md](./docs/QUICKSTART.md) | 15-minute path, the 8 variables that matter |
| [docs/SETUP.md](./docs/SETUP.md) | per-variable configuration reference |
| [docs/architecture](./docs/architecture) | layering and request flow |
| [docs/doctrine](./docs/doctrine) | design discipline: channel constraints, packaging, migrations |
| [docs/threat-model.md](./docs/threat-model.md) | self-host attack surface |
| [docs/white-label.md](./docs/white-label.md) | branding and multi-tenant customisation |
| [docs/FORK-NOTES.md](./docs/FORK-NOTES.md) | this fork's scope, what was removed, known test gaps |
| [docs/LANGUAGE.md](./docs/LANGUAGE.md) | which document is in which language, and why |

## Licence and credits

Released under the MIT licence, see [LICENSE](./LICENSE).

The kernel is a derivative of [Pi Native CRM](https://github.com/helsome/AiNativeCrm) (MIT, © 2026 Rafael Melgaço), original copyright notices retained; this repository's additions are in the git history.
