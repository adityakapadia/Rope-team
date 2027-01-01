// A full team on the first day: everyone joins at once, stays signed in, and fills the first morning together.
// Needs the app running with a fresh database, in two phases that share it:
//   APP_NOW=2027-01-01T17:00:00Z  ...  node tests/e2e-rush.mjs join      (the evening before)
//   APP_NOW=2027-01-02T01:31:00Z  ...  node tests/e2e-rush.mjs morning   (7:01 AM in India, after a restart)
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import pg from "pg";

const S = process.env.BASE, phase = process.argv[2], KEEP = join(tmpdir(), "rope-rush.json");
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ["--no-sandbox"] });
const db = new pg.Client({ connectionString: process.env.DATABASE_URL }); await db.connect();
const count = async (sql) => Number((await db.query(sql)).rows[0].n);
const phone = async (storageState, userAgent) => {
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", storageState, userAgent })).newPage();
  page.on("pageerror", (e) => { throw e; });
  page.setDefaultTimeout(30_000);
  return page;
};
const text = async (p) => { await p.locator("main.loading").waitFor({ state: "detached" }); return p.locator("main").innerText(); };
const btn = (p, name) => p.getByRole("button", { name, exact: true });
const signIn = async (p, username, password) => { await p.fill("[name=username]", username); await p.fill("[name=password]", password); await btn(p, "Sign in").click(); };
const shot = async (p, name) => { if (!process.env.SHOTS) return; mkdirSync(process.env.SHOTS, { recursive: true }); await p.screenshot({ path: join(process.env.SHOTS, name), fullPage: true }); };

const NAMES = Array.from({ length: 19 }, (_, i) => `member${String(i + 1).padStart(2, "0")}`);
const pass = (u) => `${u}-pahad`;

if (phase === "join") {
  const admin = await phone();
  await admin.goto(`${S}/setup`);
  for (const [k, v] of Object.entries({ token: process.env.SETUP_TOKEN, name: "Admin", username: "admin", password: pass("admin"), password2: pass("admin") })) await admin.fill(`[name=${k}]`, v);
  await btn(admin, "Create admin").click(); await admin.waitForURL("**/admin");

  const links = [];
  for (const u of NAMES) {
    await admin.fill("[name=name]", u); await admin.fill("[name=username]", u);
    if (u === "member19") await admin.locator("form.card select").selectOption("America/New_York");
    await btn(admin, "Add and create link").click(); await admin.getByText(`Private link for ${u}`).waitFor();
    links.push(await admin.getByLabel("Private link").inputValue());
  }

  // Nineteen people open their link and join at the same moment.
  const members = await Promise.all(NAMES.map(async (u, i) => {
    const p = await phone();
    await p.goto(links[i]);
    await p.fill("[name=password]", pass(u)); await p.fill("[name=password2]", pass(u));
    await btn(p, "Join the rope").click(); await p.waitForURL(`${S}/`);
    return p;
  }));
  assert.equal(await count("SELECT count(*) AS n FROM members WHERE password_hash IS NOT NULL"), 20);

  // The sign-in is kept on the phone for the whole year, not only until the browser closes.
  const kept = await Promise.all(members.map((p) => p.context().storageState()));
  for (const s of kept) {
    const c = s.cookies.find((x) => x.name === "rope_session");
    assert.ok(c.expires - Date.now() / 1000 > 389 * 86_400, "the cookie lasts over a year");
    assert.equal(c.httpOnly, true); assert.equal(c.sameSite, "Lax"); assert.equal(c.secure, true);
  }
  assert.equal(await count("SELECT count(*) AS n FROM sessions WHERE expires_at < '2028-01-03'"), 0, "no session ends before the year does");

  // The old link again, on the same phone: straight into the app.
  await members[0].goto(links[0]); await members[0].waitForURL(`${S}/`);
  // On another phone or inside another app: password only.
  const other = await phone(); await other.goto(links[1]); await other.getByText("Your account is already set up").waitFor();
  await shot(other, "used-link.png");
  await signIn(other, "member02", pass("member02")); await other.waitForURL(`${S}/`);
  // Signing in there does not sign the first phone out.
  await members[1].reload(); assert.doesNotMatch(members[1].url(), /login/);

  // Capitals and stray spaces in the username are forgiven.
  const typed = await phone(); await typed.goto(`${S}/login`); await signIn(typed, "  Member03 ", pass("member03")); await typed.waitForURL(`${S}/`);

  // Someone guessing locks the account for a while, and the phone already signed in carries on.
  const guess = await phone(); await guess.goto(`${S}/login`);
  for (let i = 0; i < 10; i++) {
    const before = await count("SELECT failed_logins AS n FROM members WHERE username = 'member04'");
    await signIn(guess, "member04", "wrong-password");
    while ((await count("SELECT failed_logins AS n FROM members WHERE username = 'member04'")) === before) await guess.waitForTimeout(50);
    await btn(guess, "Sign in").waitFor();
  }
  await signIn(guess, "member04", pass("member04")); await guess.getByText(/15 minutes/).waitFor();
  await members[3].reload(); assert.doesNotMatch(members[3].url(), /login/);

  // A new link from the admin changes the password and signs out the phones that had the old one.
  await admin.goto(`${S}/admin`);
  const row = admin.locator("ul.people > li").filter({ hasText: "member05" });
  await row.locator("summary").click();
  await row.getByRole("button", { name: "Password reset link" }).click();
  await admin.getByText("Private link for member05").waitFor();
  const reset = await admin.getByLabel("Private link").inputValue();
  const renewed = await phone(); await renewed.goto(reset);
  await renewed.fill("[name=password]", "naya-password"); await renewed.fill("[name=password2]", "naya-password");
  await btn(renewed, "Change password").click(); await renewed.waitForURL(`${S}/`);
  await members[4].goto(`${S}/`); await members[4].waitForURL(`${S}/login`);
  kept[4] = await renewed.context().storageState();

  writeFileSync(KEEP, JSON.stringify({ kept, admin: await admin.context().storageState(), first: links[0] }));
} else {
  const { kept, admin, first } = JSON.parse(readFileSync(KEEP, "utf8"));
  // A new day, a restarted server, a reopened browser: nobody has to sign in again.
  const pages = await Promise.all([admin, ...kept].map(async (state) => { const p = await phone(state); await p.goto(`${S}/`); return p; }));
  for (const p of pages) assert.equal(p.url(), `${S}/`);
  const [inIndia, inNewYork] = [pages.slice(0, -1), pages.at(-1)];
  assert.match(await text(inNewYork), /2 January/); // still the evening of the 1st there

  const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36";
  const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
  const install = (p) => btn(p, "Add to Home screen");
  // The offer to put the app on the home screen never stands in front of the morning's questions.
  const early = await phone(kept[6], ANDROID); await early.goto(`${S}/`);
  await early.getByRole("heading", { name: "When did you fall asleep" }).waitFor();
  assert.equal(await install(early).count(), 0);
  await early.context().close();

  // Nineteen people answer the three questions at the same moment.
  await Promise.all(inIndia.map(async (p) => {
    await p.locator(".ask-grid").getByRole("button", { name: /11:30 PM/ }).click();
    await p.getByRole("heading", { name: "When did you wake up?" }).waitFor();
    await p.locator(".ask-grid").getByRole("button", { name: /6:30 AM/ }).click();
    await btn(p, "Done just now").click();
    await p.locator(".rope").waitFor();
  }));
  assert.equal(await count("SELECT count(*) AS n FROM entries WHERE day = '2027-01-02' AND goals_met = 3"), 19);
  assert.equal(await count("SELECT count(*) AS n FROM entries"), 19);
  await pages[0].reload(); assert.match(await text(pages[0]), /19 of 19 filled in/);
  await shot(pages[0], "first-morning.png");

  // Every page opens for all of them at once.
  for (const path of ["/report", "/year", "/profile", "/exam", "/entry"]) {
    const codes = await Promise.all(inIndia.map(async (p) => (await p.goto(`${S}${path}`)).status()));
    assert.deepEqual([...new Set(codes)], [200], path);
    for (const p of inIndia) assert.doesNotMatch(p.url(), /login/);
  }
  // The link from last week still opens the app.
  await pages[1].goto(`${S}${new URL(first).pathname}`); await pages[1].waitForURL(`${S}/`);

  // Android without an offer from the browser yet: the press shows the steps.
  const droid = await phone(kept[6], ANDROID); await droid.goto(`${S}/`);
  await install(droid).click(); await droid.getByText(/tap the ⋮ menu/).waitFor();
  await shot(droid, "install-android.png");
  // With Chrome's offer, one press opens Chrome's own question, once.
  await droid.reload(); await install(droid).waitFor();
  await droid.evaluate(() => { const e = new Event("beforeinstallprompt"); e.prompt = async () => { window.asked = (window.asked || 0) + 1; }; window.dispatchEvent(e); });
  await install(droid).click();
  assert.equal(await droid.evaluate(() => window.asked), 1);
  assert.equal(await droid.getByText(/tap the ⋮ menu/).count(), 0);
  // "Not now" stays put off on the team page; Settings still has it.
  await btn(droid, "Not now").click(); await droid.reload(); await droid.locator(".rope").waitFor();
  assert.equal(await install(droid).count(), 0);
  await droid.goto(`${S}/profile`); await install(droid).waitFor();
  await droid.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await install(droid).waitFor({ state: "detached" });
  // iPhone has no offer to make, only the steps.
  const apple = await phone(kept[7], IPHONE); await apple.goto(`${S}/`);
  await install(apple).click(); await apple.getByText(/tap Share/).waitFor();
  // Opened from the icon, there is nothing to offer.
  const icon = await phone(kept[8], ANDROID);
  await icon.addInitScript(() => { const real = window.matchMedia.bind(window); window.matchMedia = (q) => q.includes("standalone") ? { matches: true, addEventListener() {}, removeEventListener() {} } : real(q); });
  await icon.goto(`${S}/`); await icon.locator(".rope").waitFor(); await icon.waitForTimeout(500);
  assert.equal(await install(icon).count(), 0);

  // Signing out is the one thing that ends it, and only on that phone.
  await pages[2].goto(`${S}/profile`); await btn(pages[2], "Sign out on this phone").click(); await pages[2].waitForURL(`${S}/login`);
  await pages[3].reload(); assert.doesNotMatch(pages[3].url(), /login/);
}
await db.end(); await b.close();
console.log(`पहला दिन, पूरी टोली (${phase}) ठीक`);
