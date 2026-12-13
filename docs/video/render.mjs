/**
 * 把 video/explainer.html 渲染成视频。
 *
 * 原理：页面本身是确定性的——window.seek(t) 会把画面定格在第 t 秒的完整状态，
 * 不依赖 CSS 动画或 requestAnimationFrame。所以这里用 CDP 逐帧截图，再交给
 * ffmpeg 编码，得到与帧率、机器负载无关的稳定画面。
 *
 * 用法：
 *   node docs/video/render.mjs                      # 1920x1080 @30fps 全片
 *   node docs/video/render.mjs --preview            # 只渲染前 10 秒，快速校验
 *   node docs/video/render.mjs --scale 0.5          # 960x540，快一倍
 *   node docs/video/render.mjs --fps 25 --out out/x.webm
 *   node docs/video/render.mjs --scale 0.6667 --bitrate 1.1M   # 720p，体积压到 10MB 内便于上传
 *   node docs/video/render.mjs --quality 98 --crf 20            # 1080p H.264（默认，清晰度优先）
 *   node docs/video/render.mjs --codec vp8 --bitrate 1.25M      # 只有 vp8 时的退路
 *
 * 依赖：本机 Chrome（或设 CHROME_PATH），以及带 libvpx 的 ffmpeg（或设 FFMPEG）。
 * 找不到 ffmpeg 时会退化为只导出 PNG 帧序列。
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const has = (name) => args.includes(`--${name}`);

const FPS = Number(flag("fps", 30));
const SCALE = Number(flag("scale", 1));
const BITRATE = flag("bitrate", "6M");
const QUALITY = Number(flag("quality", 92));
let CODEC = flag("codec", "h264"); // h264（清晰度优先）| vp8（无需完整 ffmpeg）
const CRF = flag("crf", "20");
const WIDTH = Math.round(1920 * SCALE);
const HEIGHT = Math.round(1080 * SCALE);
const PREVIEW = has("preview");
const PORT = 9411;

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean);
const CHROME = CHROME_CANDIDATES.find((p) => existsSync(p));
if (!CHROME) throw new Error("找不到 Chrome，请设置 CHROME_PATH");

// 优先用系统 ffmpeg（要 libx264），最后才退到 Playwright 自带的那个（只有 vp8）
function fromPath(name) {
  const exts = process.platform === "win32" ? [".exe", ""] : [""];
  for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
    for (const ext of exts) {
      const p = path.join(dir, name + ext);
      if (dir && existsSync(p)) return p;
    }
  }
  return undefined;
}

function fromWinget() {
  if (process.platform !== "win32") return undefined;
  const root = path.join(homedir(), "AppData", "Local", "Microsoft", "WinGet", "Packages");
  if (!existsSync(root)) return undefined;
  for (const pkg of readdirSync(root)) {
    if (!/ffmpeg/i.test(pkg)) continue;
    const base = path.join(root, pkg);
    for (const dir of readdirSync(base)) {
      const candidate = path.join(base, dir, "bin", "ffmpeg.exe");
      if (existsSync(candidate)) return candidate;
    }
  }
  return undefined;
}

const FFMPEG = [
  process.env.FFMPEG,
  fromPath("ffmpeg"),
  fromWinget(),
  `${homedir()}/AppData/Local/ms-playwright/ffmpeg-1011/ffmpeg-win64.exe`,
  `${homedir()}/Library/Caches/ms-playwright/ffmpeg-1011/ffmpeg-mac`,
  "/usr/bin/ffmpeg",
].filter(Boolean).find((p) => existsSync(p));

const OUT = flag(
  "out",
  path.join(here, "out", PREVIEW ? `preview.${CODEC === "vp8" ? "webm" : "mp4"}` : `explainer.${CODEC === "vp8" ? "webm" : "mp4"}`),
);
mkdirSync(path.dirname(OUT), { recursive: true });

const chrome = spawn(CHROME, [
  "--headless=new",
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${path.join(here, "out", "chrome-profile")}`,
  "--no-first-run",
  "--no-default-browser-check",
  "--disable-gpu",
  "--hide-scrollbars",
  "--disk-cache-size=1",
  "--disable-application-cache",
  "--allow-file-access-from-files",
  "about:blank",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function wsUrl() {
  for (let i = 0; i < 80; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === "page");
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error("Chrome 调试端口未就绪");
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    ws.addEventListener("message", (e) => {
      const msg = JSON.parse(e.data);
      const p = msg.id && this.pending.get(msg.id);
      if (!p) return;
      this.pending.delete(msg.id);
      msg.error ? p.reject(new Error(JSON.stringify(msg.error))) : p.resolve(msg.result);
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
}

const ws = new WebSocket(await wsUrl());
await new Promise((r) => ws.addEventListener("open", r));
const cdp = new CDP(ws);
await cdp.send("Page.enable");
await cdp.send("Runtime.enable");
await cdp.send("Emulation.setDeviceMetricsOverride", {
  width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false,
});

const fileUrl =
  "file:///" + path.join(here, "explainer.html").replace(/\\/g, "/") +
  `?render=1&v=${Date.now()}`;
await cdp.send("Page.navigate", { url: fileUrl });
await sleep(1500);

const evaluate = async (expression) => {
  const r = await cdp.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
  return r.result.value;
};

const meta = await evaluate("window.__meta");
const from = Number(flag("from", 0));
const to = Math.min(Number(flag("to", meta.duration)), meta.duration);
const span = to - from;
const frames = Math.round(span * FPS);
console.log(`渲染 ${WIDTH}x${HEIGHT} @${FPS}fps · ${frames} 帧 · ${from}s → ${to}s`);

let sink;
let ffmpeg;
if (FFMPEG) {
  if (CODEC !== "vp8" && /ms-playwright/i.test(FFMPEG)) {
    console.warn("这个 ffmpeg（Playwright 自带）没有 libx264，自动改用 vp8。装完整版 ffmpeg 可出 H.264。");
    CODEC = "vp8";
  }
  const codecArgs =
    CODEC === "vp8"
      ? ["-c:v", "libvpx", "-b:v", BITRATE]
      : ["-c:v", "libx264", "-crf", CRF, "-preset", "medium", "-profile:v", "high", "-movflags", "+faststart"];
  ffmpeg = spawn(FFMPEG, [
    "-y", "-hide_banner", "-loglevel", "error",
    "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS), "-i", "pipe:0",
    ...codecArgs, "-pix_fmt", "yuv420p", "-r", String(FPS), OUT,
  ], { stdio: ["pipe", "inherit", "inherit"] });
  sink = ffmpeg.stdin;
  sink.on("error", () => {});
  ffmpeg.on("close", (code) => {
    if (code !== 0) {
      console.error(`\nffmpeg 提前退出（code ${code}）`);
      chrome.kill();
      process.exit(1);
    }
  });
} else {
  const dir = path.join(here, "out", "frames");
  mkdirSync(dir, { recursive: true });
  console.log("未找到 ffmpeg，改为导出 PNG 帧到", dir);
  sink = { write: () => true, end: () => {} };
  process.on("exit", () => console.log("帧序列已导出，可自行编码"));
  globalThis.__framesDir = dir;
}

const started = Date.now();
for (let i = 0; i < frames; i++) {
  const t = from + i / FPS;
  await evaluate(`window.seek(${t.toFixed(4)})`);
  const shot = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: QUALITY });
  const buf = Buffer.from(shot.data, "base64");
  if (globalThis.__framesDir) {
    writeFileSync(path.join(globalThis.__framesDir, `f_${String(i).padStart(5, "0")}.jpg`), buf);
  } else if (!sink.write(buf)) {
    await new Promise((r) => sink.once("drain", r));
  }
  if (i % 60 === 0) {
    const pct = ((i / frames) * 100).toFixed(0);
    process.stdout.write(`\r${pct}%  t=${t.toFixed(1)}s  ${((Date.now() - started) / 1000).toFixed(0)}s`);
  }
}

process.stdout.write("\r100%\n");
if (ffmpeg) {
  sink.end();
  if (ffmpeg.exitCode === null) {
    await new Promise((resolve) => ffmpeg.on("close", resolve));
  }
}
console.log("完成：", OUT);

ws.close();
chrome.kill();
process.exit(0);
