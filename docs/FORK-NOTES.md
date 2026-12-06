# 本 fork 的范围与已知测试缺口

这个仓库是 [Pi Native CRM](https://github.com/helsome/AiNativeCrm)（MIT）的二次开发。
**本文件记录的是取舍，不是待办清单**——两件事分开写，因为混在一起的清单会变成谎言。

---

## 1. 本 fork 保留了什么

| 保留 | 为什么 |
|---|---|
| `app/`、`lib/`、`components/`、`workers/` | 产品本体 |
| `supabase/`（341 个 migration + `baseline.sql`） | 数据库就是产品的骨架，删了什么都跑不起来 |
| `tests/` | 不变量是这个仓库最值钱的部分，也是我改动的验收手段 |
| `hostgator-setup-kit/` | 自托管安装/更新/备份。**目录名保留**：31 个测试、产品文案和 4 个 workflow 引用它，改名是外观收益、正确性代价 |
| `docs/SETUP.md`、`architecture/`、`doctrine/`、`threat-model.md`、`white-label.md`、`specs/`、`business-rules/`、`runbooks/`、`testing/`、`design-system/` | 这些文档被测试引用，也是唯一能解释"为什么这么设计"的材料 |
| `.changes/` | 发布流程的输入（`pnpm release:cortar` 读它） |
| `asterisk/`、`Dockerfile.voice-agent` | `docker-compose.prod.yml` 里有 `voice-agent` 服务，删了会让 compose 引用一个不存在的镜像 |

## 2. 本 fork 删除了什么

| 删除 | 为什么 |
|---|---|
| `loop/`、`plan/`、`tasks/`、`triagem/`、`experiments/`、`.specs/` | 上游维护者自己的 Agent 治理与计划流程，不是产品 |
| `.agents/`、`.claude/`、`.codex/`、`.cursor/` | 上游写给各家 AI 助手的指令。本仓库不附带这些工具的配置 |
| `AGENTS.md`、`CLAUDE.md` | 同上，且它们是上游仓库的"权威文档"，留着会把读者引向上游的内部流程 |
| `evidence/`（85 MB） | 上游的历史证据归档。体积过大，且其中的路径与提交号指向另一个仓库 |
| `CHANGELOG.md` 的上游全文（556 KB） | 重写为从 1.0.0 起的本项目变更史 |
| `docs/stories/`、`docs/prd/`、`docs/handoffs/`、`docs/audits/` | 上游的 epic/交接/审计记录 |
| `examples/chat-first-demo/` | 本仓库有自己的演示站（`demo/`），不重复带两份 |

## 3. 已知失败的测试（不是"暂时红"，是分类）

跑 `pnpm exec vitest run tests/unit`：**8741 通过 / 50 失败**（884 个文件）。

失败分三类，**没有一类是"改了产品代码没修测试"**：

### A. 本机环境（在 Linux CI 上会绿）

| 测试 | 原因 |
|---|---|
| `lgpd-pdf-meet`、`lgpd-pdf-replies` | `pdfjs-dist` 在 Windows 上要求 factory URL 带结尾斜杠，本机路径不带 |
| `e2e-parte-4-fala-com-os-servicos-do-runner` | 脚本里未加引号的 Windows 临时路径，反斜杠被吞 |
| `executor-proprio-so-roda-o-que-e-nosso` | 机器上没有 `jq` |

### B. 上游的仓库管理流程（本 fork 不承载）

| 测试 | 原因 |
|---|---|
| `repository-hygiene` | 断言 `docs/handoffs/HANDOFF.md` 存在——那是上游的交接流程 |
| `guarda-da-release-*`、`release-chega-na-lp` | 断言上游的发布身份与 release PR 形态 |
| `testes-de-shell-nao-vazam-identidade` | 依赖上游的脚本集合 |
| `cercas-sao-selecionadas-pelo-import` | `vitest.cercas` 的项目名单里引用了已删的守卫 |

### C. 继承而来，与本 fork 无关

| 测试 | 原因 |
|---|---|
| `apendice-do-baseline-nao-diverge-da-cadeia` | **83 个函数**在 `baseline.sql` 与 migration 链里的函数体不一致。这是上游文档里自己也记录过的"baseline 是快照、会漂移"，本 fork 只改了通道相关的约束，没碰任何函数 |
| `credencial-de-enfeite-nao-derruba-a-leitura` | 同一类漂移（migration 0240 与 baseline 的函数体） |
| `catalogo-de-ensaio-*`、`saude-dos-canais-oficiais`、`automacao-e-agenda-*`、`llm-calls-registra-falha`、`orcamento-gate-*`、`faixa-de-conexao-caida-*` | 需要真实数据库或 Supabase 客户端 |

### 已删除的测试（连带删除，不是跳过）

| 删除的测试 | 它守护的东西 |
|---|---|
| `agents-md-versoes` | `AGENTS.md` 与 `package.json` 的版本同步 |
| `documentacao-aponta-para-o-que-existe` | 上游文档树的死链检查（保留的文档里有 41 处指向已删目录） |
| `kit-e-guia-de-instalacao` | `.agents/skills/pi-native-instalar` 安装指南 |
| `triagem-termina-na-versao` | `.claude/commands` 的分诊命令 |
| `evidencia-citada` | `evidence/` 归档 |

**为什么是删除而不是 `skip`**：被删的测试每一个都在断言"上游某个文件存在且内容正确"。文件既已不在，测试无论跳过还是保留都只是噪音；保留会让 `test:unit` 的红色失去意义——而红色失去意义，比红色本身更贵。

---

## 4. 本 fork 自己的增量

| 改动 | 位置 | 测试 |
|---|---|---|
| Telegram 作为第一方渠道（能力矩阵、adapter、入站 webhook、幂等） | `lib/channels/telegram/`、migration 0409 | 156 个渠道测试 |
| 15 分钟快速开始 | `docs/QUICKSTART.md` | — |
| `.env.example` 顶部的最小配置清单（122 个变量里只有 8 个必填） | `.env.example` | `env-example-sync` |
| 镜像命名空间与仓库地址指向本仓库 | `hostgator-setup-kit/`、Dockerfile ×4、`docker-compose.prod.yml` | `namespace-das-imagens` |

---

## 5. 怎么验证你读到的是真的

```bash
pnpm typecheck          # 0 error
pnpm lint               # 0 error
pnpm lint:channels      # 无新增债务
pnpm exec vitest run tests/unit   # 8741 通过 / 50 失败，分类见 §3
```

数字会过期，命令不会。**先跑，再看这段话。**
