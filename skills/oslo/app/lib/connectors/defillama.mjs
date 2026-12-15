// DefiLlama protocol catalogue (public): rank protocols by TVL with category, chains and a snapshot date, to pick
// which protocols' users to look at. A leaderboard ranks protocols; it does not identify their users.
import { getJson, recordRun } from './common.mjs';
export const manifest = { id: 'defillama', name: 'Protocol catalogue (DefiLlama)', kind: 'catalogue', access: 'none (public API)', cost: 'free',
  coverage: 'All protocols DefiLlama tracks, with TVL, category and chains; CEXes excluded by default', discover: true, input: 'optional category (e.g. Lending, Dexs, Derivatives)' };
export async function discover({ limit = 10, category = '', fetchImpl } = {}) {
  const all = await getJson('https://api.llama.fi/protocols', {}, fetchImpl);
  const items = all.filter((p) => p.tvl > 0 && p.category !== 'CEX' && (!category || String(p.category).toLowerCase() === category.toLowerCase()))
    .sort((a, b) => b.tvl - a.tvl).slice(0, limit)
    .map((p, i) => ({ id: p.slug, title: `${i + 1}. ${p.name}`, lines: [`${p.category} · $${(p.tvl / 1e9).toFixed(2)}B TVL`, (p.chains || []).slice(0, 4).join(', ')], flags: [], link: `https://defillama.com/protocol/${p.slug}`,
      name: p.name, category: p.category, tvl: p.tvl, chains: p.chains }));
  return { items, scope: `Top ${items.length} ${category || 'non-CEX'} protocols by TVL on DefiLlama, snapshot ${new Date().toISOString().slice(0, 10)}`, warnings: [] };
}
export const preview = (input, opts) => discover({ ...opts, category: String(input || '').trim() });
export async function run(db, input, opts = {}) {
  const p = await discover({ ...opts, category: String(input || '').trim() });
  if (!p.items.length) throw new Error('No matching protocols. Previous snapshot kept.');
  await db.query(`insert into oslo.settings (workspace_id, key, value) values ($1,'catalogue:protocols',$2) on conflict (workspace_id, key) do update set value = excluded.value, updated_at = now()`,
    [process.env.OSLO_WORKSPACE || 'default', JSON.stringify({ scope: p.scope, items: p.items.map(({ name, category, tvl, chains, link }) => ({ name, category, tvl, chains, link })) })]);
  await recordRun(db, 'defillama', { rows: p.items.length });
  return { written: p.items.length, warnings: [] };
}
