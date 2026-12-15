// Arkham (authorized API access only): entity labels for addresses, saved as evidence to review, never as proof.
// Needs ARKHAM_API_KEY in app/.env. Without it the connector shows as unavailable.
// https://arkm.com/llms/guides/api-keys-authentication.md
import { getJson, saveWallet, recordRun, lines } from './common.mjs';
export const manifest = { id: 'arkham', name: 'Arkham labels', kind: 'enrichment', access: 'ARKHAM_API_KEY (your Arkham API plan)', cost: 'per your Arkham plan',
  coverage: 'Entity name and type for addresses Arkham has labelled', needs: ['ARKHAM_API_KEY'], discover: false, input: 'addresses (any chain Arkham supports)' };
export async function preview(input, { fetchImpl } = {}) {
  const key = process.env.ARKHAM_API_KEY;
  if (!key) return { items: [], scope: 'unavailable', warnings: ['Arkham is not connected: add ARKHAM_API_KEY to app/.env'] };
  const items = [], warnings = [];
  for (const a of lines(input).slice(0, 20)) {
    if (!/^(?:0x[0-9a-fA-F]{40}|bc1[02-9ac-hj-np-z]{11,71}|[13][1-9A-HJ-NP-Za-km-z]{25,34}|[1-9A-HJ-NP-Za-km-z]{32,44})$/.test(a)) {
      warnings.push('Use an Ethereum, Solana or Bitcoin address.'); continue;
    }
    try {
      const d = await getJson(`https://api.arkm.com/intelligence/address/${a}`, { headers: { 'API-Key': key } }, fetchImpl);
      const ent = d.arkhamEntity || {}, lab = d.arkhamLabel || {};
      const chain = /^0x/i.test(a) ? 'evm' : /^bc1|^[13][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(a) ? 'bitcoin' : 'solana';
      items.push({ id: `${chain}:${chain === 'evm' ? a.toLowerCase() : a}`, chain, address: chain === 'evm' ? a.toLowerCase() : a, label: null,
        flags: ent.type === 'cex' ? ['exchange'] : ent.type ? [ent.type] : [], routes: [ent.name, lab.name].filter(Boolean).map(v => ['label', 'arkham:' + v]), source: 'arkham',
        title: ent.name || lab.name || a, lines: [ent.type ? `Type: ${ent.type}` : 'No entity label', lab.name ? `Label: ${lab.name}` : ''].filter(Boolean), link: `https://intel.arkm.com/explorer/address/${a}` });
    } catch (e) { warnings.push(`${a}: ${e.message}`); }
  }
  return { items, scope: 'Arkham labels (evidence for review)', warnings };
}
export async function run(db, input, opts = {}) {
  const p = await preview(input, opts);
  if (!process.env.ARKHAM_API_KEY) return { written: 0, warnings: p.warnings };
  for (const w of p.items) await saveWallet(db, w);
  await recordRun(db, 'arkham', { rows: p.items.length, error: p.warnings[0] || null });
  return { written: p.items.length, warnings: p.warnings };
}
