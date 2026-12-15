// Bitcoin via mempool.space (public, no key): native BTC balance for addresses you give (confirmed + unconfirmed).
// There's no documented public "largest holders" API, so discovery is unavailable. An address you see in one
// transaction can be change: Oslo never assumes two addresses share an owner.
import { getJson, saveWallet, recordRun, lines } from './common.mjs';
const API = 'https://mempool.space/api';
export const manifest = { id: 'bitcoin', name: 'Bitcoin (mempool.space)', kind: 'balances', access: 'none (public API)', cost: 'free',
  coverage: 'Native BTC balance and transaction count per address (not wrapped BTC); no discovery', discover: false, input: 'Bitcoin addresses (bc1…, 1…, 3…)' };
export async function preview(input, { fetchImpl, price = 0 } = {}) {
  const items = [], warnings = [];
  for (const a of lines(input).slice(0, 20)) {
    if (!/^(bc1[02-9ac-hj-np-z]{11,71}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/.test(a)) { warnings.push(`${a}: not a Bitcoin address`); continue; }
    try {
      const d = await getJson(`${API}/address/${a}`, {}, fetchImpl);
      const sat = (d.chain_stats.funded_txo_sum - d.chain_stats.spent_txo_sum) + (d.mempool_stats.funded_txo_sum - d.mempool_stats.spent_txo_sum);
      if (!Number.isFinite(sat)) throw new Error('BTC balance unavailable');
      const btc = sat / 1e8;
      items.push({ id: `bitcoin:${a}`, chain: 'bitcoin', address: a, label: null, holdings: [['BTC', btc, price ? Math.round(btc * price) : null]], flags: [], source: 'mempool.space',
        title: a, lines: [`${btc.toLocaleString('en-US', { maximumFractionDigits: 8 })} BTC`, `${d.chain_stats.tx_count} transactions`], link: `https://mempool.space/address/${a}` });
    } catch (e) { warnings.push(`${a}: ${e.message}`); }
  }
  return { items, scope: `Balances from mempool.space, ${new Date().toISOString().slice(0, 16)} UTC`, warnings };
}
export async function run(db, input, opts = {}) {
  const p = await preview(input, opts);
  for (const w of p.items) await saveWallet(db, w);
  await recordRun(db, 'bitcoin', { rows: p.items.length, error: p.warnings[0] || null });
  return { written: p.items.length, warnings: p.warnings };
}
