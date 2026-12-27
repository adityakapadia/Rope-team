// Run after e2e.mjs on the same database, with the app restarted on 1 January:
//   APP_NOW=2027-01-01T02:00:00Z npx next start -p 3200
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const S = process.env.BASE, b = await chromium.launch({ executablePath: process.env.CHROME, args: ["--no-sandbox"] });
const signIn = async (username, password) => {
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" })).newPage();
  p.setDefaultTimeout(8000); p.on("pageerror", (e) => { throw e; });
  await p.goto(`${S}/login`); await p.fill("[name=username]", username); await p.fill("[name=password]", password); await p.getByRole("button", { name: "Sign in" }).click(); await p.waitForURL(`${S}/`);
  return p;
};
const p = await signIn("divyang", "pahad-chadho"), btn = (name) => p.getByRole("button", { name, exact: true });
await p.getByText("Friday, 1 January").waitFor();
await p.locator(".ask-grid").getByRole("button", { name: "10:45 PM" }).click(); await p.locator(".ask-grid").getByRole("button", { name: "6:30 AM" }).click(); await p.locator(".ask-grid").getByRole("button", { name: "7:00 AM" }).click(); await p.getByText("Knot tied!").waitFor(); await p.getByText("1 full day", { exact: true }).waitFor();
assert.equal(await p.getByLabel("Previous day").count(), 0, "trial days are out of reach");
await p.goto(`${S}/?day=2026-12-31`); await p.getByRole("heading", { name: "Today, 1 January" }).waitFor();
await p.goto(`${S}/entry`); await p.locator("[name=wake]").waitFor(); assert.equal(await p.getByRole("link", { name: /Yesterday/ }).count(), 0, "31 December cannot be written any more");

// in New York it is still 31 December, so that member is still practising
const far = await signIn("ravi", "raat-ka-khana");
await far.getByText("Thursday, 31 December").waitFor(); await far.getByRole("button", { name: "Other time" }).click(); await far.getByRole("button", { name: "12:45 AM" }).click(); await far.getByText("Why late: Travel").waitFor(); // told the evening before, so not asked again
 await far.getByRole("button", { name: "7:00 AM" }).click(); await far.getByRole("button", { name: "7:30 AM" }).click();
await far.getByRole("heading", { name: "Today, 31 December" }).waitFor();

await p.goto(`${S}/admin`); await p.locator("[name=sure]").check(); await p.getByRole("button", { name: /practice entries for good/ }).click();
await p.getByText("practice entries for good").waitFor({ state: "detached" });
const csv = await (await p.request.get(`${S}/admin/export`)).text(); assert.match(csv, /"2027-01-01"/); assert.doesNotMatch(csv, /"2026-/);
await b.close();
console.log("नया साल ठीक");
