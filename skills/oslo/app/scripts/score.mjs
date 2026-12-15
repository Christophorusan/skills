// Fit score for every wallet: 100 × match × (0.5 + 0.5 × readiness) × reach (see references/fit.md).
// Three factors anyone can explain. Weights come from oslo.config.yaml.
import { openDb } from '../lib/db.mjs';
import { loadConfig } from '../lib/config.mjs';
import { fit, readiness } from '../../scripts/fit.mjs';

const db = await openDb();
const cfg = loadConfig();
const q = (s, p) => db.query(s, p).then(r => r.rows);
const [wallets, act, hold, routes] = await Promise.all([
  q('select id from oslo.wallets'),
  q('select wallet_id, venue, metric, value::float as value, observed_at from oslo.activity_current'),
  q('select wallet_id, asset, usd::float as usd from oslo.holdings'),
  q(`select wallet_id, kind, status from oslo.routes where kind in ('x','telegram','farcaster') and status <> 'wrong'`),
]);
const by = (rows) => rows.reduce((m, r) => m.set(r.wallet_id, [...(m.get(r.wallet_id) || []), r]), new Map());
const A = by(act), H = by(hold), R = by(routes);
const assets = new Set((cfg.assets || []).map(a => String(a).toUpperCase()));
const minHold = cfg.fit?.min_holding_usd ?? 25000;
let n = 0;
for (const { id } of wallets) {
  const a = A.get(id) || [], h = H.get(id) || [], r = R.get(id) || [];
  const m = k => a.find(x => x.metric === k);
  const traded = a.some(x => x.metric === 'notional_usd' && x.value > 0);
  const listed = h.filter(x => !assets.size || assets.has(String(x.asset).toUpperCase())).reduce((s, x) => s + x.usd, 0);
  const match = traded ? 1 : listed >= minHold ? 0.6 : listed > 0 ? 0.3 : 0.1;
  const last = a.filter(x => x.metric === 'notional_usd').map(x => new Date(x.observed_at)).sort((x, y) => y - x)[0];
  const ready = readiness({ sells: (m('sells')?.value || 0) > 0, tenorDays: m('tenor_days')?.value,
    daysSinceLastTrade: last ? (Date.now() - last) / 864e5 : null }, cfg.fit?.readiness);
  const reach = r.some(x => x.status === 'verified' || x.status === 'matched') ? 1 : r.length ? 0.6 : 0.3;
  const score = fit({ match, readiness: ready, reach });
  const why = [traded ? `trades on ${[...new Set(a.map(x => x.venue))].join(', ')}` : listed ? `holds $${Math.round(listed / 1000)}k of listed assets` : 'little activity',
    (m('sells')?.value || 0) > 0 ? 'sells' : null, reach === 1 ? 'reachable' : reach === 0.6 ? 'route unconfirmed' : 'no route'].filter(Boolean).join(' · ');
  await db.query(`insert into oslo.fit (wallet_id, score, match, readiness, reach, why, computed_at) values ($1,$2,$3,$4,$5,$6, now())
    on conflict (wallet_id) do update set score = excluded.score, match = excluded.match, readiness = excluded.readiness, reach = excluded.reach, why = excluded.why, computed_at = now()`,
    [id, score, match, ready, reach, why]);
  n++;
}
await db.query(`insert into oslo.source_runs (source, last_success, rows) values ('fit score', now(), $1)
  on conflict (source) do update set last_success = now(), rows = excluded.rows`, [n]);
console.log(`Scored ${n} wallets.`);
await db.close();
