import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import pg from "pg";

const g = globalThis as unknown as { ropePool?: pg.Pool };

function pool(): pg.Pool {
  if (!g.ropePool) {
    if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
    g.ropePool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5, idleTimeoutMillis: 5_000, connectionTimeoutMillis: 10_000, query_timeout: 10_000, keepAlive: true });
    attachDatabasePool(g.ropePool); // closes idle connections before Vercel suspends the function
    // An idle connection dropped by the server must not crash the process.
    g.ropePool.on("error", (e) => console.error("db pool", e.message));
  }
  return g.ropePool;
}

type Run = <T = Record<string, unknown>>(sql: string, args?: unknown[]) => Promise<T[]>;

export const query: Run = async <T,>(sql: string, args: unknown[] = []) => (await pool().query(sql, args)).rows as T[];

export async function transaction<R>(fn: (q: Run) => Promise<R>): Promise<R> {
  const c = await pool().connect();
  try {
    await c.query("BEGIN");
    const result = await fn(async <T,>(sql: string, args: unknown[] = []) => (await c.query(sql, args)).rows as T[]);
    await c.query("COMMIT");
    return result;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
