// Whole journey in a real browser. Needs the app running with a fresh database:
//   APP_NOW=2027-01-14T02:00:00Z SETUP_TOKEN=... npx next start -p 3200
//   BASE=http://localhost:3200 SETUP_TOKEN=... CHROME=/usr/bin/google-chrome node tests/e2e.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const S = process.env.BASE, b = await chromium.launch({ executablePath: process.env.CHROME, args: ["--no-sandbox"] });
const phone = async () => {
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" })).newPage();
  page.on("pageerror", (e) => { throw e; });
  page.setDefaultTimeout(8000);
  return page;
};
const text = async (p) => { await p.locator("main.loading").waitFor({ state: "detached" }); return p.locator("main").innerText(); };
const btn = (p, name) => p.getByRole("button", { name, exact: true });
const time = (p, at) => p.locator(".ask-grid").getByRole("button", { name: at }).click(); // the member's own goal says so in its name
const asks = (p, question) => p.getByRole("heading", { name: question }).waitFor();

// first admin; English unless changed
const admin = await phone();
await admin.goto(`${S}/`); await admin.waitForURL(`${S}/login`);
assert.equal(await admin.getAttribute("html", "lang"), "en");
await admin.fill("[name=username]", "nobody"); await admin.fill("[name=password]", "wrong-pass"); await btn(admin, "Sign in").click();
await admin.getByText("The username or password is not right").waitFor();
await btn(admin, "हिंदी").click(); await admin.getByText("The username or password is not right").waitFor({ state: "detached" }); await admin.getByRole("heading", { name: "रोप टीम" }).waitFor();
await btn(admin, "English").click(); await admin.getByRole("heading", { name: "Rope Team" }).waitFor();
await admin.goto(`${S}/setup`);
const setup = async (token) => { for (const [k, v] of Object.entries({ token, name: "दिव्यांग", username: "divyang", password: "pahad-chadho", password2: "pahad-chadho" })) await admin.fill(`[name=${k}]`, v); await btn(admin, "Create admin").click(); };
await setup("wrong"); await admin.getByText("The setup token is not right").waitFor();
assert.equal(await admin.inputValue("[name=name]"), "दिव्यांग", "a rejected form keeps its values");
await setup(process.env.SETUP_TOKEN); await admin.waitForURL("**/admin");

// one member without Sandhya, one living in New York
const invite = async (name, username, extra) => {
  await admin.fill("[name=name]", name); await admin.fill("[name=username]", username); await extra();
  await btn(admin, "Add and create link").click(); await admin.getByText(`Private link for ${name}`).waitFor();
  return admin.getByLabel("Private link").inputValue();
};
const link = await invite("अदिति", "Aditi", () => admin.getByText("No Sandhya", { exact: true }).click());
const farLink = await invite("Ravi", "ravi", () => admin.locator("form.card select").selectOption("America/New_York"));
const member = await phone();
await member.goto(link);
await member.fill("[name=password]", "subah-uthna"); await member.fill("[name=password2]", "subah-uthna");
await btn(member, "11:15").click(); assert.match(await text(member), /7h 15m/);
await btn(member, "Join the rope").click(); await member.waitForURL(`${S}/`);
// A used link is how many members come back: signed in it opens the app, elsewhere it leads to signing in, never to a second password.
await member.goto(link); await member.waitForURL(`${S}/`);
const again = await phone(); await again.goto(link);
await again.getByText("Your account is already set up").waitFor();
assert.equal(await again.inputValue("[name=username]"), "aditi");
assert.equal(await again.locator("[name=password2]").count(), 0, "a used link cannot set a password");
await again.fill("[name=password]", "subah-uthna"); await btn(again, "Sign in").click(); await again.waitForURL(`${S}/`);
const stranger = await phone(); await stranger.goto(`${S}/invite/not-a-real-link`);
assert.match(await text(stranger), /does not work/);
await stranger.getByRole("link", { name: "Sign in" }).click(); await stranger.waitForURL(`${S}/login`);
await member.goto(`${S}/admin`); await member.waitForURL(`${S}/`);
assert.equal((await member.request.get(`${S}/admin/export`)).status(), 403);

// the morning's questions come before everything else; a late night needs a reason, and "private" hides the words
await asks(member, "When did you fall asleep");
assert.equal(await member.locator(".rope").count(), 0, "the board waits for today's entry");
assert.equal(await member.locator(".nav").count(), 0);
await member.goto(`${S}/report`); await member.waitForURL(`${S}/`); await asks(member, "When did you fall asleep");
await btn(member, "Other time").click(); await time(member, "12:15 AM");
await member.getByLabel("Reason in your own words").fill("");
await btn(member, "Other").click(); await member.getByText("Write the reason in your own words").waitFor();
await member.getByLabel("Reason in your own words").fill("GUPT-BAAT"); await btn(member, "Private").click();
await asks(member, "When did you wake up?"); await btn(member, "Other time").click();
await member.getByLabel("Exact time").fill("23:00"); await btn(member, "Use this time").click(); await member.getByText("This time has not come yet. It is 7:30 AM where you are.").waitFor();
await member.getByLabel("Exact time").fill("06:20"); await btn(member, "Use this time").click();
// no Sandhya: the wake-up time saves the day, and Sandhya appears nowhere for this member
await member.getByText("1 of 2 goals met").waitFor(); await member.locator(".rope").waitFor();
assert.equal(await btn(member, "Sandhya done just now").count(), 0);
assert.doesNotMatch(await text(member), /Sandhya/);

// a double tap answers one question only; three taps save everything
await admin.goto(`${S}/`); await admin.locator(".ask-grid button").first().dblclick(); await asks(admin, "When did you wake up?"); await admin.waitForTimeout(400); await asks(admin, "When did you wake up?");
// a lost connection offers to try again, but never with an answer that was changed since
await time(admin, "6:15 AM"); await admin.context().setOffline(true); await btn(admin, "Not yet").click(); await btn(admin, "Try again").waitFor();
await btn(admin, "Woke 6:15, change").click(); await time(admin, "6:00 AM"); await asks(admin, "When was Sandhya?"); assert.equal(await btn(admin, "Try again").count(), 0); await admin.context().setOffline(false);
// a page left open across an update is reloaded on its next press, instead of failing for ever
const gone = async (route) => route.request().method() === "POST" ? route.fulfill({ status: 404, headers: { "x-nextjs-action-not-found": "1", "content-type": "text/plain" }, body: "Server action not found." }) : route.fallback();
await admin.route("**/*", gone);
const reloaded = admin.waitForEvent("load"); await btn(admin, "Not yet").click(); await reloaded; await admin.unroute("**/*", gone);
await asks(admin, "When did you fall asleep");

// sees the member, cheers
await admin.goto(`${S}/`);
await time(admin, "11:30 PM"); await time(admin, "6:30 AM"); await btn(admin, "Done just now").click();
await admin.getByText("Knot tied!").waitFor(); await admin.locator(".rope").waitFor(); await admin.getByText("Knot tied!").waitFor({ state: "detached" });
assert.match(await text(admin), /Why late: Private/); assert.doesNotMatch(await admin.content(), /GUPT-BAAT/);
await btn(admin, "Well done, अदिति").click(); await admin.waitForLoadState("networkidle"); await admin.reload();
assert.equal(await btn(admin, "Well done, अदिति").getAttribute("aria-pressed"), "true");
await member.reload(); assert.match(await text(member), /1 teammate says well done/);

// in New York it is still the evening before: the board shows that day, and that day is what is asked
const far = await phone();
await far.goto(farLink); await far.fill("[name=password]", "raat-ka-khana"); await far.fill("[name=password2]", "raat-ka-khana"); await btn(far, "Join the rope").click(); await far.waitForURL(`${S}/`);
await time(far, "11:15 PM"); await time(far, "7:30 AM"); await btn(far, "Not yet").click(); await far.getByRole("heading", { name: "Today, 13 January" }).waitFor();
await btn(far, "Sandhya done just now").click(); await btn(far, "Sandhya done just now").waitFor({ state: "detached" });
await far.getByRole("link", { name: "Next day" }).click(); await far.getByRole("heading", { name: "Thursday, 14 January" }).waitFor();
assert.match(await text(far), /2 of 2 filled in/);
// 9 PM there: word of a late night, seen by the team at once
assert.equal(await btn(member, "I will sleep late tonight").count(), 0, "not in the morning");
await far.goto(`${S}/`); await btn(far, "I will sleep late tonight").click();
await btn(far, "Other").click(); await far.getByText("Write the reason in your own words").waitFor();
await far.getByLabel("Reason in your own words").fill("Flight lands at 1"); await btn(far, "Travel").click(); await far.getByText("The team can see:").waitFor();
await admin.reload(); assert.match(await text(admin), /Late night: Travel, Flight lands at 1/); assert.match(await text(admin), /It is still Wednesday, 9:00 PM there/);

// a lost connection keeps the form; a form from an earlier day is refused
await member.getByRole("link", { name: "Change", exact: true }).click(); await member.waitForURL("**/entry?day=2027-01-14"); await member.locator("[name=wake]").waitFor();
assert.equal(await member.getByText("When was Sandhya?").count(), 0);
await member.context().setOffline(true);
await member.fill("[name=wake]", "06:25"); await btn(member, "Save changes").click(); await member.getByText("Could not connect").waitFor();
assert.equal(await member.inputValue("[name=wake]"), "06:25");
await member.context().setOffline(false);
await member.evaluate(() => { document.querySelector("[name=today]").value = "2027-01-13"; });
await btn(member, "Save changes").click(); await member.getByText("The date changed").waitFor();

// yesterday can be filled, older days cannot
await member.goto(`${S}/entry?day=2027-01-13`); assert.match(await text(member), /Yesterday 13 January/); await asks(member, "When did you fall asleep");
await time(member, "11:15 PM"); await time(member, "7:30 AM"); await member.waitForURL(`${S}/`);
await member.goto(`${S}/entry?day=2027-01-05`); assert.equal(await member.inputValue("[name=day]"), "2027-01-14");

// reports
await admin.goto(`${S}/report?p=week`); assert.match(await text(admin), /Every member[\s\S]*Team average/);
await admin.locator(".scope").getByRole("link", { name: "Me" }).click(); await admin.waitForURL("**/member/1?p=week"); assert.equal(await admin.locator(".nav [aria-current]").innerText(), "Analysis");
await admin.locator(".scope").getByRole("link", { name: "Team" }).click(); await admin.waitForURL("**/report?p=week"); await text(admin);
await admin.locator(".everyone").getByRole("link", { name: "अदिति" }).click(); await admin.waitForURL("**/member/2?p=week"); assert.match(await text(admin), /Asleep on time/); assert.doesNotMatch(await text(admin), /Sandhya/);

// deactivating signs the member out at once
const csv = await (await admin.request.get(`${S}/admin/export`)).text(); assert.match(csv, /"2027-01-14","अदिति","aditi","00:15","06:20","365","","Private",""/);
await admin.goto(`${S}/admin`);
const row = admin.locator(".people li", { hasText: "अदिति" });
await row.getByText("Change", { exact: true }).click();
await row.locator("select").selectOption("America/New_York"); await btn(row, "Change place").click(); await row.locator(".tags", { hasText: "New York" }).waitFor();
await admin.waitForLoadState("networkidle");
assert.equal(await row.locator("select").inputValue(), "America/New_York", "the saved place stays in the list");
await row.getByRole("button", { name: "Deactivate" }).click(); await row.getByText("Deactivated", { exact: true }).waitFor();
await member.goto(`${S}/`); await member.waitForURL(`${S}/login`);
const self = admin.locator(".people li", { hasText: "दिव्यांग" });
await self.getByText("Change", { exact: true }).click(); await self.getByRole("button", { name: "Deactivate" }).click(); await self.getByText("At least one active admin").waitFor();
// someone who has not joined gets a fresh link straight from their row, without opening "Change"
await invite("Naya", "naya", async () => {});
await admin.reload();
const waiting = admin.locator(".people li", { hasText: "Naya" });
await btn(waiting, "New link").click();
assert.match(await waiting.getByLabel("Private link").inputValue(), /\/invite\//);
// every page fits a small phone, and in English no Hindi is left except names people typed
await admin.setViewportSize({ width: 320, height: 568 });
for (const path of ["/", "/entry", "/report", "/report?p=year", "/year", "/member/1", "/member/1?p=week", "/profile", "/admin"]) {
  await admin.goto(S + path);
  const left = (await text(admin)).replace(/दिव्यांग|अदिति|हिंदी/g, "").match(/[\u0900-\u097F]+/g);
  assert.equal(left && [...new Set(left)].filter((w) => ![..."दिअ"].includes(w[0])).join(" ") || "", "", path);
  assert.ok(await admin.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${path} is too wide`);
}
await b.close();
console.log("e2e ठीक");
