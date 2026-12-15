// Widgets are folders in widgets/. Each has widget.json (what it is, what it needs) and data.mjs
// (what the card shows). An optional fetch.mjs refreshes outside data (run by scripts/refresh.mjs).
import fs from 'node:fs';
import { WS } from './env.mjs';

const ROOT = new URL('../widgets/', import.meta.url);

export async function catalogue() {
  const out = [];
  for (const id of fs.readdirSync(ROOT).sort()) {
    const f = new URL(`${id}/widget.json`, ROOT);
    if (!fs.existsSync(f)) continue;
    const meta = JSON.parse(fs.readFileSync(f, 'utf8'));
    const missing = (meta.needs || []).filter(n => n.env && !process.env[n.env]).map(n => n.label);
    out.push({ id, ...meta, hasFetch: fs.existsSync(new URL(`${id}/fetch.mjs`, ROOT)), missing });
  }
  return out;
}

export async function loadWidget(id, file = 'data.mjs') {
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error('bad widget id');
  const f = new URL(`${id}/${file}`, ROOT);
  if (!fs.existsSync(f)) return null;
  return import(f.href);
}

export async function getLayout(db) {
  const { rows } = await db.query(
    'select widget_id as id, size, settings from oslo.widgets where workspace_id = $1 order by position', [WS]);
  return rows;
}

export async function saveLayout(db, list) {
  const ids = new Set((await catalogue()).map(w => w.id));
  const clean = list.filter(w => ids.has(w.id));
  await db.query('delete from oslo.widgets where workspace_id = $1', [WS]);
  for (const [i, w] of clean.entries())
    await db.query('insert into oslo.widgets (workspace_id, widget_id, position, size, settings) values ($1,$2,$3,$4,$5)',
      [WS, w.id, i, ['s', 'm', 'l'].includes(w.size) ? w.size : 'm', JSON.stringify(w.settings || {})]);
  return getLayout(db);
}

export const DEFAULT_LAYOUT = [
  { id: 'ready-this-week', size: 'm' }, { id: 'x-followers', size: 'm' },
  { id: 'mentions', size: 'm' }, { id: 'pipeline', size: 'm' },
  { id: 'top-fit', size: 'm' }, { id: 'contacts', size: 'm' }, { id: 'data-health', size: 's' },
];
