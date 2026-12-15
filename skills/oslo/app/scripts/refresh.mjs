// Refresh every widget on the home screen that has a fetch.mjs. Run it on a schedule (cron, GitHub Actions).
// A widget that fails is recorded in source_runs, and the run exits non-zero: a failed step fails the run.
import { openDb } from '../lib/db.mjs';
import { loadConfig } from '../lib/config.mjs';
import { catalogue, getLayout, loadWidget } from '../lib/widgets.mjs';

const db = await openDb();
const cfg = loadConfig();
const on = new Set((await getLayout(db)).map(w => w.id));
let failed = 0;
for (const w of (await catalogue()).filter(w => w.hasFetch && on.has(w.id))) {
  try {
    const n = await (await loadWidget(w.id, 'fetch.mjs')).fetchData(db, cfg);
    await db.query(`insert into oslo.source_runs (source, last_success, rows) values ($1, now(), $2)
      on conflict (source) do update set last_success = now(), rows = excluded.rows`, [w.title, n]);
    console.log(`${w.title}: ${n} rows`);
  } catch (e) {
    failed++;
    await db.query(`insert into oslo.source_runs (source, last_error, error) values ($1, now(), $2)
      on conflict (source) do update set last_error = now(), error = excluded.error`, [w.title, e.message]);
    console.error(`${w.title}: FAILED, ${e.message}`);
  }
}
await db.close();
process.exit(failed ? 1 : 0);
