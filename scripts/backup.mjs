// The whole database in one file, for safety and for moving to another database.
//   DATABASE_URL=... npm run backup                      writes backup-YYYY-MM-DD.json
//   DATABASE_URL=... npm run restore -- backup-….json    fills an EMPTY database (run `npm run migrate` on it first)
// The file holds password hashes and private reasons: keep it off GitHub and WhatsApp. Sessions and open invites are
// left out, so after a restore everyone signs in again with the same password.
import { readFile, writeFile } from "node:fs/promises";
import pg from "pg";

const TABLES = ["members", "member_away", "entries", "late_notes", "cheers", "exam_days", "entry_edits"]; // parents before children
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL नहीं मिला."); process.exit(1); }
const [what, file] = process.argv.slice(2);
const db = new pg.Client({ connectionString: url });
await db.connect();
const migrations = async () => (await db.query("SELECT name FROM schema_migrations ORDER BY name")).rows.map((r) => r.name);

async function backup() {
  // One snapshot, so an entry saved during the backup cannot leave the tables out of step.
  await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  const tables = {};
  for (const t of TABLES) {
    const columns = (await db.query("SELECT column_name AS c FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 AND is_generated = 'NEVER' ORDER BY ordinal_position", [t])).rows.map((r) => r.c);
    tables[t] = { columns, rows: (await db.query(`SELECT to_jsonb(x) AS r FROM (SELECT ${columns.join(", ")} FROM ${t} ORDER BY 1, 2) x`)).rows.map((r) => r.r) };
  }
  const made = new Date().toISOString(), out = file ?? `backup-${made.slice(0, 10)}.json`;
  await writeFile(out, JSON.stringify({ made, migrations: await migrations(), tables }), { mode: 0o600 });
  await db.query("COMMIT");
  return [out, tables];
}

async function restore() {
  if (!file) throw new Error("Backup file का नाम दें.");
  const saved = JSON.parse(await readFile(file, "utf8"));
  await db.query("BEGIN");
  if (JSON.stringify(await migrations()) !== JSON.stringify(saved.migrations)) throw new Error(`Database की बनावट backup से अलग है. Backup में: ${saved.migrations.join(", ")}`);
  for (const t of TABLES) if ((await db.query(`SELECT 1 FROM ${t} LIMIT 1`)).rowCount) throw new Error(`Database खाली नहीं है (${t}). कुछ नहीं बदला.`);
  for (const t of TABLES) {
    const { columns, rows } = saved.tables[t], list = columns.join(", ");
    await db.query(`INSERT INTO ${t} (${list}) OVERRIDING SYSTEM VALUE SELECT ${list} FROM jsonb_populate_recordset(NULL::${t}, $1::jsonb)`, [JSON.stringify(rows)]);
    const { rows: [{ n }] } = await db.query(`SELECT count(*)::int AS n FROM ${t}`);
    if (n !== rows.length) throw new Error(`${t}: ${rows.length} में से ${n} ही आए.`);
  }
  await db.query("SELECT setval(pg_get_serial_sequence('members', 'id'), GREATEST(1, (SELECT max(id) FROM members)))");
  await db.query("COMMIT");
  return [file, saved.tables];
}

try {
  const [name, tables] = await (what === "restore" ? restore() : backup());
  console.log(`${name}: ${TABLES.map((t) => `${t} ${tables[t].rows.length}`).join(", ")}`);
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally { await db.end(); } // an open transaction is rolled back here
