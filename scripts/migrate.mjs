// Applies migrations/*.sql once each, in name order, inside one transaction.
import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

// A preview build can share the live database, so only a production build may change it.
// Remove this once previews have a database of their own.
if (process.env.VERCEL_ENV === "preview") {
  console.log("Preview build: migrations skipped.");
  process.exit(0);
}
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL नहीं मिला. Vercel में database जोड़ें, फिर दोबारा deploy करें.");
  process.exit(1);
}
const dir = new URL("../migrations/", import.meta.url);
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query("BEGIN");
  await client.query("SELECT pg_advisory_xact_lock(727274)");
  await client.query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
  const done = new Set((await client.query("SELECT name FROM schema_migrations")).rows.map((r) => r.name));
  for (const name of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(name)) continue;
    await client.query(await readFile(new URL(name, dir), "utf8"));
    await client.query("INSERT INTO schema_migrations(name) VALUES ($1)", [name]);
    console.log("applied", name);
  }
  await client.query("COMMIT");
} catch (e) {
  await client.query("ROLLBACK");
  throw e;
} finally {
  await client.end();
}
