// Exam days in a real browser, on a fresh database. Run "mark" on 10 January, restart the app on the 12th, run "return":
//   APP_NOW=2027-01-10T02:00:00Z SETUP_TOKEN=... npx next start -p 3200   then  node tests/e2e-exam.mjs mark
//   APP_NOW=2027-01-12T02:00:00Z npx next start -p 3200                   then  node tests/e2e-exam.mjs return
// Also needs BASE, CHROME and DATABASE_URL (to plant the days before the exam). SHOTS=dir keeps screenshots.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import pg from "pg";

const S = process.env.BASE, phase = process.argv[2], b = await chromium.launch({ executablePath: process.env.CHROME, args: ["--no-sandbox"] });
const phone = async (width = 390) => {
  const p = await (await b.newContext({ viewport: { width, height: 844 }, reducedMotion: "reduce" })).newPage();
  p.setDefaultTimeout(8000); p.on("pageerror", (e) => { throw e; });
  return p;
};
const text = async (p) => { await p.locator("main.loading").waitFor({ state: "detached" }); return p.locator("main").innerText(); };
const btn = (p, name) => p.getByRole("button", { name, exact: true });
const tap = (p, name) => p.locator(".ask-grid").getByRole("button", { name }).click();
const signIn = async (username, password, width) => {
  const p = await phone(width);
  await p.goto(`${S}/login`); await p.fill("[name=username]", username); await p.fill("[name=password]", password); await btn(p, "Sign in").click(); await p.waitForURL(`${S}/`);
  return p;
};
const shot = async (p, name) => process.env.SHOTS && p.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true });
const fits = async (p, path) => assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, `${path} is too wide`);

if (phase === "mark") {
  const admin = await phone();
  await admin.goto(`${S}/setup`);
  for (const [k, v] of Object.entries({ token: process.env.SETUP_TOKEN, name: "दिव्यांग", username: "divyang", password: "pahad-chadho", password2: "pahad-chadho" })) await admin.fill(`[name=${k}]`, v);
  await btn(admin, "Create admin").click(); await admin.waitForURL("**/admin");
  await admin.fill("[name=name]", "अदिति"); await admin.fill("[name=username]", "aditi"); await btn(admin, "Add and create link").click();
  await admin.getByText("Private link for अदिति").waitFor();
  const member = await phone();
  await member.goto(await admin.getByLabel("Private link").inputValue());
  await member.fill("[name=password]", "subah-uthna"); await member.fill("[name=password2]", "subah-uthna");
  await btn(member, "Join the rope").click(); await member.waitForURL(`${S}/`);
  // five full days before the exams
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL }); await db.connect();
  await db.query("UPDATE members SET joined_on = '2027-01-05'");
  await db.query(`INSERT INTO entries(member_id, day, sleep_min, wake_min, sandhya_min, target_sleep, target_wake, sandhya_required, slept_min)
    SELECT id, d::date, -60, 360, 400, 0, 390, true, 420 FROM members, generate_series('2027-01-05'::date, '2027-01-09', '1 day') d`);
  await db.end();

  // the morning questions are waiting, with a way out for someone who has exams
  await member.goto(`${S}/`); await member.getByRole("heading", { name: "When did you fall asleep last night?" }).waitFor();
  await member.getByRole("link", { name: "Exams? Set those days aside here" }).click(); await member.waitForURL(`${S}/exam`);
  assert.match(await text(member), /No days set aside yet/);
  const from = member.locator("[name=from]"), to = member.locator("[name=to]"), save = btn(member, "Save exam days");
  assert.equal(await from.inputValue(), "2027-01-10");
  assert.deepEqual([await from.getAttribute("min"), await from.getAttribute("max")], ["2027-01-09", "2028-01-01"]);
  // the phone's calendar holds the limits, and the server holds them too
  await from.fill("2027-01-05"); await to.fill("2027-01-12"); await save.click();
  assert.equal(await from.evaluate((e) => e.validity.rangeUnderflow), true);
  await from.evaluate((e) => e.removeAttribute("min")); await save.click(); await member.getByText("Days before yesterday cannot be changed").waitFor();
  await from.fill("2027-01-10"); await to.fill("2027-01-12");
  await member.getByText("3 days: from the night of 9 January to the morning of 12 January").waitFor();
  await from.fill("2027-01-13"); assert.equal(await to.inputValue(), "", "a last day before the first is cleared");
  await from.fill("2027-01-10"); await to.fill("2027-01-12"); await save.click();
  await member.getByText("3 days set aside for exams.").waitFor();
  assert.match(await text(member), /3 of 365 days are exam days\. Your year has 362 days\.[\s\S]*10 January – 12 January 3 days/);
  await save.click(); await member.waitForLoadState("networkidle"); // saved twice, counted once
  assert.match(await text(member), /3 of 365 days/);
  await fits(member, "/exam"); await shot(member, "exam");

  // no questions on an exam day; the board says so, and nothing counts against anyone
  await member.goto(`${S}/`); await member.locator(".rope").waitFor();
  let seen = await text(member);
  assert.equal(await member.locator(".ask").count(), 0);
  assert.match(seen, /Exam · your year has 362 days/); assert.match(seen, /Today is an exam day/); assert.match(seen, /0 of 1 filled in[\s\S]*1 on exam/);
  assert.equal(await btn(member, "I will sleep late tonight").count(), 0, "tomorrow is an exam day too");
  assert.equal(await member.locator(".rope li.me .exam-tag").innerText(), "Exam");
  await member.goto(`${S}/member/2`); seen = await text(member);
  assert.match(seen, /5\s*full days in a row/); assert.match(seen, /1 exam day is not in these numbers/); assert.match(seen, /15 of 15/);
  for (const path of ["/report", "/year", "/profile", "/member/1"]) { await member.goto(S + path); await text(member); await fits(member, path); }

  // filling is still possible; it is kept and shown, never counted
  await member.goto(`${S}/entry`); assert.match(await text(member), /This is an exam day, so it will not be counted/);
  await tap(member, "12:00 AM your goal"); await tap(member, "6:30 AM your goal"); await btn(member, "Not yet").click();
  await member.locator(".tied").getByText("This is an exam day, so it will not be counted.").waitFor();
  assert.equal(await member.locator(".tied.full").count(), 0);
  await member.waitForURL(`${S}/`); await member.locator(".rope").waitFor(); seen = await text(member);
  assert.match(seen, /0 of 1 filled in/);
  const mine = member.locator(".rope li.me");
  assert.match(await mine.innerText(), /12:00 AM[\s\S]*6:30 AM/); assert.match(await mine.innerText(), /5 full days/);
  assert.equal(await mine.locator(".met, .miss").count(), 0, "neither met nor missed");
  await member.goto(`${S}/member/2`); assert.match(await text(member), /15 of 15/);
  await shot(member, "profile-on-exam");
  await member.goto(`${S}/`); await member.locator(".rope").waitFor(); await shot(member, "board-exam");

  // the team sees why, and the download marks the day
  await admin.goto(`${S}/`); await tap(admin, "12:00 AM your goal"); await tap(admin, "6:30 AM your goal"); await tap(admin, "6:45 AM"); await admin.locator(".rope").waitFor();
  seen = await text(admin);
  assert.match(seen, /1 of 1 filled in, 1 with a full day[\s\S]*1 on exam/);
  assert.match(await admin.locator(".rope li.exam").innerText(), /अदिति[\s\S]*Exam/);
  await admin.goto(`${S}/report`); assert.match(await text(admin), /1 exam day is not in these numbers, all members together/);
  const csv = await (await admin.request.get(`${S}/admin/export`)).text();
  assert.match(csv, /"exam_day"/); assert.match(csv, /"2027-01-10","अदिति".*,"1","0"(\r\n|$)/); assert.match(csv, /"2027-01-09","अदिति".*,"0"(\r\n|$)/);

  // Hindi, on the smallest phone
  const small = await signIn("aditi", "subah-uthna", 320);
  await btn(small, "हिंदी").click(); await small.getByText("आज परीक्षा का दिन है").waitFor(); await fits(small, "/ (hi)");
  await small.goto(`${S}/exam`); assert.match(await text(small), /365 में से 3 दिन परीक्षा के हैं/); await fits(small, "/exam (hi)"); await shot(small, "exam-hi");
} else {
  // the exams end early: what is left, from yesterday on, is taken back
  const member = await signIn("aditi", "subah-uthna");
  await member.getByText("Today is an exam day").waitFor();
  await member.goto(`${S}/exam`);
  await btn(member, "Take back the remaining days").click();
  await member.getByText("1 of 365 days are exam days").waitFor();
  let seen = await text(member);
  assert.match(seen, /1 of 365 days are exam days/); assert.match(seen, /10 January 1 day/);
  assert.equal(await btn(member, "Take back").count(), 0, "a day before yesterday is final");
  // the questions are back, for today and for yesterday
  await member.goto(`${S}/`); await member.getByRole("heading", { name: "When did you fall asleep last night?" }).waitFor();
  const fill = async () => { await tap(member, "12:00 AM your goal"); await tap(member, "6:30 AM your goal"); await tap(member, "6:45 AM"); };
  await fill(); await member.getByText("Knot tied!").waitFor(); await member.locator(".rope").waitFor();
  await member.goto(`${S}/entry?day=2027-01-11`); await fill(); await member.waitForURL(`${S}/`); await member.locator(".rope").waitFor();
  // the run of days steps over the exam day as if the calendar did not have it
  await member.goto(`${S}/member/2`); seen = await text(member);
  assert.match(seen, /7\s*full days in a row/); assert.match(seen, /21 of 21/);
  await member.goto(`${S}/`); await member.locator(".rope").waitFor();
  assert.match(await text(member), /Day 10 of 364/); // 12 January is the 11th day of the year, less one exam day
}
await b.close();
console.log(`परीक्षा (${phase}) ठीक`);
