# 文档索引

[English](../README.en.md) · [返回 README](../README.md) · [语言规范](./LANGUAGE.md)

这个索引只列**本仓库里实际存在**的文档。每条都标了语言：**中文** / **English** / **葡语**（继承自上游，见 [LANGUAGE.md](./LANGUAGE.md) 的理由）。

> ⚠️ 上游文档里常见的 `docs/stories/`、`docs/prd/`、`docs/handoffs/`、`AGENTS.md`、`CLAUDE.md`、`loop/`、`plan/` 在本仓库**不存在**。看到别处引用它们，那是上游残留。

---

## 先看这四份

| 文档 | 语言 | 内容 |
|---|---|---|
| [产品介绍视频](./video.html) | — | 58 秒讲解片（1080p），渠道契约 → 受控执行 → 评测门禁 |
| [QUICKSTART.md](./QUICKSTART.md) · [EN](./QUICKSTART.en.md) | 中文 / English | 15 分钟跑起来，8 个必填变量 |
| [FORK-NOTES.md](./FORK-NOTES.md) | 中文 | 本 fork 保留了什么、删了什么、已知测试缺口与分类 |
| [LANGUAGE.md](./LANGUAGE.md) | 中文 | 哪份文档是什么语言、为什么、翻译优先级 |
| [../README.md](../README.md) · [EN](../README.en.md) | 中文 / English | 项目定位、架构、接入新渠道的四处契约 |

---

## 架构与设计

| 文档 | 语言 | 内容 |
|---|---|---|
| [architecture/](./architecture) | 葡语为主 | 分层、请求流程、Agent 回合图；含 `.architecture.json` 结构文件 |
| [architecture/agent-crm-workbench.md](./architecture/agent-crm-workbench.md) | 葡语 | 工作台的分层与 Run 生命周期 |
| [architecture/agent-turn-pi.md](./architecture/agent-turn-pi.md) | 葡语 | 一个 Agent 回合里发生什么 |
| [doctrine/](./doctrine) | 葡语 | **改代码前必读**：渠道限制、打包、迁移、扩展、Agent 操作边界 |
| [doctrine/restricao-de-canal.md](./doctrine/restricao-de-canal.md) | 葡语 | 为什么功能不能问「哪个渠道」，只能问「这个渠道允许什么」 |
| [doctrine/packaging.md](./doctrine/packaging.md) | 葡语 | 镜像、四服务、`stable` 与版本 tag 的规则 |
| [integrations/agent-services.md](./integrations/agent-services.md) | English | Mem0 / WeKnora / Langfuse 的接入契约与组织绑定 |

## 数据与不变量

| 文档 | 语言 | 内容 |
|---|---|---|
| [specs/](./specs) | 葡语 | 上游的技术规格（schema、payload）。**历史档案，不是当前承诺** |
| [business-rules/00-business-rules-catalog.md](./business-rules/00-business-rules-catalog.md) | 葡语 | 不在代码里的业务规则 |
| [../supabase/migrations/MANIFEST.md](../supabase/migrations/MANIFEST.md) | 葡语 | 每个 migration 的动机与影响面；新增 migration 必须加一行 |
| [../supabase/baseline.sql](../supabase/baseline.sql) | SQL | 可重复安装的 schema 真相（install + update 两遍幂等） |

## 部署与运维

| 文档 | 语言 | 内容 |
|---|---|---|
| [SETUP.md](./SETUP.md) | 葡语 | 逐变量配置参考（QUICKSTART 已覆盖最小路径） |
| [threat-model.md](./threat-model.md) | 葡语 | 自托管攻击面与已知缺口 |
| [white-label.md](./white-label.md) | 葡语 | 品牌、多租户定制、运行时换肤 |
| [runbooks/](./runbooks) | 葡语 | 部署、凭据轮换、Supabase 成本与配额等操作手册 |
| [../hostgator-setup-kit/](../hostgator-setup-kit) | 葡语 | 一键装 / 更新 / 备份 / 诊断脚本 |

## 界面与验证

| 文档 | 语言 | 内容 |
|---|---|---|
| [design-system/](./design-system) | 葡语 | 设计 token、排版、密度、图标 |
| [testing/](./testing) | 葡语 | 测试策略与历史验证记录（带日期的快照，会过期） |
| [screenshots/](./screenshots) | 图片 | README 与演示用的截图 |

---

## 怎么判断一份文档还能不能信

这个仓库对所有「状态声明」都留了可复算的口径，因为文档会过期而命令不会：

| 你想知道 | 别读文档，跑这个 |
|---|---|
| 测试还绿吗 | `pnpm ci` 的结果，或本地 `pnpm typecheck && pnpm lint && pnpm test:unit` |
| 数据库 schema 还成立吗 | `pnpm test:db`（baseline 两遍 + 不变量） |
| 某个文件还在吗 | `git ls-files | grep <nome>` |
| 这份文档多久没动了 | `git log -1 --format=%cs -- <arquivo>` |

`docs/testing/` 下的记录、以及任何写着日期的「当前状态」，都是**快照**：它们在当时为真，现在需要复测。这是有意的——一份被反复追着更新的文档会在下次变更后继续骗人，且不会被发现。
