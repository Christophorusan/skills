// Solana via JSON-RPC (public endpoint by default, or SOLANA_RPC_URL): SOL balances and program/PDA flags for
// addresses you give. Discovery uses getLargestAccounts when the endpoint allows it.
import { getJson, saveWallet, recordRun, lines } from './common.mjs';
export const manifest = { id: 'solana', name: 'Solana (RPC)', kind: 'balances + discovery', access: 'none (public RPC); SOLANA_RPC_URL for a faster one', cost: 'free (public RPC is rate-limited)',
  coverage: 'Native SOL balance and whether the address is a wallet or a program-owned account', discover: true, input: 'Solana addresses' };
const rpcUrl = () => process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
const rpc = (method, params, fetchImpl) => getJson(rpcUrl(), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }, fetchImpl)
  .then((j) => { if (j.error) throw new Error(j.error.message || 'RPC error'); return j.result; });
const SYSTEM = '11111111111111111111111111111111';
async function one(address, fetchImpl, price) {
  const info = await rpc('getAccountInfo', [address, { encoding: 'base64' }], fetchImpl);
  const lamports = info?.value?.lamports || 0, owner = info?.value?.owner, exec = info?.value?.executable;
  const flags = exec ? ['program'] : owner && owner !== SYSTEM ? ['program-owned'] : [];
  const sol = lamports / 1e9;
  return { id: `solana:${address}`, chain: 'solana', address, label: null, holdings: [['SOL', sol, price ? Math.round(sol * price) : null]], flags, source: 'solana-rpc',
    title: address, lines: [`${sol.toLocaleString('en-US', { maximumFractionDigits: 2 })} SOL`, flags.length ? `Owner program ${owner}` : 'Wallet (system-owned)'],
    link: `https://solscan.io/account/${address}` };
}
export async function preview(input, { fetchImpl, price = 0 } = {}) {
  const items = [], warnings = [];
  for (const a of lines(input).slice(0, 20)) {
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a)) { warnings.push(`${a}: not a Solana address`); continue; }
    try { items.push(await one(a, fetchImpl, price)); } catch (e) { warnings.push(`${a}: ${e.message}`); }
  }
  return { items, scope: `Balances from ${new URL(rpcUrl()).host}, ${new Date().toISOString().slice(0, 16)} UTC`, warnings };
}
export async function discover({ limit = 20, fetchImpl } = {}) {
  const r = await rpc('getLargestAccounts', [{ filter: 'circulating' }], fetchImpl);
  const items = [];
  for (const a of (r?.value || []).slice(0, limit)) items.push(await one(a.address, fetchImpl, 0));
  return { items, scope: 'Largest circulating SOL accounts (getLargestAccounts). Program-owned accounts are flagged.', warnings: [] };
}
export async function run(db, input, opts = {}) {
  const p = input === '__discover__' ? await discover(opts) : await preview(input, opts);
  for (const w of p.items) await saveWallet(db, w);
  await recordRun(db, 'solana', { rows: p.items.length, error: p.warnings.length && !p.items.length ? p.warnings[0] : null });
  return { written: p.items.length, warnings: p.warnings };
}
