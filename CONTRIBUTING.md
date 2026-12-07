# 参与开发

本仓库是 [Pi Native CRM](https://github.com/helsome/AiNativeCrm)（MIT）的二次开发，范围声明见 [docs/FORK-NOTES.md](./docs/FORK-NOTES.md)。动手之前先读那一份——它写清了本仓库承诺维护什么、哪些部分属于继承。

---

## 1. 先读什么

| 顺序 | 文档 | 为什么 |
|---|---|---|
| 1 | [docs/QUICKSTART.md](./docs/QUICKSTART.md) | 先把系统跑起来，8 个变量 |
| 2 | [docs/FORK-NOTES.md](./docs/FORK-NOTES.md) | 本 fork 的范围、已删除的上游产物、已知测试缺口 |
| 3 | [README.md](./README.md) 的「架构」与「接入新渠道」 | 分层与契约面 |
| 4 | [docs/doctrine/](./docs/doctrine) | 改代码之前必读的设计纪律（葡语原文，见 [docs/LANGUAGE.md](./docs/LANGUAGE.md)） |

> ⚠️ 上游的 `docs/stories/`、`docs/prd/`、`docs/handoffs/` 在本仓库**不存在**。若你在别处看到引用它们，那是上游文档的残留，不要照着找。

---

## 2. 环境

```bash
nvm use 22                 # 仓库有 .nvmrc
pnpm install --frozen-lockfile
pnpm db:migrate            # 需要 SUPABASE_DB_URL；见 docs/QUICKSTART.md
```

---

## 3. 提交前必须跑的检查

```bash
pnpm typecheck        # TypeScript
pnpm lint             # ESLint（0 error 是底线）
pnpm lint:channels    # 渠道 provider 名不得泄漏到 lib/channels/ 之外
pnpm cercas           # 结构守卫（约 30 秒，最容易拦下问题的那个）
pnpm test:unit        # 单元测试
pnpm test:shell       # shell 守卫
```

改到数据库（`supabase/**`、`tests/invariants/**`）时再跑：

```bash
pnpm test:db          # 需要 Docker：baseline 跑两遍（install + update）+ 不变量套件
```

CI 上对应的是 `ci`（含 `verify` 与 `invariants`）与 `db-contract` 两个 workflow。**`pnpm test:unit` 在 CI 上带 `FORK_GAPS=1`**，它会排除 `fork-known-gaps.json` 里登记的文件；本地默认不排除，所以你看到的是全量。两者不一样是有意的——见 `docs/FORK-NOTES.md` §3。

---

## 4. 分支与提交

```
feat/<slug>      # 新功能
fix/<slug>       # 修缺陷
chore/<slug>     # 依赖、配置
docs/<slug>      # 只改文档
```

提交信息用 Conventional Commits，中文可接受，标题用祈使句、不超过 72 字符：

```
feat(channels): add telegram as a first-party channel
fix(ci): restore public/, which the app image COPYs
docs: add 15-minute quickstart
```

---

## 5. 三类改动有额外纪律

### 改数据库

- 新 migration **只增不改**：已应用的 migration 不编辑，用 forward-fix 补。
- 三件套必须同时更新：**migration + `supabase/baseline.sql` 的幂等附录 + `supabase/migrations/MANIFEST.md` 的一行**。漏掉 MANIFEST 会红 `manifest-x-migrations`。
- `baseline.sql` 里**一条 constraint 只有一个 drop+add 块**（`baseline-constraint-reconstruida` 会拦）。加词表值要改那个唯一的块，不要新开一个。

### 加渠道

见 README 的「接入新渠道」四处契约表。经验：只往 `ChannelProvider` 加一个成员，`tsc` 会一次性报出所有必须表态的位置——**它们不是噪音，是清单**。

### 改 workflow

- 每个 job 必须在 `tests/unit/gatilho-dos-jobs-de-entrega.test.ts` 的 `GATILHO_ESPERADO` 里声明触发条件。
- 用到 `./.github/actions/preparar-node` 的步骤必须自带 `timeout-minutes`。
- 不要给 `publish-image.yml` 加 `release:` 触发（会重复构建并移动已发布的版本 tag）。

---

## 6. 新增环境变量

必须同时出现在两处，缺一不可：

1. `.env.example`（附一句它的作用；`env-example-sync` 会比对）
2. `lib/env.ts`（带一个不破坏新安装的默认值）

`.env.example` 顶部有一份「最小必填 8 个」的清单，新增变量不要挤进那一段。

---

## 7. 文档语言

规范见 [docs/LANGUAGE.md](./docs/LANGUAGE.md)：读者第一眼会看的文档提供**简体中文与 English 两份**；上游继承的决策档案（`docs/specs/`、`docs/doctrine/`）保留葡语原文，理由写在那份文件里。新增中文文档请同时提供英文版，或明确说明为什么不需要。

---

## 8. 许可

提交即表示你同意以 MIT 许可发布你的贡献。仓库保留上游的版权声明（见 [LICENSE](./LICENSE)），不要移除。
