// Template connector: an imaginary lending protocol's events API. Replace fetchEvents with your source.
import fs from 'node:fs';
import { recordRun } from '../common.mjs';
export const manifest = JSON.parse(fs.readFileSync(new URL('./manifest.json', import.meta.url), 'utf8'));
const SAMPLE = JSON.parse(fs.readFileSync(new URL('./sample.json', import.meta.url), 'utf8'));

// 1. Field mapping: the source's shape -> an Oslo event.
export const mapEvent = (raw) => ({
  event_id: `${manifest.id}:${raw.id}`, wallet_id: `evm:${raw.account.toLowerCase()}`, venue: manifest.id,
  kind: raw.action, asset: raw.token, usd: Math.round(Number(raw.amountUsd)), at: new Date(raw.timestamp * 1000), source: manifest.id });

// 2. Fetch: replace with the real API (use the checkpoint for incremental sync). The template reads sample.json.
async function fetchEvents({ since = 0, useSample = !process.env[manifest.needs[0]] } = {}) {
  if (useSample) return SAMPLE.events.filter((e) => e.timestamp > since);
  throw new Error('replace fetchEvents with your source');
}

// 3. Preview: five rows, nothing written.
export async function preview(input, opts = {}) {
  const ev = (await fetchEvents(opts)).map(mapEvent);
  return { items: ev.slice(0, 5).map((e) => ({ id: e.event_id, title: `${e.kind} ${e.asset} $${e.usd.toLocaleString('en-US')}`, lines: [e.wallet_id, e.at.toISOString().slice(0, 10)], flags: [] })),
    scope: process.env[manifest.needs[0]] ? 'live' : 'template sample (sample.json), not live data', warnings: [] };
}

// 4. Run: write events with stable ids, mark coverage, save the checkpoint.
export async function run(db, input, opts = {}) {
  const { rows: [cp] } = await db.query('select checkpoint from oslo.connector_runs where connector = $1', [manifest.id]);
  const since = cp?.checkpoint?.since || 0;
  const raw = await fetchEvents({ ...opts, since });
  let written = 0;
  for (const r of raw) {
    const e = mapEvent(r);
    await db.query(`insert into oslo.wallets (id, chain, address) values ($1,'evm',$2) on conflict (id) do nothing`, [e.wallet_id, e.wallet_id.slice(4)]);
    const res = await db.query(`insert into oslo.events (event_id, wallet_id, venue, kind, asset, usd, at, source) values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict (event_id) do nothing returning event_id`,
      [e.event_id, e.wallet_id, e.venue, e.kind, e.asset, e.usd, e.at, e.source]);
    written += res.rows.length;
    await db.query(`insert into oslo.coverage (venue, wallet_id, checked_from, checked_to, source) values ($1,$2,$3,now(),$1)
      on conflict (venue, wallet_id) do update set checked_to = now()`, [manifest.id, e.wallet_id, new Date(since * 1000)]);
  }
  const maxTs = Math.max(since, ...raw.map((r) => r.timestamp));
  await recordRun(db, manifest.id, { rows: written, checkpoint: { since: maxTs } });
  return { written, warnings: [] };
}
