// Event import for teams without an API: a CSV with wallet, venue, kind, asset, usd, at (event_id optional).
// Preview first; write only when asked. Stable ids make re-importing the same file safe.
import { createHash } from 'node:crypto';
import { parseCsv } from '../csv.mjs';
import { walletId } from '../people.mjs';

export function parseEvents(text) {
  const rows = parseCsv(text), ok = [], problems = [];
  rows.forEach((r, i) => {
    const w = walletId(r.wallet || r.address), at = new Date(r.at || r.date || r.time);
    if (!w) return problems.push(`row ${i + 2}: "${r.wallet || ''}" is not a wallet address`);
    if (isNaN(at)) return problems.push(`row ${i + 2}: "${r.at || ''}" is not a date`);
    const venue = (r.venue || r.protocol || '').trim().toLowerCase(), kind = (r.kind || r.type || 'event').trim().toLowerCase();
    if (!venue) return problems.push(`row ${i + 2}: venue is empty`);
    const usd = Number(String(r.usd || r.value || 0).replace(/[$,]/g, '')) || 0;
    const id = r.event_id ? `csv:${r.event_id}` : 'csv:' + createHash('sha1').update([w, venue, kind, at.toISOString(), usd].join('|')).digest('hex').slice(0, 20);
    ok.push({ event_id: id, wallet_id: w, venue, kind, asset: (r.asset || '').toUpperCase() || null, usd, at, source: 'csv import' });
  });
  return { rows: ok, problems };
}

export async function writeEvents(db, rows) {
  let written = 0;
  for (const e of rows) {
    const [chain, ...rest] = e.wallet_id.split(':');
    await db.query(`insert into oslo.wallets (id, chain, address) values ($1,$2,$3) on conflict (id) do nothing`, [e.wallet_id, chain, rest.join(':')]);
    const r = await db.query(`insert into oslo.events (event_id, wallet_id, venue, kind, asset, usd, at, source) values ($1,$2,$3,$4,$5,$6,$7,$8)
      on conflict (event_id) do nothing returning event_id`, [e.event_id, e.wallet_id, e.venue, e.kind, e.asset, e.usd, e.at, e.source]);
    written += r.rows.length;
    // An imported venue fill means Oslo has now checked this wallet there, at least at that moment.
    if (e.venue === 'hyperliquid')
      await db.query(`insert into oslo.coverage (venue, wallet_id, checked_from, checked_to, source) values ('hyperliquid',$1,$2,$2,'csv import')
        on conflict (venue, wallet_id) do update set checked_from = least(oslo.coverage.checked_from, excluded.checked_from), checked_to = greatest(oslo.coverage.checked_to, excluded.checked_to)`, [e.wallet_id, e.at]);
  }
  return written;
}
