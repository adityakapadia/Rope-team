// Opens every page, for every kind of member, on the dates where things can go wrong. Needs a finished build and a
// LOCAL Postgres; it makes and removes its own databases:
//   npm run build && DATABASE_URL=postgres://postgres@localhost:5432/postgres npm run crawl
// With CHROME set it also looks for anything wider than the screen, at three widths.
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { promisify } from "node:util";
import pg from "pg";

const root = new URL(process.env.DATABASE_URL);
assert.ok(["localhost", "127.0.0.1"].includes(root.hostname), "सिर्फ़ local database पर चलता है");
// UTC moment, last day with entries
const DATES = [
  ["2026-12-30T02:30:00Z", "2026-12-30"], // before the year
  ["2027-01-01T03:00:00Z", "2027-01-01"], // the last day before it: nothing is asked
  ["2027-01-01T19:30:00Z", "2027-01-01"], // the year has begun in India, not in the USA
  ["2027-01-02T03:00:00Z", "2027-01-02"], // the first morning
  ["2027-01-31T20:00:00Z", "2027-01-31"], // month over in India, not in the USA
  ["2027-02-01T03:00:00Z", "2027-02-01"],
  ["2027-03-14T14:00:00Z", "2027-03-14"], // USA clocks go forward
  ["2027-06-30T21:30:00Z", "2027-06-30"], // 3:00 AM in India
  ["2027-11-07T14:00:00Z", "2027-11-07"], // USA clocks go back
  ["2027-12-31T03:00:00Z", "2027-12-31"],
  ["2028-01-01T03:00:00Z", "2028-01-01"], // the last day, alone in its month
  ["2028-01-02T03:00:00Z", "2028-01-01"], // the day after
  ["2028-02-10T03:00:00Z", "2028-01-01"], // long after
];
const PEOPLE = [1, 2, 5, 6, 9]; // admin who has not filled today, member, optional Sandhya, New York, member
const PAGES = ["/", "/entry", "/entry?day=bad", "/exam", "/year", "/profile", "/admin", "/admin/entry", "/admin/entry?member=2", "/admin/entry?member=6&day=2027-01-05", "/admin/entry?member=999&day=bad", "/admin/export", "/login", "/setup", "/invite/none", "/member/999", "/member/abc", "/member/99999999999",
  ...["/report", "/member/2", "/member/6"].flatMap((p) => ["", "?p=week", "?p=month", "?p=year", "?p=week&back=1", "?p=month&back=1", "?p=month&back=11", "?p=month&back=99", "?p=year&back=1", "?p=junk&back=-1"].map((q) => p + q))];
const BAD = /NaN|undefined|Infinity|\[object|Something went wrong|कुछ गड़बड़|Invalid Date|\$\{/;
const run = promisify(execFile), found = [];
let seen = 0, looked = 0;
const plain = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ");

async function visit([at, last], i) {
  const name = `rope_crawl_${process.pid}_${i}`, port = 3300 + i, S = `http://localhost:${port}`;
  const main = new pg.Client({ connectionString: root.href }); await main.connect();
  await main.query(`CREATE DATABASE ${name}`);
  const url = new URL(root); url.pathname = `/${name}`;
  const env = { ...process.env, DATABASE_URL: url.href, DATABASE_URL_UNPOOLED: "", APP_NOW: at, SETUP_TOKEN: "" };
  let server, db;
  try {
    await run("node", ["scripts/migrate.mjs"], { env }); await run("node", ["scripts/seed-demo.mjs", last], { env });
    db = new pg.Client({ connectionString: url.href }); await db.connect();
    for (const id of PEOPLE) await db.query("INSERT INTO sessions VALUES ($1, $2, now() + interval '1 day')", [createHash("sha256").update(`token-${id}`).digest("hex"), id]);
    server = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", port], { env, stdio: ["ignore", "pipe", "pipe"] });
    const ready = new Promise((ok, no) => { server.stdout.on("data", (d) => /Ready/.test(d) && ok()); server.once("exit", () => no(new Error(`port ${port} is in use`))); });
    server.stderr.on("data", (d) => found.push(`${at} server: ${String(d).slice(0, 300)}`));
    await ready;
    // `filled` false: only the questions open. true: everybody has filled today, so every page opens.
    for (const filled of [false, true]) {
      if (filled) await db.query("INSERT INTO entries(member_id, day, sleep_min, wake_min, sandhya_min, target_sleep, target_wake, sandhya_required, slept_min) SELECT m.id, d::date, -45, 1, NULL, -30, 390, m.sandhya_required, 46 FROM members m, generate_series($1::date - 1, $1::date + 1, '1 day') d ON CONFLICT DO NOTHING", [last]);
      for (const id of PEOPLE) for (const lang of ["en", "hi"]) await Promise.all(PAGES.map(async (p) => {
        const r = await fetch(S + p, { headers: { cookie: `rope_session=token-${id}; rope_lang=${lang}` }, redirect: "manual" }), body = await r.text(); seen++;
        const where = `${at} member ${id} ${lang} ${filled ? "filled" : "open"} ${p}`;
        const okay = r.status === 200 || r.status === 307 || (r.status === 404 && /member\/(9|a)/.test(p)) || (r.status === 403 && p === "/admin/export" && id !== 1);
        const text = p === "/admin/export" ? body : plain(body), odd = BAD.exec(text);
        if (!okay) found.push(`${where}: ${r.status}`);
        if (odd) found.push(`${where}: "${text.slice(Math.max(0, odd.index - 40), odd.index + 40)}"`);
        if (filled && r.status === 307 && /^\/(report|year|member\/[26])/.test(p)) found.push(`${where}: sent to ${r.headers.get("location")}`);
      }));
    }
    if (chrome) for (const [width, lang, id] of [[320, "hi", 2], [390, "en", 6], [1280, "en", 1]]) {
      const c = await chrome.newContext({ viewport: { width, height: 800 }, reducedMotion: "reduce" });
      await c.addCookies([["rope_session", `token-${id}`], ["rope_lang", lang]].map(([k, value]) => ({ name: k, value, url: S })));
      const page = await c.newPage(); page.on("pageerror", (e) => found.push(`${at} ${page.url()} ${width}: ${e.message}`));
      for (const p of ["/", "/entry", "/report?p=week", "/report?p=month", "/report?p=year", "/member/6?p=month", "/member/2?p=year", "/year", "/profile", "/exam", "/admin"]) {
        await page.goto(S + p); await page.locator("main.loading").waitFor({ state: "detached" }); looked++;
        const measure = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        const wide = await measure().catch(async () => { await page.waitForLoadState("networkidle"); return measure(); }); // /admin sends members home a moment later
        if (wide > 0) found.push(`${at} ${p} is ${wide}px too wide at ${width}`);
      }
      await c.close();
    }
  } finally {
    if (server && server.exitCode === null) { const gone = new Promise((ok) => server.once("exit", ok)); server.kill(); await gone; }
    await db?.end();
    await main.query(`DROP DATABASE ${name} WITH (FORCE)`); await main.end();
    console.log(`${at} done, ${found.length} problems so far`);
  }
}

const chrome = process.env.CHROME && await (await import("playwright-core")).chromium.launch({ executablePath: process.env.CHROME, args: ["--no-sandbox", "--disable-3d-apis"] });
const jobs = DATES.map((d, i) => [d, i]).filter(([d]) => !process.argv[2] || d[0].startsWith(process.argv[2]));
await Promise.all([1, 2, 3].map(async () => { for (let job; (job = jobs.shift());) await visit(...job).catch((e) => found.push(`${job[0][0]}: ${e.message}`)); }));
await chrome?.close?.();
console.log(`${seen} pages read, ${looked} looked at on a screen, ${found.length} problems`);
for (const f of [...new Set(found)].slice(0, 40)) console.log(" ", f);
process.exitCode = found.length ? 1 : 0;
