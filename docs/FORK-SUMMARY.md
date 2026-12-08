# 相对上游的改动总览

基线：[Pi Native CRM](https://github.com/helsome/AiNativeCrm)（MIT，私有主库 `679e09e8`）。
本文档只写**可复算的事实**；判断与取舍见 [FORK-NOTES.md](./FORK-NOTES.md)。

---

## 一句话

上游是一个功能很多、面向巴西市场的 WhatsApp CRM；本仓库把它裁成一个**可解释的最小完整系统**，并新增了一条**第一方渠道（Telegram）端到端**——从数据库契约到入站验签、幂等落库、连接接口与测试。

---

## 1. 增加的

### 1.1 代码：Telegram 渠道（上游不存在）

| 位置 | 内容 |
|---|---|
| `lib/channels/telegram/` | 7 个文件，**1134 行**（含 connect 的 290 行） |
| `app/api/v1/channels/telegram/route.ts` | 连接 / 读取 / 断开 |
| `supabase/migrations/…0409_telegram_canal.sql` | 迁移（上游 340 → 本仓库 341） |
| `tests/unit/telegram-*.test.ts` | 4 个文件，**55 个用例**，602 行 |

拆开看，这条链路覆盖：

| 层 | 做了什么 |
|---|---|
| 数据层 | `ChannelProvider` 加成员 → 编译器一次性报出 **6 处**必须表态的位置；能力矩阵新增一行（无 24h 窗口、无模板、无封号风险、平台限速 1 msg/s、语音 `opus-only`）；`conversations.channel` 与 `channel_sessions` 的 CHECK 扩容 |
| 出站 | Bot API 传输（`sendMessage` / `sendChatAction`），429 的 `retry_after` 上抛而不吞；私聊**不按电话寻址** |
| 入站 | 通用 webhook seam 加一个 `case`（路由零改动）；常量时间比对 `X-Telegram-Bot-Api-Secret-Token`（**不是** HMAC，Telegram 不签 body）；`update_id` 幂等；身份进 `contacts.social_identity` |
| 连接 | 建会话 + 加密 webhook 密钥 + 登记 webhook + 与 `getWebhookInfo` **对账**；幂等（重连复用同一行）；失败保留 `FAILED` 行 |

**一个被改掉的原有冲突**：`telegram` 同时存在于合作方网络目录（`inbox: false`）。它变成第一方渠道后，同一个名字对应两种传输——合作方写进 `conversations.channel` 的 `telegram` 会被路由到 Bot API 的 adapter。该目录项已移除。

### 1.2 交付：4 个镜像 + 2 个 Release

| 项 | 状态 |
|---|---|
| `ghcr.io/luckyou-d/pi-native-crm{,-worker,-scheduler,-voice-agent}` | 已发布（`0.1.1`） |
| GitHub Release | `v0.1.0`、`v0.1.1`（含源码 zip） |
| `db-contract.yml` | **新增 workflow**：`baseline.sql` 连跑两遍 + 全部不变量，与继承的门禁解耦 |

### 1.3 界面资产（上游只有文字 logo）

| 文件 | 用途 |
|---|---|
| `assets/logo.svg`、`logo-mono.svg` | 主标 / 单色版（M + 子午线固定点） |
| `logo-{512,180,32,16}.png` | 头像、apple-touch、favicon |
| `social-preview.png` | GitHub 社交卡片 1280×640 |
| `docs/screenshots/` 10 张 | 从演示站 Playwright 实拍，覆盖工作台/记忆/评测/漏斗/雷达/移动端 |

### 1.4 文档

| 新增 | 说明 |
|---|---|
| `README.en.md` | 与中文版 1:1 对应 |
| `docs/QUICKSTART.md` + `.en.md` | 15 分钟路径，8 个变量（上游是 120 个不分主次的清单） |
| `docs/LANGUAGE.md` | 语言规范 + **未达标清单** + 复算命令 |
| `docs/FORK-NOTES.md` | 范围、删除清单、测试缺口分类、**有意留的边界** |
| `fork-known-gaps.json` + 守卫测试 | CI 排除清单是**数据**，条目必须被文档说明、文件必须存在、`ambiente` 类上限 3 条 |

---

## 2. 删除的

上游带着大量**维护者自己的流程产物**，与产品运行无关：

| 删除 | 体积 | 原因 |
|---|---|---|
| `evidence/` | **85 MB** | 历史证据归档，路径与提交号指向另一个仓库 |
| `.agents/`、`.claude/`、`.codex/`、`.cursor/`、`.specs/` | ~2.6 MB | 写给各家 AI 助手的指令 |
| `loop/`、`plan/`、`tasks/`、`triagem/`、`experiments/` | ~2.9 MB | 维护者的 Agent 治理与计划流程 |
| `examples/` | 521 KB | 上游自带的演示站（本仓库有自己的 `demo/`） |
| `AGENTS.md`、`CLAUDE.md` | 99 KB | 上游仓库的"权威文档"，留着会把读者引向不存在的目录 |
| `CHANGELOG.md`（原文） | **544 KB** → 55 行 | 重写为从 1.0.0 起的本项目变更史 |
| `docs/stories/`、`prd/`、`handoffs/`、`audits/` | — | epic / 交接 / 审计记录 |

`docs/` 从 **269 篇**降到 **116 篇**。我重写的入口文档（`index.md`、`README`、`QUICKSTART`、`LANGUAGE`、`FORK-NOTES`）**死链为 0**；`docs/index.md` 原来是中文却指向 `VISION.md`、`AGENTS.md`、`loop/` 等 8 个已删路径。

继承文档里还剩 **18 处**死链，全部指向本仓库有意删除的产物，不修是选择：

| 目标 | 处数 | 为什么留着 |
|---|---|---|
| `evidence/`（85 MB 证据归档） | 3 | 体积与归属都不属于本仓库 |
| `CLAUDE.md`、`triagem/`、`tasks/`、`examples/` | 8 | 上游的内部流程与自带演示站 |
| `docs/research/`、`docs/design/`、`support-sessions.md` | 7 | 上游规划档案，会过期 |

改这 18 处要逐句判断"这句话现在还成不成立"，属于翻译级的独立任务；修死链而不修语义只会把"指错"换成"指对但内容过期"。

---

## 3. 修改的（不是新增，是改对）

| 改动 | 原状 | 现状 |
|---|---|---|
| 仓库身份 | `ghcr.io/helsome`、`AiNativeCrm` 散落在 kit、compose、Dockerfile ×4、workflow | 统一到本仓库；**仓库名参数化**（`NOME_DESTE_REPO`），换 fork 只改一行 |
| `ci.yml` | 跑全量，继承的失败让徽章无意义 | 加 `FORK_GAPS=1` 只在本仓库"承诺维护"的范围上度量；本地仍跑全量 |
| `e2e.yml` | 每次 push 触发 5 个分区（≈30 min） | 只在 PR / 手动触发；聚合器与分区逻辑未动 |
| `publish-image.yml` | 无 `permissions`（推 GHCR 必然 403）；smoke 的 build 与 run tag 不一致 | `packages: write`；tag 统一，并**补了一条断言检查 build 侧** |
| `round-2 修复` | 缺 `public/`（镜像 `COPY` 失败 + 推送通知的 service worker 缺失） | 从上游恢复 |
| `.env.example` | 122 个变量、无主次 | 顶部"最小必填 8 个"+ 每个变量的降级说明 |
| `CONTRIBUTING.md` | 葡语，指向已删的 `docs/stories/epics/` | 重写为中文，含三类改动的额外纪律 |
| `SECURITY.md` | 上游葡语模板 | 中文，含私密报告渠道与自托管清单 |
| `docs/index.md` | 中文但内容是上游索引（8 处死链） | 只列实际存在的文档 + 语言标注 + **"怎么判断文档还能不能信"** |

---

## 4. 数字

| 指标 | 上游 | 本仓库 |
|---|---|---|
| migration | 340 | **341** |
| 渠道测试 | 0 | **127**（`lib/channels` + 能力矩阵 + 渠道词表 + telegram 四个文件） |
| Telegram 专用测试 | 0 | **55** |
| `docs/*.md` | 269 | 116 |
| 死链 | 8（`docs/index.md`） | **18**，全部指向本仓库**有意删除**的上游产物 |
| 镜像 | 未发布 | **4 个已发布** |
| Release | 0 | **2** |
| 仓库 `.git` | — | 36 MB |

`ci`、`db-contract`（pg15 + pg17 两条 major）、`perf` 全绿；`typecheck` / `lint` / `lint:channels` 全绿。

---

## 5. 怎么描述这个项目（两种粒度）

### 5.1 项目描述（不涉及个人贡献）

> Meridian CRM 是一个自托管的 AI-native CRM。核心主张是把**渠道差异收敛为一份能力契约**：上层 Agent 循环与发送护栏只问"这个渠道允许什么"，不问"这是哪个渠道"。执行被拆成模型循环、业务治理与持久 Worker 三层，分别承担推理、授权与队列租约；评测以确定性断言 + 独立语义 Judge 组合，旧评审须匹配运行材料与评测版本才可复用。
>
> 仓库包含完整系统（Next.js + Postgres/RLS + 341 个迁移）、可交互演示站、15 分钟快速开始、双语文档，以及一套以数据库不变量与"一条约束只重建一次"为核心的 CI 门禁。

### 5.2 我这一段做了什么（如实）

> 在既有开源 CRM 上新增**一条第一方渠道的端到端实现**：只往 provider 联合类型加一个成员，让编译器报出 6 处必须表态的契约面（能力矩阵、渠道分类、adapter 注册、模板来源、两个既有守卫），再补齐 DB 迁移、出站 adapter、入站验签与幂等落库、连接接口与 55 个测试。
>
> 过程中处理了三类真实约束：① 仓库原本把 `telegram` 当作"不存在的渠道"的标准反例用在 3 个守卫里；② 合作方目录里的同名渠道会造成**同一名字对应两种传输**的误路由；③ 共享的会话 upsert RPC 写死了 `channel='whatsapp'`，选择不复用、而不是继承"先写错再改对"的窗口。
>
> 另外把交付层修通：4 个镜像发布（含 `stable` 提升）、两个 Release、独立数据库契约 workflow、双语 README 与语言规范，并修复了上游遗留的 smoke tag 不一致（该 gate 只断言了配对的一半，所以一直是绿的）。

---

## 6. 复算

```bash
git log --oneline | wc -l                                    # 本仓库提交数
ls supabase/migrations/*.sql | wc -l                         # 迁移数
pnpm exec vitest run lib/channels tests/unit/telegram-*      # 渠道与 Telegram 用例
find docs -name '*.md' | wc -l                               # 文档篇数
```
