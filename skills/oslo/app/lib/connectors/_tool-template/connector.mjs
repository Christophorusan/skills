// Template for a business tool (payments, orders, bookings, signups, leads). Your agent copies this folder to
// lib/connectors/custom/<tool>/, replaces fetchRaw and mapEvent, and tests it with one real record.
// Events go through the same checks as POST /api/protocol-events: stable ids, one customer each, no duplicates.
// Oslo passes its helpers in opts.oslo, so this folder imports nothing from Oslo and works wherever it's copied.
import fs from 'node:fs';
export const manifest = JSON.parse(fs.readFileSync(new URL('./manifest.json', import.meta.url), 'utf8'));
const SAMPLE = JSON.parse(fs.readFileSync(new URL('./sample.json', import.meta.url), 'utf8'));

// 1. Fetch: replace with the tool's API (read keys from process.env, never log them). The template reads sample.json.
async function fetchRaw({ since = null, fetchImpl = fetch } = {}) {
  const rows = SAMPLE.orders;                       // e.g. await fetchImpl(url, { headers: { authorization: `Bearer ${process.env.X}` } })
  return since ? rows.filter((r) => r.created > since) : rows;
}

// 2. Map: one tool record -> one Oslo event. Who: email, phone or customer ("<tool>:<their id>"). Amount in dollars.
export const mapEvent = (r) => ({
  id: r.order_id, kind: 'first_order', at: r.created,
  email: r.customer?.email || undefined, customer: !r.customer?.email && r.customer?.pos_id ? `${manifest.id}:${r.customer.pos_id}` : undefined,
  item: r.lines?.map((l) => l.name).join(', ').slice(0, 48), amount: r.total_cents / 100 });

// 3. Preview: up to five rows, nothing written.
export async function preview() {
  const ev = (await fetchRaw()).map(mapEvent);
  return { items: ev.slice(0, 5).map((e) => ({ id: e.id, title: `${e.item} · $${e.amount.toFixed(2)}`, lines: [e.email || e.customer, e.at.slice(0, 10)], flags: [] })),
    scope: manifest.needs.length ? 'live' : 'sample.json (SAMPLE DATA), not a live tool', warnings: [] };
}

// 4. Run: send new records through Oslo's event checks and remember where it stopped.
export async function run(db, input, opts = {}) {
  const { ingest, recordRun } = opts.oslo;
  const { rows: [cp] } = await db.query('select checkpoint from oslo.connector_runs where connector = $1', [manifest.id]);
  const raw = await fetchRaw({ ...opts, since: cp?.checkpoint?.since || null });
  let written = 0, matched = 0;
  for (let i = 0; i < raw.length; i += 100) {
    const res = await ingest(db, { events: raw.slice(i, i + 100).map(mapEvent) }, { source: manifest.id });
    written += res.written; matched += res.matchedUsers;
  }
  const since = raw.reduce((m, r) => (r.created > m ? r.created : m), cp?.checkpoint?.since || '');
  await recordRun(db, manifest.id, { rows: written, checkpoint: since ? { since } : null });
  return { written, matched, warnings: [] };
}
