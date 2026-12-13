/**
 * 从讲解片里截一张封面图（JPEG），用于 README 的链接封面。
 *
 *   node docs/video/poster.mjs                          # 默认第 44 秒，写入 docs/media/video-poster.jpg
 *   node docs/video/poster.mjs --t 30 --out some.jpg
 *
 * 与 render.mjs 一样走 CDP：页面定格在某一秒后截图，因此封面和成片必然一致。
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};

const T = Number(flag("t", 44));
const Q = Number(flag("quality", 92));
const OUT = flag("out", path.join(here, "..", "media", "video-poster.jpg"));
const PORT = 9421;

const CHROME = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean).find((p) => existsSync(p));
if (!CHROME) throw new Error("找不到 Chrome，请设置 CHROME_PATH");

mkdirSync(path.dirname(OUT), { recursive: true });
const chrome = spawn(CHROME, [
  "--headless=new",
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${path.join(here, "out", "chrome-profile-poster")}`,
  "--no-first-run", "--disable-gpu", "--hide-scrollbars",
  "--allow-file-access-from-files", "about:blank",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let wsUrl;
for (let i = 0; i < 80 && !wsUrl; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    wsUrl = list.find((t) => t.type === "page")?.webSocketDebuggerUrl;
  } catch {}
  if (!wsUrl) await sleep(250);
}

const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0;
const pending = new Map();
ws.addEventListener("message", (e) => {
  const msg = JSON.parse(e.data);
  const p = pending.get(msg.id);
  if (p) { pending.delete(msg.id); p(msg.result); }
});
const send = (method, params = {}) =>
  new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });

await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", {
  url: "file:///" + path.join(here, "explainer.html").replace(/\\/g, "/") + `?render=1&v=${Date.now()}`,
});
await sleep(1600);
await send("Runtime.evaluate", { expression: `window.seek(${T})`, returnByValue: true });
await sleep(300);

const shot = await send("Page.captureScreenshot", { format: "jpeg", quality: Q });
writeFileSync(OUT, Buffer.from(shot.data, "base64"));
console.log(`封面已写入 ${OUT}（第 ${T} 秒）`);

ws.close();
chrome.kill();
process.exit(0);
