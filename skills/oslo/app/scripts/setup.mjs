// Step 0: create the tables and a starting home screen. Safe to run more than once.
import fs from 'node:fs';
import { openDb } from '../lib/db.mjs';
import { WS } from '../lib/env.mjs';
import { getLayout, saveLayout, DEFAULT_LAYOUT } from '../lib/widgets.mjs';

const db = await openDb();
await db.exec(fs.readFileSync(new URL('../../references/schema.sql', import.meta.url), 'utf8'));
const { rows } = await db.query(`select count(*)::int as n from information_schema.tables where table_schema = 'oslo'`);
if (!(await getLayout(db)).length) await saveLayout(db, DEFAULT_LAYOUT);
console.log(`Database ready (${db.kind}): ${rows[0].n} tables in schema oslo, workspace "${WS}", ${(await getLayout(db)).length} widgets on the home screen.`);
await db.close();
