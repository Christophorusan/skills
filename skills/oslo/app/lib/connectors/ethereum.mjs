// Ethereum via Blockscout (public, no key): balances and labels for addresses you give, and discovery of the largest
// ETH accounts. Contracts are flagged so they're never mistaken for people. https://eth.blockscout.com/api-docs
import { getJson, saveWallet, recordRun, lines } from './common.mjs';
const API = 'https://eth.blockscout.com/api/v2';
export const manifest = { id: 'ethereum', name: 'Ethereum (Blockscout)', kind: 'balances + discovery', access: 'none (public API)', cost: 'free',
  coverage: 'Native ETH balance, contract flag, ENS and public tags for each address; discovery = largest ETH accounts', discover: true, input: '0x addresses' };
function eth(wei) {
  if (!/^\d+$/.test(String(wei))) throw new Error('ETH balance unavailable');
  return Number(wei) / 1e18;
}
function shape(a, price) {
  const bal = eth(a.coin_balance), tags = (a.public_tags || []).map((t) => t.label || t.display_name).filter(Boolean);
  const flags = [tags.some(t => /treasury/i.test(t)) && 'treasury', a.is_contract && 'contract', ...tags.filter((t) => /exchange|binance|coinbase|kraken|okx|bybit/i.test(t)).map(() => 'exchange'), tags.some((t) => /bridge/i.test(t)) && 'bridge'].filter(Boolean);
  return { id: `evm:${a.hash.toLowerCase()}`, chain: 'evm', address: a.hash.toLowerCase(), label: a.ens_domain_name || a.name || tags[0] || null,
    holdings: [['ETH', bal, price ? Math.round(bal * price) : null]], flags: [...new Set(flags)], routes: a.ens_domain_name ? [['ens', a.ens_domain_name]] : [], source: 'blockscout',
    title: a.ens_domain_name || a.name || a.hash, lines: [`${bal.toLocaleString('en-US', { maximumFractionDigits: 6 })} ETH${price ? ' ($' + Math.round(bal * price).toLocaleString('en-US') + ')' : ''}`, ...tags.slice(0, 3)],
    link: `https://eth.blockscout.com/address/${a.hash}` };
}
export async function preview(input, { fetchImpl } = {}) {
  const items = [], warnings = [];
  for (const a of lines(input).slice(0, 20)) {
    if (!/^0x[0-9a-fA-F]{40}$/.test(a)) { warnings.push(`${a}: not an Ethereum address`); continue; }
    try { const d = await getJson(`${API}/addresses/${a}`, {}, fetchImpl); items.push(shape(d, Number(d.exchange_rate) || 0)); }
    catch (e) { warnings.push(`${a}: ${e.message}`); }
  }
  return { items, scope: `Balances as of ${new Date().toISOString().slice(0, 16)} UTC from Blockscout`, warnings };
}
export async function discover({ limit = 25, fetchImpl } = {}) {
  const d = await getJson(`${API}/addresses`, {}, fetchImpl);
  const price = Number(d.exchange_rate) || Number(d.items?.[0]?.exchange_rate) || 0;
  const items = (d.items || []).slice(0, limit).map((a) => shape(a, price));
  return { items, scope: `Largest ETH accounts on Blockscout, ${new Date().toISOString().slice(0, 10)}. Exchanges and contracts are flagged; the rest are candidates, not identified people.`, warnings: [] };
}
export async function run(db, input, opts = {}) {
  const p = input === '__discover__' ? await discover(opts) : await preview(input, opts);
  for (const w of p.items) await saveWallet(db, w);
  await recordRun(db, 'ethereum', { rows: p.items.length, error: p.warnings[0] || null });
  return { written: p.items.length, warnings: p.warnings };
}
