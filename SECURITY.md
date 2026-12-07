# 安全策略

## 报告漏洞

**不要在公开 issue 里报告安全问题。**

请通过 GitHub 的私密渠道报告：

- 打开 <https://github.com/Luckyou-d/Meridian-CRM/security/advisories/new>（**Report a vulnerability**）
- 或者，如果私密报告不可用，给维护者发私信并把标题前缀写成 `SECURITY:`，正文里**只**描述问题类别与影响面，不要贴利用代码

### 请包含

| 项 | 说明 |
|---|---|
| 影响版本 | 提交 SHA 或 tag（如 `v0.1.1`） |
| 部署形态 | 自托管单实例 / 多租户 / 是否启用 WhatsApp、飞书、外置记忆等接入 |
| 复现前提 | 需要什么身份（匿名 / viewer / agent / admin / 平台管理员） |
| 影响 | 越权读取？跨租户写入？凭据泄漏？外部请求伪造？ |
| 可选：建议修复 | 有想法就写，没有也不影响受理 |

### 我们承诺

- 3 个工作日内给出首次回应
- 修复发布前不公开细节；发布后如果安全公告，会写明受影响的版本区间
- 不会因为报告质量问题追责，只要不是明显的批量扫描或无内容提交

---

## 已在文档中承认的攻击面

这个项目对自托管的威胁模型是**写下来的**，不是隐含的：

| 文档 | 内容 |
|---|---|
| [docs/threat-model.md](./docs/threat-model.md) | 自托管的攻击面清单与已知缺口（葡语原文） |
| [docs/doctrine/](./docs/doctrine) | 渠道限制、打包、迁移等纪律，含若干安全相关的「为什么不能这么做」 |
| [docs/FORK-NOTES.md](./docs/FORK-NOTES.md) | 本 fork 的范围与继承状态 |

读它们比读这份文件更有用——尤其是 `threat-model.md`，里面列了哪些面**已经**加了限制、哪些**还没有**。

---

## 给自托管者的提醒

- 不要把 `SUPABASE_SERVICE_ROLE_KEY`、`INTERNAL_SECRET`、`INTERNAL_CRON_SECRET` 放进任何 `NEXT_PUBLIC_*` 变量——它们会进入浏览器包。
- `AI_CRED_AES_KEY` 一旦用于加密凭据就不可更换；轮换需要同时重加密已存凭据。
- Webhook 密钥缺失时按 fail-closed 拒绝，**不要**为了「先跑通」临时加「跳过验签」的分支。
- 升级前先备份（`hostgator-setup-kit/backup.sh`），并注意 migration 必须先于镜像应用。

---

## 不在范围内

- 依赖包的已知漏洞——请直接向上游报告，或提 PR 升级（`Dependabot` 已开启）
- 需要物理接触、或需要先拿到管理员凭据才能触发的问题
- 演示站（`demo/`）的界面问题：它是静态站，只写 localStorage，不接触任何真实数据
