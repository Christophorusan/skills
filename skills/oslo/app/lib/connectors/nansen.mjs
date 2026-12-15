// Nansen (authorized API access only): wallet labels such as "Smart Trader", "Fund" or "Memecoin Whale", saved as
// evidence to review, never as proof. Needs NANSEN_API_KEY in app/.env. Each lookup costs Nansen credits
// (10 per address at the time of writing), so the preview checks at most 5 addresses.
// https://docs.nansen.ai (profiler / address labels)
import { getJson, saveWallet, recordRun, lines } from './common.mjs';
export const manifest = { id: 'nansen', name: 'Nansen labels', kind: 'enrichment', access: 'NANSEN_API_KEY (your Nansen API plan)', cost: 'Nansen credits per address (about 10)',
  coverage: 'Behavioural and entity labels for addresses Nansen has profiled (Ethereum, Solana and more)', needs: ['NANSEN_API_KEY'], discover: false, input: 'addresses (up to 5 per preview)' };
const chainOf = (a) => /^0x/i.test(a) ? 'evm' : 'solana';
export async function preview(input, { fetchImpl, limit = 5 } = {}) {
  const key = process.env.NANSEN_API_KEY;
  if (!key) return { items: [], scope: 'unavailable', warnings: ['Nansen is not connected: add NANSEN_API_KEY to app/.env'] };
  const items = [], warnings = [];
  for (const a of lines(input).slice(0, limit)) {
    if (!/^(?:0x[0-9a-fA-F]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})$/.test(a)) { warnings.push(`${a}: use an Ethereum or Solana address`); continue; }
    try {
      const chain = chainOf(a);
      const d = await getJson('https://api.nansen.ai/api/v1/profiler/address/labels', { method: 'POST', headers: { apiKey: key, 'content-type': 'application/json' },
        body: JSON.stringify({ chain: chain === 'evm' ? 'ethereum' : 'solana', address: a }) }, fetchImpl);
      const labels = (d.data || []).map((x) => x.label).filter(Boolean);
      const exchange = (d.data || []).some((x) => /exchange|cex/i.test(`${x.category} ${x.label}`));
      items.push({ id: `${chain}:${chain === 'evm' ? a.toLowerCase() : a}`, chain, address: chain === 'evm' ? a.toLowerCase() : a, label: null,
        flags: exchange ? ['exchange'] : [], routes: labels.map((l) => ['label', 'nansen:' + l]), source: 'nansen',
        title: labels[0] || a, lines: labels.length ? labels.slice(0, 3) : ['No Nansen label'], link: null });
    } catch (e) { warnings.push(`${a}: ${e.message}`); }
  }
  return { items, scope: 'Nansen labels (evidence for review, uses credits)', warnings };
}
export async function run(db, input, opts = {}) {
  const p = await preview(input, { ...opts, limit: 20 });
  if (!process.env.NANSEN_API_KEY) return { written: 0, warnings: p.warnings };
  for (const w of p.items) await saveWallet(db, w);
  await recordRun(db, 'nansen', { rows: p.items.length, error: p.warnings[0] || null });
  return { written: p.items.length, warnings: p.warnings };
}
