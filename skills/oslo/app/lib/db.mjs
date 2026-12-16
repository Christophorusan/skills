// One database handle for the whole app.
// DATABASE_URL set  -> your Postgres (Supabase, Neon, RDS, local).
// DATABASE_URL empty -> a local Postgres in .oslo-data/ (PGlite), so anyone can try Oslo with no account.
import { fileURLToPath } from 'node:url';
import './env.mjs';
import { WS } from './env.mjs';

export async function openDb(opts = {}) {
  const url = opts.dir ? null : process.env.DATABASE_URL;
  if (url) {
    const pg = (await import('pg')).default;
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
    const pool = new pg.Pool({ connectionString: url, ssl: local ? false : { rejectUnauthorized: false }, max: 5 });
    const run = async (sql, params) => {
      const c = await pool.connect();
      try { await c.query("select set_config('oslo.workspace', $1, false)", [WS]); return await c.query(sql, params); }
      finally { c.release(); }
    };
    const transaction = async fn => {
      const c = await pool.connect();
      try {
        await c.query('begin');
        await c.query("select set_config('oslo.workspace', $1, true)", [WS]);
        const result = await fn(c);
        await c.query('commit');
        return result;
      } catch (e) { await c.query('rollback'); throw e; }
      finally { c.release(); }
    };
    return { kind: 'postgres', transaction, query: run, exec: sql => run(sql), close: () => pool.end() };
  }
  const { PGlite } = await import('@electric-sql/pglite');
  const dir = opts.dir || process.env.OSLO_DATA_DIR || fileURLToPath(new URL('../.oslo-data', import.meta.url));
  const db = new PGlite(dir);
  await db.waitReady;
  await db.query("select set_config('oslo.workspace', $1, false)", [WS]);
  return { kind: 'local', transaction: fn => db.transaction(fn), query: (s, p) => db.query(s, p), exec: s => db.exec(s), close: () => db.close() };
}
