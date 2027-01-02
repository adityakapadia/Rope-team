// The admin filling and correcting members' days, and exam dates seen by everyone.
// Needs the app running with a fresh database:
//   APP_NOW=2027-01-10T02:00:00Z ... node tests/e2e-admin.mjs     (7:30 AM on the 10th in India, the 9th in New York)
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import pg from "pg";

const S = process.env.BASE, b = await chromium.launch({ executablePath: process.env.CHROME, args: ["--no-sandbox"] });
const db = new pg.Client({ connectionString: process.env.DATABASE_URL }); await db.connect();
const one = async (sql, args) => (await db.query(sql, args)).rows[0];
const phone = async () => {
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" })).newPage();
  page.on("pageerror", (e) => { throw e; });
  page.setDefaultTimeout(10_000);
  return page;
};
const text = async (p) => { await p.locator("main.loading").waitFor({ state: "detached" }); return p.locator("main").innerText(); };
const btn = (p, name) => p.getByRole("button", { name, exact: true });
const shot = async (p, name) => { if (!process.env.SHOTS) return; mkdirSync(process.env.SHOTS, { recursive: true }); await p.screenshot({ path: join(process.env.SHOTS, name), fullPage: true }); };
const pick = (p, label, time) => p.getByLabel(label, { exact: true }).fill(time);
const SLEPT = "When did you fall asleep?", WOKE = "When did you wake up?", SANDHYA = "When was Sandhya?";

const admin = await phone();
await admin.goto(`${S}/setup`);
for (const [k, v] of Object.entries({ token: process.env.SETUP_TOKEN, name: "Admin", username: "admin", password: "pahad-chadho", password2: "pahad-chadho" })) await admin.fill(`[name=${k}]`, v);
await btn(admin, "Create admin").click(); await admin.waitForURL("**/admin");
const add = async (name, username, zone) => {
  await admin.fill("[name=name]", name); await admin.fill("[name=username]", username);
  if (zone) await admin.locator("form.card select").selectOption(zone);
  await btn(admin, "Add and create link").click(); await admin.getByText(`Private link for ${name}`).waitFor();
  const page = await phone();
  await page.goto(await admin.getByLabel("Private link").inputValue());
  await page.fill("[name=password]", "subah-uthna"); await page.fill("[name=password2]", "subah-uthna");
  await btn(page, "Join the rope").click(); await page.waitForURL(`${S}/`);
  return page;
};
const nisha = await add("Nisha", "nisha"), ravi = await add("Ravi", "ravi", "America/New_York");
const idOf = async (u) => (await one("SELECT id FROM members WHERE username = $1", [u])).id;
const [n, r] = [await idOf("nisha"), await idOf("ravi")];

// A name typed wrong is put right by the admin; the username and the sign-in stay.
await admin.goto(`${S}/admin`);
const row = admin.locator("ul.people > li").filter({ hasText: "nisha" }), box = row.locator("input[name=name]:not([type=hidden])");
await row.getByText("Change", { exact: true }).click();
assert.equal(await row.getByRole("button", { name: "Change name" }).isDisabled(), true);
await box.fill("   "); await row.getByRole("button", { name: "Change name" }).click(); await row.getByRole("alert").getByText("Enter a name").waitFor();
const links = async () => (await one("SELECT count(*)::int AS c FROM invites WHERE used_at IS NULL")).c, before = await links();
await box.fill(" Nisha Shah "); await box.press("Enter"); await row.getByText("The name is now Nisha Shah.").waitFor();
await row.locator("strong").getByText("Nisha Shah", { exact: true }).waitFor(); await shot(admin, "admin-rename.png");
assert.equal(await links(), before); // Enter pressed no other button
assert.deepEqual(await one("SELECT name, username, sandhya_required FROM members WHERE id = $1", [n]), { name: "Nisha Shah", username: "nisha", sandhya_required: true });
await nisha.reload(); assert.match(await text(nisha), /Nisha Shah/); // still signed in
await box.fill("Nisha"); await row.getByRole("button", { name: "Change name" }).click(); await row.getByText("The name is now Nisha.").waitFor();

// From the members list to a day five days back, which nobody but an admin can fill.
await admin.goto(`${S}/admin`);
await admin.locator("ul.people > li").filter({ hasText: "nisha" }).getByRole("link", { name: "Fill or change entries" }).click();
await admin.getByRole("heading", { name: "Entries: Nisha" }).waitFor();
await admin.getByLabel("Date").fill("2027-01-05"); await btn(admin, "Open this day").click();
await admin.waitForURL(/day=2027-01-05/); assert.match(await text(admin), /There is no entry for this day[\s\S]*had not joined/);
await btn(admin, "Save the entry").click(); await admin.getByRole("alert").first().waitFor(); // nothing is assumed
await pick(admin, SLEPT, "00:30"); await pick(admin, WOKE, "06:15");
await admin.getByRole("group", { name: SANDHYA }).getByRole("button", { name: "Not done" }).click();
await btn(admin, "Save the entry").click(); await admin.getByText("Write the reason", { exact: false }).or(admin.getByText("Choose a reason", { exact: false })).or(admin.getByRole("alert")).first().waitFor();
await btn(admin, "Private").click(); await shot(admin, "admin-entry.png");
await btn(admin, "Save the entry").click(); await admin.getByText("Saved Nisha's entry for 5 January.").waitFor();
assert.deepEqual(await one("SELECT sleep_min, wake_min, late_category, late_text, goals_met, admin_id IS NOT NULL AS marked FROM entries WHERE member_id = $1", [n]),
  { sleep_min: 30, wake_min: 375, late_category: "private", late_text: null, goals_met: 1, marked: true });
assert.equal((await one("SELECT joined_on::text AS d FROM members WHERE id = $1", [n])).d, "2027-01-05");

// The team is told, on the day's board and in the member's own numbers.
await admin.goto(`${S}/?day=2027-01-05`);
if (await admin.locator(".ask-grid").count()) { // the admin's own morning comes first, as for everyone
  await admin.locator(".ask-grid").getByRole("button", { name: /11:30 PM/ }).click(); await admin.locator(".ask-grid").getByRole("button", { name: /6:30 AM/ }).click(); await btn(admin, "Done just now").click();
  await admin.locator(".rope").waitFor(); await admin.goto(`${S}/?day=2027-01-05`);
}
assert.match(await text(admin), /Filled by admin/); await shot(admin, "board-by-admin.png");
await admin.goto(`${S}/member/${n}`); assert.match(await text(admin), /1 full day|Filled by admin|5 January/);

// Correcting it keeps the day's goals and the old values.
await admin.goto(`${S}/admin/entry?member=${n}&day=2027-01-05`);
assert.equal(await admin.getByLabel(SLEPT, { exact: true }).inputValue(), "00:30");
await pick(admin, SLEPT, "23:30"); await btn(admin, "Save changes").click(); await admin.getByText("Saved Nisha's entry").waitFor();
assert.equal((await one("SELECT sleep_min FROM entries WHERE member_id = $1", [n])).sleep_min, -30);
assert.equal((await one("SELECT before->>'sleep_min' AS s FROM entry_edits WHERE member_id = $1 AND before IS NOT NULL", [n])).s, "30");

// The other member's own clock rules: it is still the 9th in New York.
await admin.goto(`${S}/admin/entry?member=${r}&day=2027-01-10`);
assert.equal(await admin.getByLabel("Date").getAttribute("max"), "2027-01-09");
assert.match(await text(admin), /9 January[\s\S]*New York/);
await pick(admin, SLEPT, "23:00"); await pick(admin, WOKE, "06:00"); await pick(admin, SANDHYA, "23:30"); // 9 PM there now
await btn(admin, "Save the entry").click(); await admin.getByText("That time has not come yet where they live.").waitFor();
assert.equal((await one("SELECT count(*)::int AS c FROM entries WHERE member_id = $1", [r])).c, 0);

// A member's own save is their own word again.
await nisha.goto(`${S}/`);
await nisha.locator(".ask-grid").getByRole("button", { name: /11:30 PM/ }).click(); await nisha.locator(".ask-grid").getByRole("button", { name: /6:30 AM/ }).click(); await btn(nisha, "Done just now").click(); await nisha.locator(".rope").waitFor();
await admin.goto(`${S}/admin/entry?member=${n}&day=2027-01-10`); await pick(admin, WOKE, "06:00"); await btn(admin, "Save changes").click(); await admin.getByText("Saved Nisha's entry").waitFor();
await nisha.goto(`${S}/entry?day=2027-01-10`); assert.match(await text(nisha), /Filled by admin/);
await pick(nisha, WOKE, "06:15"); await btn(nisha, "Save changes").click(); await nisha.getByText("See the team").or(nisha.locator(".tied")).first().waitFor();
assert.equal((await one("SELECT admin_id FROM entries WHERE member_id = $1 AND day = '2027-01-10'", [n])).admin_id, null);

// Only an admin: the page turns a member away, and so does the save of a form opened while still admin.
await nisha.goto(`${S}/admin/entry?member=${r}`); await nisha.waitForURL(`${S}/`);
await admin.goto(`${S}/admin/entry?member=${n}&day=2027-01-06`);
await pick(admin, SLEPT, "23:00"); await pick(admin, WOKE, "06:00"); await admin.getByRole("group", { name: SANDHYA }).getByRole("button", { name: "Not done" }).click();
await db.query("UPDATE members SET role = 'member' WHERE username = 'admin'");
await btn(admin, "Save the entry").click(); await admin.waitForURL(`${S}/`);
await db.query("UPDATE members SET role = 'admin' WHERE username = 'admin'");
await admin.goto(`${S}/admin`); await row.getByText("Change", { exact: true }).click(); await box.fill("Hacked");
await db.query("UPDATE members SET role = 'member' WHERE username = 'admin'");
await row.getByRole("button", { name: "Change name" }).click(); await admin.waitForURL(`${S}/`);
assert.equal((await one("SELECT name FROM members WHERE id = $1", [n])).name, "Nisha");
assert.equal((await one("SELECT count(*)::int AS c FROM entries WHERE member_id = $1 AND day = '2027-01-06'", [n])).c, 0);
await db.query("UPDATE members SET role = 'admin' WHERE username = 'admin'");

// Exam dates, set by one, are there for everyone to see.
await nisha.goto(`${S}/exam`);
await nisha.getByLabel("First day").fill("2027-01-20"); await nisha.getByLabel("Last day").fill("2027-01-25"); await btn(nisha, "Save exam days").click();
await nisha.getByText("6 days set aside for exams.").waitFor();
await admin.goto(`${S}/`); assert.match(await text(admin), /Exam: 20 January to 25 January/); await shot(admin, "board-exam-dates.png");
await ravi.goto(`${S}/exam`); assert.doesNotMatch(await text(ravi), /The team's exam days/); // their own entry comes first, as everywhere
await admin.goto(`${S}/exam`); assert.match(await text(admin), /The team's exam days[\s\S]*Nisha[\s\S]*20 January to 25 January/); await shot(admin, "exam-team.png");
const csv = await (await admin.request.get(`${S}/admin/export`)).text();
assert.match(csv, /"exam_day","by_admin"\r\n/); assert.match(csv, /"2027-01-05","Nisha",.*,"0","1"(\r\n|$)/);

await db.end(); await b.close();
console.log("admin की एंट्री और सबके परीक्षा के दिन ठीक");
