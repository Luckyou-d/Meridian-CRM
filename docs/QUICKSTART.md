# 快速开始（15 分钟）

目标：从零到**能在浏览器里打开工作台并登录**。

[English](./QUICKSTART.en.md) · [返回 README](../README.md)

这不是完整部署指南（那个是 [`docs/SETUP.md`](./SETUP.md)，葡语原文，覆盖全部变量；语言规范见 [`LANGUAGE.md`](./LANGUAGE.md)）。这里只走**最小可跑路径**：8 个变量，一条迁移命令，一个账号。

---

## 0. 前提

| 需要 | 检查 | 说明 |
|---|---|---|
| Node.js 22 | `node -v` | 仓库有 `.nvmrc`，`nvm use` 即可 |
| pnpm 9 | `pnpm -v` | `npm i -g pnpm@9` |
| `psql` | `psql --version` | 只用于应用 schema。没有 Docker 方案见第 4 步 |
| 一个 Supabase 项目 | — | 免费额度足够，见第 1 步 |

---

## 1. 建 Supabase 项目

1. <https://supabase.com> → **New project**
2. **数据库版本选 Postgres 16**（仓库在 15 和 17 上都验证过，16 是中间值）
3. Region 选离你近的
4. 等它 provision 完（约 2 分钟）

拿到 4 个值，全在 **Project Settings**：

| 变量 | 位置 |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | API → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | API → `anon` `public` |
| `SUPABASE_SERVICE_ROLE_KEY` | API → `service_role` `secret` |
| `SUPABASE_DB_URL` | Database → Connection string → **URI** |

> `SUPABASE_DB_URL` 里的密码就是建项目时设的数据库密码，忘了可以在 Database → Reset password 重设。

---

## 2. 克隆并安装

```bash
git clone https://github.com/Luckyou-d/Meridian-CRM.git
cd Meridian-CRM
nvm use 22
pnpm install --frozen-lockfile
```

---

## 3. 生成 4 个本地密钥

```bash
echo "INTERNAL_SECRET=$(openssl rand -hex 32)"
echo "CPF_ENCRYPTION_KEY=$(openssl rand -base64 32)"
echo "AI_CRED_AES_KEY=$(openssl rand -base64 32)"
echo "WAHA_BYO_ENCRYPTION_KEY=$(openssl rand -base64 32)"
```

> ⚠️ `AI_CRED_AES_KEY` 一旦用来加密过凭据就不能丢——丢了之后已存的模型凭据无法解密，只能重新录入。

---

## 4. 写 `.env.local`

```bash
cp .env.example .env.local
```

只填这 8 个（`.env.example` 顶部有同样的清单）：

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

其余全部留空即可——**留空是降级，不是崩溃**。

---

## 5. 应用数据库 schema

```bash
pnpm db:migrate
```

这一步把 `supabase/baseline.sql` 应用到你的库（可重复执行）。

> **不要用 `supabase db push`。** 最早的迁移是历史占位，一个全新项目会"看起来迁移成功"但其实不完整——`scripts/db-migrate.sh` 的文件头写明了这一点。

### 没有 `psql` 怎么办

用 Docker 跑一次（把 `$URL` 换成你的连接串）：

```bash
docker run --rm -v "$PWD/supabase:/sql" postgres:16 \
  psql "$URL" -v ON_ERROR_STOP=1 -f /sql/baseline.sql
```

---

## 6. 建第一个账号

应用**没有注册页**——第一个用户由脚本创建（幂等，可重复执行）：

```bash
OWNER_EMAIL='voce@empresa.com' \
OWNER_PASSWORD='uma-senha-com-12-ou-mais' \
OWNER_ORG_NAME='Minha Empresa' \
pnpm exec tsx scripts/bootstrap-owner.ts
```

它会创建：auth 用户 → 组织 → admin 关联 → 平台管理员。之后登录，onboarding 会引导剩下的部分。

---

## 7. 启动

```bash
# 终端 1：Web
pnpm dev

# 终端 2：Agent 执行进程（工作台要跑任务就需要它）
pnpm worker
```

打开 <http://localhost:3000/app> 用第 6 步的邮箱密码登录。

---

## 8. 绑定模型并跑第一个任务

1. 进 **AI → 凭据**，绑定一个模型提供方（OpenAI / Anthropic / Google / 兼容端点都行）
2. 进 **AI → 工作台**
3. 选一个内置 Agent + 一个 CRM 对象 → 发起任务
4. 在同一条时间线上看上下文、工具调用、审批与数据变化

> 没有模型凭据也能登录、也能看界面——只是 Agent 不会产出结论。这不是"坏了"。

---

## 9. 验证装对了

| 检查 | 期望 |
|---|---|
| `pnpm typecheck` | 0 error |
| `pnpm lint` | 0 error |
| `pnpm test:unit` | 全绿（本机慢，可以先只跑 `pnpm exec vitest run lib/channels`） |
| `pnpm test:db` | 需要 Docker；跑一遍 baseline 的 install + update 两遍 |
| 浏览器 | `/app` 能登录，侧边栏能切页 |

---

## 10. 常见错误

| 现象 | 原因 | 处理 |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL é obrigatória` | `.env.local` 没读到 | 确认文件在仓库根目录，且 `pnpm dev` 是从根目录起的 |
| 登录后立刻被踢回登录页 | cookie 与 `NEXT_PUBLIC_APP_URL` 不一致 | 用 `http://localhost:3000`，不要混用 `127.0.0.1` |
| `pnpm db:migrate` 报 `psql: command not found` | 缺 psql | 用第 5 步的 Docker 方案 |
| 迁移中途 `permission denied for schema public` | 连接串用了非 owner 角色 | 用 Supabase 的 `postgres` 用户 |
| 工作台一直转圈 | 没起 `pnpm worker` | 另开终端跑 `pnpm worker` |
| 日志里 `rate limit in-memory` | 没配 Upstash | 单实例可忽略；多实例必须配 |

---

## 11. 可选：加 Redis

```bash
UPSTASH_REDIS_REST_URL=https://xxxx.upstash.io
UPSTASH_REDIS_REST_TOKEN=xxxx
```

不配的话 rate limit 落在进程内存里——单进程够用，多 worker 会各算各的。

---

## 12. 接入 Telegram（进行中）

Telegram 渠道的**数据层、出站适配器、入站 webhook** 都已实现并有测试覆盖，但**还没有连接界面**，也还没有创建 `channel_sessions` 行的入口。也就是说：

- ✅ 代码路径完整（`lib/channels/telegram/`，125 个渠道测试）
- ❌ 不能从界面上"点一下就接上"

现在能做的验证是代码级：`pnpm exec vitest run tests/unit/telegram-*`。端到端联调需要先补一个连接入口（下一步的工作）。

已经实现、可以直接读的部分：

| 位置 | 内容 |
|---|---|
| `lib/channels/telegram/envelope.ts` | 线上契约校验（`update_id` 是幂等键） |
| `lib/channels/telegram/webhook.ts` | 常量时间比较 `X-Telegram-Bot-Api-Secret-Token` |
| `lib/channels/telegram/ingest.ts` | 联系人/会话/消息落库，`update_id` 幂等 |
| `lib/channels/telegram/adapter.ts` | 出站；私聊**不按电话寻址** |
| `supabase/migrations/…0409_telegram_canal.sql` | CHECK 约束与 `telegram_bot_id` |

---

## 下一步

- 完整配置（WhatsApp、飞书、Mem0/WeKnora/Langfuse、Docker 部署）：[`docs/SETUP.md`](./SETUP.md)
- 架构与设计纪律：[`docs/architecture/`](./architecture)、[`docs/doctrine/`](./doctrine)
- 自托管一键装：`hostgator-setup-kit/install.sh`
