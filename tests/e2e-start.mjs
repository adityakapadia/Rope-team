// The start of the year, on a fresh database. Run "before" with the app on 1 January, restart it on 2 January, run "first":
//   APP_NOW=2027-01-01T02:00:00Z SETUP_TOKEN=... npx next start -p 3200    then  node tests/e2e-start.mjs before
//   APP_NOW=2027-01-02T02:00:00Z npx next start -p 3200                    then  node tests/e2e-start.mjs first
// Also needs BASE, CHROME and DATABASE_URL (to plant the old entries that the app must no longer show).
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import pg from "pg";

const S = process.env.BASE, phase = process.argv[2], b = await chromium.launch({ executablePath: process.env.CHROME, args: ["--no-sandbox"] });
const phone = async () => {
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" })).newPage();
  p.setDefaultTimeout(8000); p.on("pageerror", (e) => { throw e; });
  return p;
};
const text = async (p) => { await p.locator("main.loading").waitFor({ state: "detached" }); return p.locator("main").innerText(); };
const btn = (p, name) => p.getByRole("button", { name, exact: true });
const p = await phone();
const signIn = async () => { await p.goto(`${S}/login`); await p.fill("[name=username]", "divyang"); await p.fill("[name=password]", "pahad-chadho"); await btn(p, "Sign in").click(); await p.waitForURL(`${S}/`); };

if (phase === "before") {
  await p.goto(`${S}/setup`);
  for (const [k, v] of Object.entries({ token: process.env.SETUP_TOKEN, name: "दिव्यांग", username: "divyang", password: "pahad-chadho", password2: "pahad-chadho" })) await p.fill(`[name=${k}]`, v);
  await btn(p, "Create admin").click(); await p.waitForURL("**/admin");
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL }); await db.connect();
  await db.query("UPDATE members SET joined_on = '2026-12-28'");
  await db.query(`INSERT INTO entries(member_id, day, sleep_min, wake_min, sandhya_min, target_sleep, target_wake, sandhya_required, slept_min)
    SELECT id, d::date, -60, 360, 400, 0, 390, true, 420 FROM members, generate_series('2026-12-28'::date, '2027-01-01', '1 day') d`);
  await db.end();
  // nothing is asked, nothing old is shown, everything stands at zero
  await p.goto(`${S}/`);
  let seen = await text(p);
  assert.match(seen, /Starts 2 January/); assert.match(seen, /The year starts on 2 January/); assert.match(seen, /0\.0[\s\S]*full days climbed/);
  assert.equal(await p.locator(".ask").count(), 0, "no questions before the year");
  assert.doesNotMatch(seen, /Slept|Well done|December|filled in,/);
  assert.equal(await p.getByLabel("Previous day").count(), 0);
  await p.goto(`${S}/?day=2026-12-31`); assert.doesNotMatch(await text(p), /December/);
  await p.goto(`${S}/entry`); assert.match(await text(p), /The year has not started yet/);
  for (const path of ["/report", "/report?p=month&back=1", "/member/1", "/member/1?p=year"]) { await p.goto(S + path); const t = await text(p); assert.match(t, /No entries in this period yet/, path); assert.doesNotMatch(t, /December/, path); }
  await p.goto(`${S}/year`); seen = await text(p); assert.doesNotMatch(seen, /Practice|December 2026/);
  // old entries stay in the admin's download until the admin removes them
  const csv = await (await p.request.get(`${S}/admin/export`)).text(); assert.match(csv, /"2026-12-31"/);
} else {
  await signIn();
  await p.getByText("Saturday, 2 January").waitFor();
  assert.doesNotMatch(await text(p), /Starts 2 January|December/);
  const tap = (name) => p.locator(".ask-grid").getByRole("button", { name }).click();
  await tap("12:00 AM your goal"); await tap("6:30 AM your goal"); await tap("7:00 AM");
  await p.getByText("Knot tied!").waitFor(); await p.getByText("1 full day", { exact: true }).waitFor();
  assert.match(await text(p), /Day 1 of 365[\s\S]*1 of 1 filled in/);
  assert.equal(await p.getByLabel("Previous day").count(), 0, "1 January is out of reach");
  await p.goto(`${S}/entry`); await p.locator("[name=wake]").waitFor(); assert.equal(await p.getByRole("link", { name: /Yesterday/ }).count(), 0, "1 January cannot be written");
  await p.goto(`${S}/admin`); assert.match(await text(p), /Entries from before 2 January 2027 are not shown/);
  await p.locator("[name=sure]").check(); await p.getByRole("button", { name: "Delete 5 old entries for good" }).click();
  await p.locator("[name=sure]").waitFor({ state: "detached" }); // the button changes its words while it works, so its going proves nothing
  const csv = await (await p.request.get(`${S}/admin/export`)).text(); assert.match(csv, /"2027-01-02"/); assert.doesNotMatch(csv, /"2026-|"2027-01-01"/);
}
await b.close();
console.log(`शुरुआत (${phase}) ठीक`);
