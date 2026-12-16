// Hyperliquid connector (read-only, public info API). Looks up fills for addresses you supply.
// It cannot discover wallets by itself: an address lookup only covers the addresses given. Coverage records exactly
// which window was checked, so "no fill" is never confused with "not checked".
// Docs: https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint
//   userFillsByTime returns at most 2,000 fills per call, oldest first from startTime, and only the 10,000 most recent
//   fills exist. Oslo pages forward (up to 5 pages) and says when the window was not read completely.
export const manifest = {
  id: 'hyperliquid', name: 'Hyperliquid fills', kind: 'activity', access: 'none (public API)', cost: 'free, rate-limited by Hyperliquid',
  coverage: 'Fills for the 0x addresses you provide; up to 10,000 most recent fills per address',
};
const API = 'https://api.hyperliquid.xyz/info';
const DAY = 864e5, PAGE = 2000, MAX_PAGES = 5;
export const isAddress = (a) => /^0x[0-9a-fA-F]{40}$/.test(String(a || '').trim());

// Mainnet HYPE spot has a documented ID. This also handles previously imported fills.
export function spotPair(asset) {
  return asset === '@107' ? 'HYPE/USDC' : asset;
}

export function matchesAsset(fill, asset) {
  if (!asset) return true;
  const symbol = fill.venue === 'hyperliquid' && fill.kind === 'fill' ? spotPair(fill.asset) : fill.asset;
  return symbol === asset || (fill.venue === 'hyperliquid' && fill.kind === 'fill' && symbol?.split('/')[0] === asset);
}

async function page(address, startTime, endTime, fetchImpl = fetch, type = 'userFillsByTime') {
  for (let attempt = 0; attempt < 3; attempt++) {                     // bounded retries on rate limits
    const body = type === 'userFills' ? { type, user: address } : { type, user: address, startTime, endTime, aggregateByTime: false };
    const res = await fetchImpl(API, { signal: AbortSignal.timeout(15000), method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (res.status === 429) { if (attempt === 2) break; await new Promise((r) => setTimeout(r, 1500 * (attempt + 1))); continue; }
    if (!res.ok) throw new Error(`Hyperliquid API ${res.status}`);
    const j = await res.json();
    if (!Array.isArray(j)) throw new Error('unexpected response from Hyperliquid');
    return j;
  }
  throw new Error('Hyperliquid is rate-limiting requests; try again in a minute');
}
async function allFills(address, start, now, fetchImpl) {
  // The 2,000 most recent fills first (so "last fill" is always right), then page forward through the window.
  const recent = (await page(address, 0, 0, fetchImpl, 'userFills')).filter((x) => x.time >= start && x.time <= now);
  let from = start, out = recent, complete = false;
  for (let i = 0; i < MAX_PAGES; i++) {
    const f = await page(address, from, now, fetchImpl);
    out = out.concat(f);
    if (f.length < PAGE) { complete = true; break; }
    from = Math.max(...f.map((x) => x.time)) + 1;
  }
  return { fills: out.filter(x => x.time >= start && x.time <= now), complete };
}
const normalize = (address, f, asset) => ({
  event_id: `hyperliquid:${f.hash}:${f.tid}`, wallet_id: `evm:${address.toLowerCase()}`, venue: 'hyperliquid', kind: 'fill',
  asset, usd: Math.round(Number(f.px) * Number(f.sz)), at: new Date(f.time), source: 'hyperliquid-api',
  detail: `${f.dir || (f.side === 'B' ? 'Buy' : 'Sell')} ${f.sz} ${asset} @ ${f.px}` });

async function readSpotPairs(fetchImpl = fetch) {
  const response = await fetchImpl(API, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'spotMeta' }), signal: AbortSignal.timeout(5000)
  });
  if (!response.ok) return new Map();
  const { tokens, universe } = await response.json();
  const tokenNames = new Map(tokens.map(token => [token.index, token.name]));
  const pairs = new Map();
  for (const market of universe) {
    const names = market.tokens.map(id => tokenNames.get(id));
    if (names.length === 2 && names.every(Boolean)) pairs.set('@' + market.index, names.join('/'));
  }
  return pairs;
}

async function read(addresses, { days = 180, now = Date.now(), fetchImpl } = {}) {
  const start = now - days * DAY, out = [];
  let spotPairs;
  for (const raw of addresses.slice(0, 20)) {
    const a = String(raw).trim();
    if (!isAddress(a)) { out.push({ address: a, error: 'not an EVM address (Hyperliquid accounts are 0x addresses)' }); continue; }
    try {
      const { fills, complete } = await allFills(a, start, now, fetchImpl);
      if (!spotPairs && fills.some(f => /^@\d+$/.test(f.coin) && f.coin !== '@107')) {
        spotPairs = await readSpotPairs(fetchImpl).catch(() => new Map());
      }
      const events = fills.map(fill => normalize(a, fill, spotPairs?.get(fill.coin) || spotPair(fill.coin)));
      const ev = [...new Map(events.map(e => [e.event_id, e])).values()].sort((x, y) => y.at - x.at);
      const v30 = ev.filter((x) => now - x.at <= 30 * DAY).reduce((s, x) => s + x.usd, 0);
      out.push({ address: a, fills: ev.length, complete, window: { from: new Date(start), to: new Date(now) },
        first: ev.at(-1)?.at || null, last: ev[0]?.at || null, volume30: v30, sample: ev.slice(0, 5), _events: ev });
    } catch (e) { out.push({ address: a, error: e.message }); }
  }
  return out;
}

// Five-row preview per address, nothing written.
export async function preview(addresses, opts = {}) {
  return (await read(addresses, opts)).map(({ _events, ...x }) => x);
}

// Import: all network reads happen first, then the writes (stable ids: safe to repeat). A failed address keeps its
// last good data and is reported; nothing is ever filled in with sample data.
export async function importFills(db, addresses, opts = {}) {
  const days = opts.days || 180, now = opts.now || Date.now();
  const results = await read(addresses, { days, now, fetchImpl: opts.fetchImpl });
  let written = 0, failed = 0;
  for (const r of results) {
    if (r.error) { failed++; continue; }
    const id = `evm:${r.address.toLowerCase()}`;
    await db.query(`insert into oslo.wallets (id, chain, address, label) values ($1,'evm',$2,$3) on conflict (id) do nothing`, [id, r.address.toLowerCase(), opts.label || null]);
    for (const e of r._events.toReversed()) {
      const res = await db.query(`insert into oslo.events (event_id, wallet_id, venue, kind, asset, usd, at, source) values ($1,$2,$3,$4,$5,$6,$7,$8)
        on conflict (event_id) do nothing returning event_id`, [e.event_id, e.wallet_id, e.venue, e.kind, e.asset, e.usd, e.at, e.source]);
      written += res.rows.length;
    }
    // Only a complete read proves "nothing else in this window".
    await db.query(`insert into oslo.coverage (venue, wallet_id, checked_from, checked_to, source) values ('hyperliquid',$1,$2,$3,'hyperliquid-api')
      on conflict (venue, wallet_id) do update set checked_from = least(oslo.coverage.checked_from, excluded.checked_from), checked_to = greatest(oslo.coverage.checked_to, excluded.checked_to), source = excluded.source`,
      [id, r.complete ? new Date(now - days * DAY) : (r.first || new Date(now - days * DAY)), new Date(now)]);
  }
  await db.query(`insert into oslo.connector_runs (connector, checkpoint, last_success, last_error, error, rows) values ('hyperliquid', $1, $2, $3, $4, $5)
    on conflict (connector) do update set checkpoint = excluded.checkpoint, last_success = coalesce(excluded.last_success, oslo.connector_runs.last_success),
      last_error = coalesce(excluded.last_error, oslo.connector_runs.last_error), error = excluded.error, rows = excluded.rows`,
    [JSON.stringify({ to: new Date(now) }), results.some((r) => !r.error) ? new Date() : null, failed ? new Date() : null, failed ? `${failed} address(es) failed` : null, written]);
  return { results: results.map(({ sample, _events, ...x }) => x), written, failed };
}
