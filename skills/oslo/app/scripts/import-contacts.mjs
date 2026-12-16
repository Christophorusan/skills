// Bring your contacts: any CSV (a spreadsheet, a CRM export, a Telegram list).
//   npm run import -- my-contacts.csv           -> preview only, nothing is written
//   npm run import -- my-contacts.csv --write   -> write after you've checked the preview
// Columns are matched by name (see ALIASES). Existing contacts are matched by X handle or wallet and updated, never duplicated.
import fs from 'node:fs';
import { openDb } from '../lib/db.mjs';
import { WS } from '../lib/env.mjs';
import { loadConfig } from '../lib/config.mjs';
import { readContacts } from '../lib/contacts-import.mjs';
const file = process.argv[2], write = process.argv.includes('--write');
if (!file || !fs.existsSync(file)) { console.error('Usage: npm run import -- <file.csv> [--write]'); process.exit(1); }

const cfg = loadConfig();
const { raw, map, unused, rows, problems } = readContacts(fs.readFileSync(file, 'utf8'), cfg);
if (!raw.length) { console.error('No rows found.'); process.exit(1); }
console.log('Columns matched:', Object.entries(map).map(([k, v]) => `${k} <- ${v || '(none)'}`).join(', '));
if (unused.length) console.log('Columns ignored:', unused.join(', '));

for (const r of rows) if (!r.name && !r.x && !r.wallets.length) r.name = r.telegram;
const noKey = rows.filter(r => !r.x && !r.wallets.length);
noKey.forEach(r => problems.push(`"${r.name}": no X handle or wallet, so Oslo can't match them later; imported by name only`));

// Dedupe inside the file.
const seen = new Map();
for (const r of rows) {
  const k = r.x ? 'x:' + r.x : r.wallets[0] ? 'w:' + r.wallets[0] : 'n:' + r.name.toLowerCase();
  if (seen.has(k)) { const a = seen.get(k); a.wallets = [...new Set([...a.wallets, ...r.wallets])]; a.tags = [...new Set([...a.tags, ...r.tags])]; }
  else seen.set(k, r);
}
const list = [...seen.values()];

const db = await openDb();
const { rows: existing } = await db.query('select id, x_handle, wallets from oslo.contacts where workspace_id = $1', [WS]);
const find = r => existing.find(c => (r.x && c.x_handle?.toLowerCase() === r.x) || r.wallets.some(w => (c.wallets || []).includes(w)));
const updates = list.filter(find).length;

console.log(`\n${raw.length} rows in file -> ${list.length} people (${raw.length - list.length} duplicates or empty). ${list.length - updates} new, ${updates} already in Oslo (will be updated).`);
console.log('\nFirst 5:');
for (const r of list.slice(0, 5)) console.log(' ', [r.name, r.x && '@' + r.x, r.wallets.length ? `${r.wallets.length} wallet(s)` : null, r.stage || 'prospect', r.pic && 'PIC ' + r.pic, r.tags.join('/')].filter(Boolean).join(' · '));
if (problems.length) { console.log(`\n${problems.length} things to check:`); problems.slice(0, 15).forEach(p => console.log('  - ' + p)); if (problems.length > 15) console.log(`  … and ${problems.length - 15} more`); }

if (!write) { console.log('\nNothing written. If this looks right, run again with --write.'); await db.close(); process.exit(0); }

for (const r of list) {
  for (const w of r.wallets) {
    const [chain, address] = w.split(':');
    await db.query('insert into oslo.wallets (id, chain, address) values ($1,$2,$3) on conflict do nothing', [w, chain, address]);
    if (r.x) await db.query(`insert into oslo.routes (wallet_id, kind, value, source, status) values ($1,'x',$2,'your import','matched') on conflict do nothing`, [w, r.x]);
  }
  const c = find(r);
  if (c) {
    await db.query(`update oslo.contacts set name = coalesce($3, name), x_handle = coalesce(x_handle, $4), telegram = coalesce($5, telegram),
      wallets = (select array_agg(distinct v) from unnest(wallets || $6::text[]) v), pic = coalesce($7, pic),
      tags = (select array_agg(distinct v) from unnest(tags || $8::text[]) v), notes = coalesce($9, notes) where workspace_id = $1 and id = $2`,
      [WS, c.id, r.name, r.x, r.telegram, r.wallets, r.pic, r.tags, r.notes]);
    if (r.stage) {
      const { rows: [cur] } = await db.query('select stage from oslo.contacts where workspace_id = $1 and id = $2', [WS, c.id]);
      if (cur.stage !== r.stage) {
        await db.query('update oslo.contacts set stage = $3 where workspace_id = $1 and id = $2', [WS, c.id, r.stage]);
        await db.query('insert into oslo.stage_events (workspace_id, contact_id, from_stage, to_stage, by) values ($1,$2,$3,$4,$5)', [WS, c.id, cur.stage, r.stage, 'import']);
      }
    }
  } else {
    const id = r.x ? `x-${r.x}` : r.wallets[0] ? `w-${r.wallets[0].split(':')[1].slice(0, 12).toLowerCase()}` : `n-${r.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}`;
    await db.query(`insert into oslo.contacts (workspace_id, id, name, x_handle, telegram, wallets, stage, pic, tags, notes, added_from)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'import') on conflict do nothing`,
      [WS, id, r.name, r.x, r.telegram, r.wallets, r.stage || 'prospect', r.pic, r.tags, r.notes]);
    await db.query('insert into oslo.stage_events (workspace_id, contact_id, from_stage, to_stage, by) values ($1,$2,null,$3,$4)', [WS, id, r.stage || 'prospect', 'import']);
  }
}
await db.query(`insert into oslo.source_runs (source, last_success, rows) values ('contacts import', now(), $1)
  on conflict (source) do update set last_success = now(), rows = excluded.rows`, [list.length]);
console.log(`\nWrote ${list.length} contacts. Run "npm run score" so their fit is up to date.`);
await db.close();
