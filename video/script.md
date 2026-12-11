# 分镜脚本 · Meridian CRM 讲解片

总时长 58s，1920×1080 @30fps。时间点与 `explainer.html` 的 `TIMELINE` 一一对应。

| 时间 | 眉标 | 画面 | 字幕 |
| --- | --- | --- | --- |
| 0.0–3.6 | — | Meridian 标识 + 名称 | 面向跨境客户经营的 AI-native CRM / 渠道差异收敛为能力契约 · 行动受控 · 来源可核验 |
| 3.6–11.2 | `CAPABILITY 01 — CHANNEL CONTRACT` | 左：四个真实差异（消息窗口 / 模板审批 / 封禁风险 / 身份标识）；右：能力矩阵表（5 个渠道 × 窗口 / 模板 / 封禁 / 限速） | One contract, five channels / 渠道差异只准出现在一个地方，上层只问「这个渠道允许什么」 |
| 11.2–18.4 | `CAPABILITY 02 — WORKBENCH` | 真实工作台截图（`demo-workbench-agent.png`）+ 右侧同一时间线的五类事件 | Task in, trace out / 选定客户范围发起任务，看到的不是一段回复，是执行过程 |
| 18.4–25.6 | `CAPABILITY 03 — CONTROLLED EXECUTION` | 三张效果卡：只读 / 可逆写入 / 客户外发；底部深色带：取消与崩溃后的恢复分支 | Effects are declared, not inferred / 工具按效果分级；外发由护栏执行，不由模型自由选择 |
| 25.6–33.4 | `CAPABILITY 04 — CHANNEL ONBOARDING` | 左：新增渠道四处契约 + 不变量；右：telegram 六个细节 + 两种验签的差别 | Four places, or silent failure / 加一个渠道不是加一个 if：漏一处，编译和单测都不报错 |
| 33.4–40.6 | `CAPABILITY 05 — GROUNDING & EVALS` | 三层依据（SQL / Mem0 / WeKnora）+ 评测与门禁卡；底部三块引用卡 | Receipts, then judges / SQL 是事实源，外部记忆只排序；先核对断言，再做语义评审 |
| 40.6–47.0 | `THE PRODUCT` | 两张真实界面：业务本体论与评测、会话收件箱，附三枚数字 pill | Same data, three angles / 评测口径 · 会话收件箱 · 销售漏斗，都落在同一份 CRM 事实之上 |
| 47.0–53.4 | `ENGINEERING` | 四个数字方块 + 「每个红都要有名字」深色带 + 技术栈 | Green means something / 测试与不变量是改动这里的验收手段，缺口写在明面上 |
| 53.4–58.0 | — | 标识 + 名称 + 域名 | Agents that show their work / meridian.harveydu.top |

## 逐屏依据

**01 渠道契约**：`lib/channels/capabilities.ts`（`CHANNEL_CAPABILITIES` 是穷尽 `Record<ProviderDeMensagem, …>`，
字段为 `freeformOutsideWindow` / `requiresTemplates` / `canManageTemplates` / `banRisk` /
`minIntervalMs` / `voiceNote` / `groups` / `costPerMessage`）；`lib/channels/types.ts`（provider 联合类型）；
`docs/doctrine/restricao-de-canal.md`（「feature 不问跟谁说话，只问渠道允许什么」）。

矩阵取值全部来自源码：`waha` 自由/无模板/有封禁风险/自适应限速；`meta_cloud` 与 `zernio`
24h 窗口 + 需模板 + 6000ms；`zernio_social` 24h 窗口 + 无模板 + 1000ms；`telegram` 自由 + 无模板 +
无封禁 + 1000ms。

**02 工作台**：`docs/screenshots/demo-workbench-agent.png`（来自 `demo/`，虚构数据）；
事件类型与 `lib/ai/agents/workbench-events.ts`、`workbench-state.ts` 的执行状态一致。

**03 受控执行**：`lib/ai/agents/tool-effects.ts`（`read` / `reversible_write` 带 `compensationTool` /
`external`，未登记工具返回 `null` 即拒绝）；`workbench-job-lease.ts`（写前校验租约）；
`workbench-send-decision-recovery.ts`（注释写明只补观察 + 排下一个 job，never re-executes send）；
`workers/agent-worker/main.ts`（graceful shutdown 与 reaper）。

**04 接新渠道**：`README.md`「接入新渠道」四行表格（四处契约与各自漏掉的后果）；
`lib/channels/telegram/webhook.ts`（`X-Telegram-Bot-Api-Secret-Token` + `timingSafeEqual`，长度不同直接 false）；
`supabase/migrations/20261004000000_0409_telegram_canal.sql`（`channel_sessions` 的 CHECK 加入 `telegram`）；
`tests/invariants/canal-da-conversa-banco-x-catalogo.test.ts`（约束与运行时目录比对）。

**05 依据与评测**：`lib/ai/integrations/mem0.ts`（`confirmed: z.literal(true)`，组织 + 联系人哈希作用域）；
`weknora.ts`（页面版本与只读页面）；`lib/ai/evals/*`（确定性维度 + 语义 Judge + 保存的评审要匹配材料指纹）；
`README.md`「测试」一节（`baseline.sql` 跑两遍以证明幂等）；`.github/workflows/ci.yml`（PG15 与 PG17 两个 major）。

**06 产品界面**：`docs/screenshots/demo-ontology-eval.png`（44 题基准、280 组双库不变式、7 维评分均为
该页面上的真实数字）、`demo-inbox.png`。页脚标注 demo 为静态演示。

**07 工程**：`docs/FORK-NOTES.md`「已知失败的测试」（8,741 通过 / 50 失败 / 884 文件；CI 用
`FORK_GAPS=1` 排除 19 个文件，清单在 `fork-known-gaps.json`，由守卫测试看住）；`supabase/migrations` 341 个。

## 修改须知

- 改时间轴只改 `explainer.html` 的 `TIMELINE`。
- 新增一屏：复制一个 `<section class="scene">`，给元素加 `data-a="秒"`（进场延迟），在 `TIMELINE` 插入区间。
- 换成新截图：直接引用 `docs/screenshots/` 下的图（`<img src="../docs/screenshots/…">`）；两列排版是流式的，不用手算高度。
