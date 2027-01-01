// Fills an empty LOCAL database with made-up members and entries, to look at the app with a full board.
// Usage: DATABASE_URL=... node scripts/seed-demo.mjs 2027-03-04   (then run the app with APP_NOW on that date)
import { randomBytes, scryptSync } from "node:crypto";
import pg from "pg";

const url = new URL(process.env.DATABASE_URL);
if (!["localhost", "127.0.0.1"].includes(url.hostname)) throw new Error("सिर्फ़ local database पर चलता है");
const last = process.argv[2] ?? "2027-03-04";
// Before the year starts, the sample has a few old entries that the app must not show.
const first = last < "2027-01-02" ? "2026-12-28" : "2027-01-02";
const db = new pg.Client({ connectionString: url.href });
await db.connect();
if ((await db.query("SELECT 1 FROM members LIMIT 1")).rowCount) throw new Error("database खाली नहीं है");

let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const near = (m, spread) => Math.round((m + (rnd() + rnd() - 1) * spread) / 5) * 5;
const salt = randomBytes(16);
const hash = `${salt.toString("base64")}:${scryptSync("demo-pass-1", salt, 32, { N: 32768, r: 8, p: 1, maxmem: 2 ** 26 }).toString("base64")}`;
const people = [["आरव", 0, 390], ["मीरा", -120, 330], ["कबीर", -60, 400], ["अनन्या", -90, 375], ["विवान", -45, 405], ["इशिता", -105, 345], ["रोहन", -60, 390], ["तारा", -90, 360], ["देव", -75, 390], ["काव्या", -110, 340], ["नील", -50, 410], ["सिया", -95, 365]];
const reasons = [["work", "Release की तैयारी"], ["travel", "Train देर से पहुँची"], ["family", null], ["phone", null], ["private", null], ["other", "पड़ोस में शादी थी"], ["work", null]];
for (const [i, [name, ts, tw]] of people.entries()) {
  const required = i % 5 !== 4;
  const { rows: [{ id }] } = await db.query(
    `INSERT INTO members(name, username, password_hash, role, joined_on, sandhya_required, target_sleep, target_wake, tz)
     VALUES ($1, $2, $3, $4, $9, $5, $6, $7, $8) RETURNING id`, [name, `demo${i + 1}`, hash, i ? "member" : "admin", required, ts, tw, i === 5 ? "America/New_York" : "Asia/Kolkata", first]);
  for (let d = new Date(`${first}T00:00:00Z`); d.toISOString().slice(0, 10) <= last; d.setUTCDate(d.getUTCDate() + 1)) {
    const day = d.toISOString().slice(0, 10);
    const strong = day.slice(5, 7) === "02"; // so the sample also shows a reached camp
    if ((!strong && rnd() < 0.03) || (day === last && i % 4 === 3) || (day === last && (i === 0 || i === 5))) continue; // you, and one member in the USA where it is still yesterday
    const weekend = [0, 6].includes(d.getUTCDay());
    const slip = rnd() < (strong ? 0.02 : weekend ? 0.32 : 0.1);
    const sleep = near(ts - 15 + (slip ? 75 : 0) + (weekend && !strong ? 15 : 0), slip ? 45 : 15);
    const wake = Math.max(near(tw - 15 + (slip ? 25 : 0), 15), 240);
    const sandhya = rnd() < (slip ? 0.6 : strong ? 0.99 : 0.95) ? wake + near(30, 15) : null;
    const [cat, text] = sleep > 0 ? reasons[Math.floor(rnd() * reasons.length)] : [null, null];
    await db.query(
      `INSERT INTO entries(member_id, day, sleep_min, wake_min, sandhya_min, late_category, late_text, target_sleep, target_wake, sandhya_required, slept_min)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`, [id, day, sleep, wake, sandhya, cat, text, ts, tw, required, wake - sleep]);
  }
}
// Exam days, so every page is also seen with them: demo2 had a week last week, demo6 (in the USA) is in the middle of one.
await db.query("INSERT INTO exam_days(member_id, day) SELECT 2, d::date FROM generate_series($1::date - 9, $1::date - 5, '1 day') d UNION ALL SELECT 6, d::date FROM generate_series($1::date - 2, $1::date + 3, '1 day') d", [last]);
// A few entries the admin filled, so pages are also seen with that said on them.
await db.query("UPDATE entries SET admin_id = 1 WHERE member_id IN (2, 3) AND day >= $1::date - 2", [last]);
await db.query("INSERT INTO cheers(from_id, to_id, day) SELECT m.id, e.member_id, e.day FROM entries e JOIN members m ON m.id <> e.member_id WHERE (m.id * 7 + e.member_id * 3) % 5 = 0 AND e.day >= $1::date - 3", [last]);
await db.query("INSERT INTO late_notes(member_id, day, category, words) VALUES (4, $1, 'travel', 'Train रात 1 बजे पहुँचेगी'), (6, $1, 'work', 'Release tonight')", [last]);
await db.end();
console.log("बन गया: demo1 (admin) से demo12, password demo-pass-1");
