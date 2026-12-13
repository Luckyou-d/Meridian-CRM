# 视频与封面

`docs/media/` 只有两个文件，都进 Git：

| 文件 | 内容 | 体积 |
| --- | --- | --- |
| `explainer.mp4` | 58 秒讲解片，1920×1080，H.264（CRF 20），无音轨 | ≈ 5 MB |
| `video-poster.jpg` | 封面（第 44 秒那屏的实拍） | ≈ 320 KB |

README 的「介绍视频」是**封面图 → mp4 文件页**的结构：点开就是 GitHub 自带的播放器，能播 1080p，
再点一次「下载」拿到原片。这套做法照 [`ydflow/Trail`](https://github.com/ydflow/Trail) 的 README：
1080p mp4 入库（4.2 MB）、封面图入库、README 只放封面与「观看 / 下载」两个入口，
不依赖 GitHub 附件播放器——那个有 10 MB 上限，1080p 会被压到掉清晰度。

## 重新生成

```bash
# 1080p H.264（默认；需要完整 ffmpeg，带 libx264）
node docs/video/render.mjs
node docs/video/render.mjs --crf 18 --quality 98        # 更高画质，体积换清晰度

# 只有 Playwright 自带的残缺 ffmpeg 时（仅 VP8/WebM）
node docs/video/render.mjs --codec vp8 --scale 0.6667 --bitrate 1.25M

# 封面
node docs/video/poster.mjs                              # 第 44 秒，JPEG q92
node docs/video/poster.mjs --t 30 --quality 95 --out /tmp/p.jpg

# 换完记得同步到 docs/media
cp docs/video/out/explainer.mp4 docs/media/explainer.mp4
```

当前机器已通过 winget 装了完整 ffmpeg：
`C:\Users\<你>\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_*\ffmpeg-9.1-full_build\bin\ffmpeg.exe`。
`render.mjs` 会自动在 PATH 或 Playwright 缓存里找 ffmpeg；找不到时用 `FFMPEG=<路径> node docs/video/render.mjs`。

## 想内嵌播放（不用点开文件页）

GitHub 会过滤 `<video>` 标签，唯一的内嵌方式是**附件**：

1. 把 `docs/media/explainer.mp4`（5 MB，1080p）拖进 GitHub 的 README 编辑框；
2. 得到 `https://github.com/user-attachments/assets/...` 地址后，**单独放一行**（不要写成
   `[explainer.mp4](地址)`，否则渲染成带文件名的蓝链接）；
3. 附件上限 10 MB，这个片子在限内，但播放器仍是浏览器原生控件，封面和字幕样式不可控。

所以正式版用「封面 → 文件页」，需要一键播的时候再换成附件。

## 体积与替代方案

- 单个文件 100 MB 上限、50 MB 警告；本片 5 MB，不触线。
- 不建议 Git LFS：读的人要装客户端，而视频只有首次浏览有用。
- 要发微信或上传平台时转码（H.264 + AAC 音轨）：`ffmpeg -i docs/media/explainer.mp4 -c:v copy -c:a aac -b:a 128k out.mp4`（当前无音轨，加旁白后再做）。

## 维护提醒

- 画面里的数字（8,741 / 341 / 19）来自 `docs/FORK-NOTES.md` 的实测，改这些数字时同步重渲。
- 片尾指向 `meridian.harveydu.top`，域名或部署位置变化时改 `explainer.html` 最后一屏。
- `docs/screenshots/` 是唯一截图来源，`docs/video/explainer.html` 直接引用它，不要复制第二份。
