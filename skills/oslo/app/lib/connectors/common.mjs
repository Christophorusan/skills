// Shared pieces for connectors: bounded retries, wallet writes, and one preview shape for the page and the agent.
// Preview shape: { items: [{ id, title, lines: [...], flags: [...], link }], scope, warnings }
export async function getJson(url, opts = {}, fetchImpl = fetch) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetchImpl(url, { ...opts, redirect: 'error', signal: AbortSignal.timeout(15000) });
    if (res.status === 429) { if (attempt === 2) break; await new Promise((r) => setTimeout(r, 1200 * (attempt + 1))); continue; }
    if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
    return res.json();
  }
  throw new Error(`${new URL(url).host} is rate-limiting requests; try again in a minute`);
}
export async function saveWallet(db, w) {
  await db.query(`insert into oslo.wallets (id, chain, address, label) values ($1,$2,$3,$4)
    on conflict (id) do update set label = coalesce(oslo.wallets.label, excluded.label)`, [w.id, w.chain, w.address, w.label || null]);
  for (const [asset, amount, usd] of w.holdings || [])
    await db.query(`insert into oslo.holdings (wallet_id, asset, amount, usd, source) values ($1,$2,$3,$4,$5)
      on conflict (wallet_id, asset) do update set amount = excluded.amount, usd = excluded.usd, observed_at = now(), source = excluded.source`,
      [w.id, asset, amount, usd, w.source]);
  for (const f of w.flags || [])      // exchange, contract, program, bridge, treasury: evidence, shown for review
    await db.query(`insert into oslo.routes (wallet_id, kind, value, source, status) values ($1,'label',$2,$3,'unverified') on conflict do nothing`, [w.id, 'flag:' + f, w.source]);
  for (const [kind, value] of w.routes || [])
    await db.query(`insert into oslo.routes (wallet_id, kind, value, source, status) values ($1,$2,$3,$4,'unverified') on conflict do nothing`, [w.id, kind, value, w.source]);
}
export async function recordRun(db, id, { rows = 0, error = null, checkpoint = null } = {}) {
  await db.query(`insert into oslo.connector_runs (connector, checkpoint, last_success, last_error, error, rows) values ($1,$2,$3,$4,$5,$6)
    on conflict (connector) do update set checkpoint = coalesce(excluded.checkpoint, oslo.connector_runs.checkpoint),
      last_success = coalesce(excluded.last_success, oslo.connector_runs.last_success), last_error = coalesce(excluded.last_error, oslo.connector_runs.last_error),
      error = excluded.error, rows = excluded.rows`,
    [id, checkpoint ? JSON.stringify(checkpoint) : null, error && !rows ? null : new Date(), error ? new Date() : null, error, rows]);
}
export const lines = (s) => String(s || '').split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);
