# 文档语言规范

本仓库是 [Pi Native CRM](https://github.com/helsome/AiNativeCrm) 的二次开发。上游文档以**葡语**写成，而本 fork 的读者是中文与英文读者。这份文件定义规范，并如实列出**哪些还没达标**。

---

## 1. 规范

| 文档类别 | 语言 | 理由 |
|---|---|---|
| `README`、`QUICKSTART`、`CONTRIBUTING`、`SECURITY`、本文件 | **简体中文 + English 两份** | 读者第一眼看到的东西 |
| `docs/FORK-NOTES.md`（范围与缺口声明） | 简体中文（英文可后补） | 它回答的是「这个 fork 承诺了什么」，读者主要是中文 |
| `docs/architecture/`、`docs/doctrine/`、`docs/specs/`、`docs/testing/`、`docs/design-system/`、`docs/runbooks/`、`docs/business-rules/` | **保留葡语原文** | 见下 |
| 代码注释、迁移注释、测试名 | **保留葡语** | 见下 |
| `CHANGELOG.md` | **保留葡语** | 见下 |

### 为什么继承文档留葡语

这三个理由都不是「懒得翻」：

1. **它们大量引用代码标识符与提交原话。** `docs/doctrine/restricao-de-canal.md` 里每一段都钉着具体的函数名和 PR 号，译文会切断这些指针与原文的对应关系，反而更难核对。
2. **翻译会过期，原文不会。** 这些文档描述的是上游的取舍；一旦上游继续演进，译文会以「看起来权威」的方式过时——比缺文档更危险。
3. **读者不需要它们就能跑起来。** `QUICKSTART.md` 覆盖了跑起来必需的 8 个变量；`doctrine/` 是**改代码之前**才需要的，那时候读者已经在读葡语注释了。

### 为什么 `CHANGELOG.md` 留葡语

它不是文案，是**被测试断言的输入**：`lib/system/changelog.test.ts` 会读真实 `CHANGELOG.md`，断言「存在 `1.0.0` 段」「注意力块是列表」「清理后不含 `*` `` ` `` `#`」等具体内容，并断言 `Node 22 é obrigatório…`、`WebSocket global`、`Plataforma`、`fn_user_org_ids()` 这些字符串。

翻成中文会让那 29 个用例全红，而它们守护的是应用内的更新面板——**为了文案一致性去红掉功能测试，是不划算的交易**。要改就同时改测试，那是另一件事。

---

## 2. 现状清单

自动检测（CJK 字符 / 葡语虚词占比）后的结果：

| 文件 | 行数 | 语言 | 状态 |
|---|---|---|---|
| `README.md` | ~240 | 简体中文 | ✅ 规范 |
| `README.en.md` | ~230 | English | ✅ 规范 |
| `docs/QUICKSTART.md` | 213 | 简体中文 | ✅ 规范 |
| `docs/QUICKSTART.en.md` | ~200 | English | ✅ 规范 |
| `CONTRIBUTING.md` | — | 简体中文 | ✅ 规范（已重写，并移除指向已删目录的引用） |
| `SECURITY.md` | — | 简体中文 | ✅ 规范 |
| `docs/LANGUAGE.md` | — | 简体中文 | ✅ 本文件 |
| `docs/FORK-NOTES.md` | 107 | 简体中文 | ✅ 规范 |
| `CHANGELOG.md` | 55 | 葡语 | ⏸ 见 §1 末段（被测试断言） |
| `docs/SETUP.md` | 589 | 葡语 | ⏳ **未翻译**——逐变量参考，QUICKSTART 已覆盖最小路径 |
| `docs/threat-model.md` | 272 | 葡语 | ⏳ 未翻译 |
| `docs/white-label.md` | 201 | 葡语 | ⏳ 未翻译 |
| `docs/index.md` | 198 | 简体中文 | ⚠️ 内容仍是上游索引，指向部分已删目录 |
| `hostgator-setup-kit/README.md` | 174 | 葡语 | ⏳ 未翻译（脚本注释同为葡语） |
| `CODE_OF_CONDUCT.md` | 42 | 葡语 | ⏸ 标准的 Contributor Covenant，保留原文可接受 |
| `docs/architecture/`（13 篇） | — | 葡语 10 / 中文 3 | ⏳ 部分 |
| `docs/doctrine/`（8 篇） | — | 葡语 6 / 中文 2 | ⏳ 部分 |
| `docs/specs/`、`docs/testing/`、`docs/design-system/`、`docs/runbooks/`、`docs/business-rules/`（63 篇） | — | 葡语 39 / 中文 6 / 英文 3 | ⏳ 继承原文 |

### 想帮忙？

按价值排序，翻译的优先级是：

1. `docs/SETUP.md` —— 唯一一份「跑起来之后马上要查」的文档
2. `docs/threat-model.md` —— 自托管前该读的
3. `docs/index.md` —— 它现在是中文但内容是上游的，需要重写而不是翻译

**不要**翻 `docs/specs/` 与 `docs/doctrine/`：它们是上游的决策档案，翻一份就欠一份维护，而且会让读者以为仓库承诺了那些历史。

---

## 3. 怎么重新统计

数字会过期，命令不会：

```bash
# 每个 md 的中日韩字符数、葡语虚词数、行数
node -e '
const fs=require("fs");
for (const f of process.argv.slice(1)) {
  if(!fs.existsSync(f)) continue;
  const s=fs.readFileSync(f,"utf8");
  const cjk=(s.match(/[\u4e00-\u9fff]/g)||[]).length;
  const pt=(s.match(/\b(não|é|para|você|configuração|ções|também|além|quando|porque)\b/g)||[]).length;
  console.log((cjk>20?"zh":pt>5?"pt":"en").padEnd(3), String(s.split("\n").length).padStart(5), f);
}' README.md README.en.md docs/*.md
```
