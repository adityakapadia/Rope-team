// Photographs the 3D mountain for public/scene/*.webp, the still pictures shown while it loads and on phones that
// cannot draw it. Run by hand after changing the mountain or its colours:
//   CHROME=/usr/bin/google-chrome node scripts/scene-pictures.mjs
import { readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import { chromium } from "playwright-core";
import ts from "typescript";

const root = new URL("..", import.meta.url);
const code = ts.transpileModule(readFileSync(new URL("src/components/mountain.ts", root), "utf8"), { compilerOptions: { target: "ES2022", module: "ESNext" } }).outputText;
const server = http.createServer((req, res) => {
  if (req.url === "/scene/height.png") return res.end(readFileSync(new URL("public/scene/height.png", root)));
  if (req.url === "/mountain.js") return res.setHeader("content-type", "text/javascript").end(code);
  res.setHeader("content-type", "text/html").end("<!doctype html><body>");
}).listen(0);
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({ deviceScaleFactor: 2 });
  await page.goto(`http://localhost:${server.address().port}/`);
  for (const [name, minutes] of [["night", 60], ["dawn", 385], ["day", 720], ["dusk", 1095]]) {
    const data = await page.evaluate(async (at) => {
      const { startMountain } = await import("/mountain.js"), canvas = document.createElement("canvas");
      canvas.style.cssText = "display:block;width:390px;height:470px"; document.body.replaceChildren(canvas);
      // Before the start of the trail: a still picture cannot know how far the group has climbed.
      let picture = "";
      const { stop } = await startMountain(canvas, { progress: -0.15, minutes: at, lights: [] }, true, () => { picture = canvas.toDataURL("image/webp", 0.72); });
      stop(); return picture;
    }, minutes);
    const file = Buffer.from(data.split(",")[1], "base64");
    writeFileSync(new URL(`public/scene/${name}.webp`, root), file);
    console.log(`${name}.webp ${(file.length / 1024).toFixed(0)} KB`);
  }
} finally { await browser.close(); server.close(); }
