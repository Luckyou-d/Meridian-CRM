# 讲解片（Programmatic Explainer）

58 秒、1920×1080 的动效讲解片。画面全部由 `explainer.html` 生成，改文案重渲即可，不需要剪辑软件。

视觉语言沿用团队已有的 52 秒样片（深色底 + 高亮强调色 + 左上角眉标 + 大号英文标题配中文副标题 +
浅色 UI 浮层 + 结尾数据方块），配色换成 Meridian 品牌橙（`#c2410c` / `#f97316`），
并直接使用 `docs/screenshots/` 里的真实界面截图，不画假的 UI。

## 文件

| 文件 | 作用 |
| --- | --- |
| `explainer.html` | 单文件讲解片。`window.seek(t)` 定格第 t 秒；所有动效由时间函数计算，不依赖 CSS 动画，渲染结果与机器性能无关 |
| `render.mjs` | Chrome DevTools Protocol 逐帧截图，管道交给 ffmpeg 编码（默认 H.264，`--codec vp8` 退回 WebM） |
| `poster.mjs` | 截封面图（`docs/media/video-poster.jpg`） |
| `script.md` | 分镜脚本：画面、字幕与逐屏源码依据 |
| `out/` | 渲染产物（已在 `.gitignore`） |

界面截图直接引用 `docs/screenshots/`，不复制第二份；成片 `docs/media/explainer.mp4` 入库（约 5 MB）。

## 渲染

```bash
# 预览：半分辨率、可选起止时间，几秒出片
node docs/video/render.mjs --from 3.6 --to 11.2 --scale 0.5 --fps 8 --out docs/video/out/s2.mp4

# 全片（1920x1080 H.264 CRF 20，约 5 MB）
node docs/video/render.mjs

# 只渲某几段（剪辑或替换单屏时用）
node docs/video/render.mjs --from 25.6 --to 33.4 --out docs/video/out/s5.mp4

# 只有 Playwright 自带 ffmpeg 时的退路：VP8/WebM
node docs/video/render.mjs --codec vp8 --scale 0.6667 --bitrate 1.25M
```

依赖：

- 本机 Chrome（或 `CHROME_PATH=/path/to/chrome`）。
- 带 libvpx 的 ffmpeg（或 `FFMPEG=/path/to/ffmpeg`）。找不到时退化为导出 PNG 帧序列。

> 默认输出 H.264，需要完整版 ffmpeg（带 `libx264`）。本机已用 winget 装好 Gyan.FFmpeg；
> Playwright 自带的那个 `ffmpeg` 只有 VP8，用 `--codec vp8` 时会自动走它。

## 校对单帧

浏览器直接打开 `docs/video/explainer.html?t=30` 即定格在第 30 秒。不加 `?t=` 时循环播放，
方便当面过一遍。

## 加旁白与字幕

1. 按 `script.md` 的段落写旁白，每段对齐 `TIMELINE` 的时间点。
2. 音轨与画面用完整版 ffmpeg 合成；双语副标题已烧在画面里。
3. 要重排时间轴，只改 `explainer.html` 顶部的 `TIMELINE`，`render.mjs` 自动跟上总帧数。

## 内容原则

- 每一屏都能在仓库里找到依据，屏幕底部标注对应目录，`script.md` 逐条列出。
- 数字只取自可查来源：`docs/FORK-NOTES.md` 的实测（8,741 通过 / 884 文件 / 19 个已记录缺口）、
  `supabase/` 的迁移数（341）、`lib/channels/capabilities.ts` 的渠道与字段。数字会变，改之前先重测。
- UI 截图来自 `demo/`（静态演示：虚构数据，不产生真实外发），画面里也标了这一点。
- 不把规划讲成能力：`docs/FORK-NOTES.md` 里未完成或已知缺口的部分不进画面。

## 发布

`out/` 不入 Git；成片 `docs/media/explainer.mp4` 入库（约 5 MB，1080p），
README 用「封面 → 文件页」的方式展示，做法照 `ydflow/Trail`。
体积限制、内嵌附件方案和 LFS 的取舍写在 [`docs/media/README.md`](../media/README.md)。

```bash
node docs/video/render.mjs            # 成片 → docs/video/out/explainer.mp4
node docs/video/poster.mjs            # 封面 → docs/media/video-poster.jpg
cp docs/video/out/explainer.mp4 docs/media/explainer.mp4
```
