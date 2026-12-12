<div align="center">

<img src="./assets/logo.svg" width="76" height="76" alt="Meridian CRM">

# Meridian CRM

**面向跨境客户经营的 AI-native CRM —— 把渠道差异收敛为能力契约，让 Agent 在受控范围内读取事实、分析商机、产出带来源的报告。**

[▶ 在线演示](https://meridian.harveydu.top) · [架构](#架构) · [快速开始](#快速开始) · [接入新渠道](#接入新渠道) · [文档](./docs) · [English](./README.en.md)

</div>

---

### 介绍视频

<p align="center"><a href="https://luckyou-d.github.io/Meridian-CRM/video.html"><img src="./docs/media/video-poster.jpg" alt="Meridian CRM 讲解片：渠道能力契约 → 受控执行 → 评测门禁" width="1000" /></a></p>

<p align="center"><a href="https://luckyou-d.github.io/Meridian-CRM/video.html">▶ 观看产品介绍视频</a> · 58 秒 · 1080p · <a href="https://github.com/Luckyou-d/Meridian-CRM/raw/main/docs/media/explainer.mp4">下载</a></p>

### 界面

![工作台：客户与线索](./docs/screenshots/demo-workbench.png)

<p align="center"><sub><b>客户与线索</b> · 触达渠道、关联商机、AI 状态与待人工确认项，在同一张表里（<a href="https://meridian.harveydu.top">在线演示</a>）</sub></p>

<details>
<summary><b>更多界面截图（8 张：工作台、本体论与评测、记忆、收件箱、漏斗、看板、雷达、移动端）</b></summary>

| **Agent 工作台**：受控行动 / 需审批 / MISSION 外发护栏，场景卡片直接发起 | **业务本体论与评测**：口径目录、双库 PG15+PG17 门禁、七维评分 |
|---|---|
| ![Agent 工作台](./docs/screenshots/demo-workbench-agent.png) | ![业务本体论与评测](./docs/screenshots/demo-ontology-eval.png) |

| **客户记忆与规则**：哪些事实能进上下文、哪些要人工确认 | **会话收件箱**：多渠道线程、人工接管与 AI 托管并存 |
|---|---|
| ![客户记忆与规则](./docs/screenshots/demo-memory.png) | ![会话收件箱](./docs/screenshots/demo-inbox.png) |

| **销售漏斗**：按阶段推进，停滞项有风险标记 | **概览看板**：待拍板、停滞、今日日程一屏 |
|---|---|
| ![销售漏斗](./docs/screenshots/demo-funnel.png) | ![概览看板](./docs/screenshots/demo-overview.png) |

| **停滞风险雷达**：谁该跟进而没跟 | **移动端会话收件箱**：同一份数据的窄屏形态 |
|---|---|
| ![停滞风险雷达](./docs/screenshots/demo-radar.png) | ![移动端会话收件箱](./docs/screenshots/demo-mobile.png) |

**架构导览**（演示开屏的那一页）

![架构导览](./docs/screenshots/demo-architecture.png)

</details>

> 以上截图全部来自 `demo/` 的静态演示：数据是虚构的，交互只写 localStorage，**不会有任何真实外发**。
> 演示是**界面形态**，不是运行中的系统；真实系统的验证证据在 [docs/FORK-NOTES.md](./docs/FORK-NOTES.md)。

---

## 它是什么

跨境销售的客户不只在 WhatsApp 里：不同地区的客户分散在多个即时通讯渠道，而各渠道的消息窗口规则、模板审批、封禁风险与身份标识完全不同——同一套发送策略在一个渠道合规，在另一个渠道就会被拒或被限流。

Meridian CRM 以 CRM 保存客户与商机事实，把渠道差异收敛成一份**渠道能力契约**，让上层的 Agent 循环与发送护栏只问「这个渠道允许什么」，不问「这是哪个渠道」。Agent 在选定范围内读取已确认记忆与产品依据、协作分析商机，产出带来源与缺失项的报告；执行轨迹与分层评测沉淀为可回归的失败样本，为资料、工具与流程的人工修正提供依据。

> `demo/` 是无后端的交互演示（静态站，已部署）；仓库根目录是真实系统，包含数据库、执行内核、工具端口与测试。

**核心能力**

- **Agent 工作台**：以客户/商机为入口发起任务，在同一时间线上查看上下文、工具调用、审批与 CRM 的实际变化，刷新后仍可续读。
- **受控执行**：工具按效果分类（只读 / 可逆写入 / 客户外发 / 不可逆），读写经过工具端口，权限与组织作用域贯穿执行。
- **持久任务**：模型一次返回不等于任务完成。执行拆为模型循环、业务治理与持久 Worker，分别承担推理、授权与队列租约/恢复。
- **知识与记忆分层**：客户确认事实以 SQL 为权威，外部记忆服务只参与可选排序；公司知识检索绑定实际观察的来源版本。
- **评测回归**：确定性检查 + 独立语义 Judge，旧评审须匹配运行材料与评测版本才可复用。

## 架构

```
自然语言任务 + CRM 对象
          │
          ▼
上下文构建：CRM · 知识 · 记忆 · Skills · 历史 Run
          │
          ▼
Agent 执行内核  ◄────────────  工具结果 / 人工确认
          │                            ▲
          ▼                            │
业务 Harness：作用域 · 效果分类 · 审批 · 预算 · 恢复
          │
          ▼
工具端口（MCP）─────► 业务操作 ─────► Observation
          │
          ▼
CRM 状态变化 + Run 事件 + Trace + 评测
```

| 层 | 位置 | 职责 |
|---|---|---|
| 应用层 | `app/`、`components/` | Next.js App Router：界面 + Route Handlers |
| 执行内核 | `lib/agent-runtime/`、`lib/agent-engine/` | 模型与工具循环、业务 Harness、护栏链 |
| 工具端口 | `lib/mcp/` | MCP 工具契约、Schema、授权与审计 |
| 数据层 | `supabase/` | Postgres + RLS，多租户隔离；`baseline.sql` 可重复安装 |
| 渠道层 | `lib/channels/` | 渠道能力矩阵与 adapter，收敛渠道差异 |
| 异步执行 | `workers/`、`scripts/` | 队列消费、cron、持久任务 |

更详细的设计说明见 [docs/architecture](./docs/architecture)、[docs/doctrine](./docs/doctrine)、[docs/threat-model.md](./docs/threat-model.md)。

## 仓库结构

```
.
├── app/ components/ lib/ workers/   # 完整系统（Next.js + Agent 运行时 + Worker）
├── supabase/                        # 数据库迁移与可重复安装的 baseline.sql
├── tests/                           # 单元测试 + 数据库不变量（RLS/契约一致性）
├── demo/                            # 交互演示站（静态，无后端，独立部署）
│   ├── public/                      # 演示页面
│   └── src/worker.js                # 边缘 worker（自定义域名）
├── hostgator-setup-kit/             # 自托管安装/更新/备份脚本
├── docs/                            # 架构、部署、威胁模型
├── Dockerfile*                      # web / worker / scheduler 镜像
└── docker-compose*.yml
```

> `demo/` 与根目录是两套独立产物：`demo/` 只读 fixtures 与录制，不调用真实模型；根目录系统才连数据库与模型。

## 快速开始

### 零配置：看演示

直接打开 [在线演示](https://meridian.harveydu.top)，或本地起静态站：

```bash
node scripts/serve-agent-demo.mjs     # 若该脚本存在；否则用任意静态服务器指向 demo/public
```

### 本地跑起真实系统

前置：**Node.js 22**、**pnpm**、一个 Supabase 项目（数据库 + Auth + Storage）、一个 Upstash Redis。

> 📘 完整步骤见 **[docs/QUICKSTART.md](./docs/QUICKSTART.md)**（15 分钟，只需 8 个变量）。下面是速览。

```bash
git clone https://github.com/Luckyou-d/Meridian-CRM.git
cd Meridian-CRM
nvm use 22
pnpm install --frozen-lockfile
cp .env.example .env.local
```

最小必填（其余可留空，会降级而非崩溃）：

```bash
# 来自 Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_DB_URL=              # Settings → Database → URI

# 本地生成，妥善保存
INTERNAL_SECRET=              # openssl rand -hex 32
CPF_ENCRYPTION_KEY=           # openssl rand -base64 32
AI_CRED_AES_KEY=              # openssl rand -base64 32
WAHA_BYO_ENCRYPTION_KEY=      # openssl rand -base64 32

# 应用地址
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

初始化数据库并启动：

```bash
pnpm db:migrate        # 应用 supabase/baseline.sql（可重复执行）
pnpm dev               # Web
pnpm worker            # Agent 执行进程（另一个终端）
pnpm dev:crons         # 本地调度（可选）
```

打开 <http://localhost:3000/app>，登录后在组织模型配置页绑定模型凭据，选择内置 Agent 与 CRM 对象开始运行。

首个账号由脚本创建（应用没有注册页）：

```bash
OWNER_EMAIL='you@example.com' OWNER_PASSWORD='a-strong-password-12+' \
OWNER_ORG_NAME='My Company' pnpm exec tsx scripts/bootstrap-owner.ts
```

> 配置参考：[docs/QUICKSTART.md](./docs/QUICKSTART.md)（15 分钟、8 个变量）与 [docs/SETUP.md](./docs/SETUP.md)（逐变量）。各文档的语言与状态见 [docs/LANGUAGE.md](./docs/LANGUAGE.md)。

## 接入新渠道

新增一个渠道不是「加一个 if」，而是同时补齐四处契约——漏掉任何一处，编译和单测都不会报错，但线上会静默失败：

| # | 位置 | 改什么 | 漏掉的后果 |
|---|---|---|---|
| 1 | `lib/channels/types.ts` | 在 provider 联合类型中加入新渠道 | 类型层面不存在该渠道 |
| 2 | `lib/channels/capabilities.ts` | 补一行能力声明（窗口、模板、封禁风险、身份标识…） | 编译器会拒绝（`Record` 是穷尽的） |
| 3 | `supabase/migrations/` | 扩充 `channel_sessions` 与 `conversations.channel` 的 CHECK | Webhook 永久重投失败（23514） |
| 4 | `lib/channels/<name>/` + webhook 路由 | 验签（fail-closed）、幂等键、adapter | 重投产生重复会话 |

`tests/invariants/canal-da-conversa-banco-x-catalogo.test.ts` 会把数据库约束与运行时渠道目录比对——第 3 步漏了，它会红。

### Telegram 是这条路径的活样本

本仓库的 `telegram` 渠道（Bot API，非第三方中转）就是按上面四处补齐的，可以当作模板读：

- **编译器替你数契约面**：只往 `ChannelProvider` 加一个成员，`tsc` 会一次性报出 **6 处**必须表态的位置（能力矩阵、provider 分类、adapter 注册表、模板来源、两个既有测试）。这不是噪音，是「漏一处就静默失败」的清单。
- **同一个名字不能对应两种传输**：`telegram` 原本还挂在合作方网络目录里（`inbox: false`）。它变成第一方渠道后，那条目录项被移除——否则合作方写进 `conversations.channel` 的 `telegram` 会被路由到 Bot API 的 adapter，用对方不认识的 chat id 发送。
- **验签不可类比**：WAHA 用 HMAC-SHA512 签名体，Telegram 用 `X-Telegram-Bot-Api-Secret-Token` 头。把「验签」抽象成一种做法，换来的是假的安全。
- **身份是不透明的**：chat id 存 `contacts.social_identity`，**不**并入电话号码——否则电话索引与去重会被不同渠道的标识互相污染。

## 测试

```bash
pnpm typecheck        # TypeScript
pnpm lint             # ESLint
pnpm test:unit        # 单元测试
pnpm test:shell       # 结构守卫
pnpm test:db          # 数据库不变量 + RLS 隔离（需要 Docker）
pnpm test:e2e         # 浏览器测试（Playwright）
```

`pnpm test:db` 会起一个临时 Postgres，把 `supabase/baseline.sql` 跑两遍（install + update）以证明幂等，再跑不变量套件。

## 自托管

```bash
bash hostgator-setup-kit/install.sh      # 交互式安装（Docker + Compose）
bash hostgator-setup-kit/update.sh       # 升级
bash hostgator-setup-kit/backup.sh       # 备份
```

镜像通过 `.env` 中的 `APP_IMAGE` / `WORKER_IMAGE` / `SCHEDULER_IMAGE` 固定版本号——不要用浮动 tag。

> ⚠️ **GHCR 的包默认是私有的**（仓库公开不影响包）。第一次发布后要把四个 package 逐个改成 Public，否则 VPS 上的 `docker compose pull` 会报 denied：
> `https://github.com/users/Luckyou-d/packages/container/pi-native-crm/settings` → Danger Zone → Change visibility。
> `install.sh` 会自己解析最新已发布版本（`_common.sh` 的 `ultima_versao_publicada`），所以 `:stable` 只是兜底值。

## 文档

| 文档 | 内容 |
|---|---|
| [docs/QUICKSTART.md](./docs/QUICKSTART.md) | 15 分钟跑起来（[English](./docs/QUICKSTART.en.md)） |
| [docs/SETUP.md](./docs/SETUP.md) | 逐变量配置参考（葡语原文，见语言规范） |
| [docs/architecture](./docs/architecture) | 分层与请求流程 |
| [docs/doctrine](./docs/doctrine) | 渠道限制、打包、迁移等设计纪律 |
| [docs/threat-model.md](./docs/threat-model.md) | 自托管攻击面 |
| [docs/white-label.md](./docs/white-label.md) | 品牌与多租户定制 |
| [docs/FORK-NOTES.md](./docs/FORK-NOTES.md) | 本 fork 的范围、删除了什么、已知测试缺口 |
| [docs/LANGUAGE.md](./docs/LANGUAGE.md) | 哪份文档是什么语言，以及为什么 |

## 许可与致谢

本项目以 MIT 许可发布，见 [LICENSE](./LICENSE)。

内核基于 [Pi Native CRM](https://github.com/helsome/AiNativeCrm)（MIT，© 2026 Rafael Melgaço）二次开发，保留原版权声明；本仓库的增量与改动见 git 历史。
