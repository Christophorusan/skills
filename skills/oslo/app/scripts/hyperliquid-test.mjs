// Hyperliquid showcase, end to end on fresh databases: fixtures, goals, explanations, groups, stage and PIC across
// views, saved settings after restart, event import changing a group, repeat imports, and connector failure modes.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../lib/db.mjs';
import * as hl from '../lib/connectors/hyperliquid.mjs';
import { buildHyperliquidExample } from '../fixtures/hyperliquid.mjs';

const app = fileURLToPath(new URL('..', import.meta.url));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oslo hl test '));          // a space on purpose
const PORT = 4200 + Math.floor(Math.random() * 300);
const env = { ...process.env, OSLO_DEMO_DIR: path.join(dir, 'demo'), OSLO_DATA_DIR: path.join(dir, 'team'), PORT: String(PORT), DATABASE_URL: '' };
let failures = 0;
const ok = (cond, msg) => { console.log((cond ? 'ok   ' : 'FAIL ') + msg); if (!cond) failures++; };
const base = `http://127.0.0.1:${PORT}`;
const get = (p, ws = 'demo') => fetch(base + p, { headers: { 'x-oslo-workspace': ws } }).then((r) => r.json());
const post = (p, b, ws = 'demo') => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', 'x-oslo-workspace': ws }, body: JSON.stringify(b) }).then((r) => r.json());
async function start() {
  const srv = spawn(process.execPath, ['server.mjs'], { cwd: app, env });
  let log = ''; srv.stdout.on('data', (d) => (log += d)); srv.stderr.on('data', (d) => (log += d));
  for (let i = 0; i < 120; i++) { try { if ((await fetch(base + '/api/workspaces')).ok) return srv; } catch {} await new Promise((r) => setTimeout(r, 250)); }
  throw new Error('server did not start\n' + log);
}

// ---- fixtures (pure)
const x = buildHyperliquidExample();
const groups = x.wallets.reduce((m, w) => (m[w.group] = (m[w.group] || 0) + 1, m), {});
ok(new Set(x.wallets.map((w) => w.id)).size === 70, '70 distinct synthetic wallets');
ok(groups.top_hype === 5 && groups.eth_holders === 5 && groups.sol_holders === 5 && groups.btc_holders === 5, 'five per asset group (HYPE, ETH, SOL, BTC)');
const perProto = x.wallets.filter((w) => w.protocol).reduce((m, w) => (m[w.protocol] = (m[w.protocol] || 0) + 1, m), {});
ok(Object.keys(perProto).length === 10 && Object.values(perProto).every((n) => n === 5), 'five wallets for each of 10 example protocols');
ok(JSON.stringify(buildHyperliquidExample(0).wallets.map((w) => w.id)) === JSON.stringify(buildHyperliquidExample(0).wallets.map((w) => w.id)), 'fixtures are deterministic');
ok(x.wallets.filter((w) => w.chain === 'bitcoin').every((w) => /^bc1q[02-9ac-hj-np-z]{38}$/.test(w.address)), 'BTC holders use native bech32 addresses');

let srv = await start();
try {
  const ws = await get('/api/workspaces');
  ok(ws.find((w) => w.id === 'demo').wallets === 70, 'demo workspace has the 70 wallets');
  ok(ws.find((w) => w.id === 'team').wallets === 0, 'a fresh team workspace has zero sample rows');
  ok(/Illustrative demo · Synthetic data/.test(ws.find((w) => w.id === 'demo').label), 'demo is labelled illustrative and synthetic');

  ok(ws.find(w => w.id === 'lending')?.wallets === 70, 'separate lending demo contains the same 70 wallets');
  const deposits = await get('/api/rank?goal=first_deposit&limit=200', 'lending');
  const same = deposits.rows[0];
  const trader = (await get('/api/rank?goal=first_trade&limit=200')).rows.find(r => r.wallet === same.wallet);
  ok(same.rank === 1 && trader.rank === 2 && trader.score !== same.score, 'ETH holder 1 ranks #1 for a deposit and #2 for a trade');
  const borrowers = await get('/api/rank?goal=borrowers', 'lending');
  ok(borrowers.rows.length && borrowers.rows.every(r=>r.reasons[0].includes('borrow')), 'borrow goal only scores borrowing');
  const lendingWallet = await get('/api/wallet?id='+encodeURIComponent(same.wallet), 'lending');
  ok(lendingWallet.standing[0].reasons[0].includes('deposit') && !lendingWallet.standing[0].reasons[0].includes('fill'), 'lending evidence explains deposits');
  const sources = await get('/api/connectors','team');
  ok(sources.length === 8 && sources.every(c=>!c.refresh), 'all eight connectors shown, no schedules on first run');
  const preview = await post('/api/connector', { id: 'example-lend', action:'preview' }, 'team');
  ok(preview.items.length === 3 && /sample/.test(preview.scope), 'API previews a clearly labelled template');
  const wrong = await post('/api/connector',{id:'ethereum',action:'import',input:'0x'+'a'.repeat(40)});
  ok(wrong.error && (await get('/api/workspaces')).find(w=>w.id==='team').wallets===0,'live imports blocked in demo and preview leaves team empty');
  ok((await get('/api/spotlight')).wallet === (await get('/api/rank?goal=bring_back')).rows[0].wallet,'spotlight tracks actual results');
  ok((await get('/api/spotlight','team')) === null, 'no synthetic examples in team workspace');
  // ---- the moment: same wallet, two goals
  const back = await get('/api/rank?goal=bring_back&limit=5');
  const hero = back.rows[0];
  ok(hero && hero.status === 'eligible' && hero.rank === 1, `"Bring traders back" #1: ${hero?.label}`);
  ok(hero.reasons.some((r) => /45 days ago/.test(r)) && hero.reasons.some((r) => /2 days ago/.test(r)), '  its reasons give the fill 45 days ago and the activity 2 days ago');
  const ev = await get('/api/wallet?id=' + encodeURIComponent(hero.wallet));
  const ft = ev.standing.find((s) => s.goal === 'first_trade');
  ok(ft.status === 'excluded' && /already trades/.test(ft.reasons[0]), '  the same wallet is excluded from "First trade" (already a user)');
  ok(ev.events.length >= 2 && ev.coverage.length === 1, '  its card shows dated events and the coverage window');
  ok(ev.standing.every((s) => s.rule), '  every goal on the card states its rule');

  const first = await get('/api/rank?goal=first_trade&limit=200&all=1');
  ok(first.rows.filter((r) => r.chain !== 'evm').every((r) => r.status === 'unknown'), 'SOL and BTC wallets are "unknown" for first trade, never "no fill"');
  ok(first.counts.eligible > 0 && first.rows.filter((r) => r.status === 'eligible').every((r) => r.chain === 'evm'), 'first-trade candidates are covered EVM wallets');
  const active = await get('/api/rank?goal=active&limit=200');
  ok(active.rows.some((r) => r.reasons.some((x) => /Slowing down/.test(x))), 'active traders view flags someone slowing down');

  // ---- groups are views over the same records
  const gs = await get('/api/groups');
  ok(gs.length === 5 && gs.find((g) => g.id === 'protocols').count === 50, 'five starting groups; Other protocols has 50');
  const aave = await get('/api/group?id=protocols&protocol=Aave&goal=first_trade');
  ok(aave.rows.length === 5, 'protocol filter: Aave shows its 5 wallets');

  // ---- weights preview vs saved; saved after restart
  const pv = await get('/api/rank?goal=first_trade&limit=5&weights=' + encodeURIComponent(JSON.stringify({ activity: 0, recency: 0, size: 1 })));
  const saved = await get('/api/rank?goal=first_trade&limit=5');
  ok(pv.rows[0].wallet !== saved.rows[0].wallet || pv.rows[1].wallet !== saved.rows[1].wallet, 'changing weights changes the ranking in preview');
  await post('/api/settings', { key: 'goal:first_trade:weights', value: { activity: 0, recency: 0, size: 1 } });
  await post('/api/settings', { key: 'groups:pinned', value: ['btc_holders'] });

  // ---- stage and PIC show everywhere
  const key = 'w:' + hero.wallet;
  await post('/api/person', { key, action: 'pic', value: 'Sam' });
  await post('/api/person', { key, action: 'stage', value: 'contacted' });
  const inRank = (await get('/api/rank?goal=bring_back&limit=5')).rows.find((r) => r.wallet === hero.wallet);
  const inGroup = (await get('/api/group?id=protocols&goal=bring_back')).rows.find((r) => r.wallet === hero.wallet);
  ok(inRank.person.pic === 'Sam' && inGroup.person.pic === 'Sam', 'PIC set on the card shows in the goal list and the group');
  ok(inRank.person.stage === 'contacted' && inGroup.person.stage === 'contacted', 'stage set once shows in every view');

  // ---- an imported first fill moves a wallet out of acquisition
  const cand = first.rows.find((r) => r.status === 'eligible');
  const csv = `wallet,venue,kind,asset,usd,at\n${cand.wallet.split(':')[1]},hyperliquid,fill,HYPE,25000,${new Date(Date.now() - 864e5).toISOString()}`;
  const pre = await post('/api/events', { action: 'preview', csv });
  ok(pre.count === 1 && pre.problems.length === 0, 'event file preview: 1 row, no problems, nothing written');
  const imp = await post('/api/events', { action: 'import', csv });
  ok(imp.written === 1, 'event import writes the fill');
  const after = (await get('/api/rank?goal=first_trade&limit=200&all=1')).rows.find((r) => r.wallet === cand.wallet);
  ok(after.status === 'excluded', `the imported first fill removes ${cand.label} from "First trade"`);
  const act2 = (await get('/api/rank?goal=active&limit=200')).rows.find((r) => r.wallet === cand.wallet);
  ok(act2 && act2.status === 'eligible', '  and it now appears in "Active HYPE traders"');
  ok((await post('/api/events', { action: 'import', csv })).written === 0, 'importing the same file again adds nothing');
  const bad = await post('/api/events', { action: 'preview', csv: 'wallet,venue,at\nnot-a-wallet,aave,2026-01-01' });
  ok(bad.count === 0 && bad.problems.length === 1, 'bad rows are reported, not imported');

  // ---- team workspace stays separate
  await post('/api/events', { action: 'import', csv }, 'team');
  ok((await get('/api/workspaces')).find((w) => w.id === 'demo').wallets === 70, 'importing into the team workspace never touches the demo');

  ok((await get('/api/groups','team')).find(g=>g.id==='fills').count===1,'CSV import changes team group membership');
  const tracked = await get('/api/wallet?id='+encodeURIComponent(hero.wallet),'lending');
  ok(!tracked.pic && !tracked.stage, 'assignments stay in their own workspace');
  // ---- restart: settings survive
  srv.kill(); await new Promise((r) => setTimeout(r, 500)); srv = await start();
  ok((await get('/api/goals'))[0].weights.size === 1, 'saved weights survive a restart');
  ok((await get('/api/groups'))[0].id === 'btc_holders', 'pinned group stays first after a restart');
  ok((await get('/api/workspaces')).find((w) => w.id === 'demo').wallets === 70, 'restart does not reload or duplicate the example');
} finally { srv.kill(); }

// ---- connector failure modes, with a fake Hyperliquid (no network)
const res = (status, body) => ({ ok: status === 200, status, json: async () => body });
const fakeFill = (t, tid) => ({ coin: 'HYPE', px: '30', sz: '10', side: 'B', time: t, dir: 'Open Long', hash: '0xh' + tid, tid });
const db = await openDb({ dir: path.join(dir, 'conn') });
await db.exec(fs.readFileSync(new URL('../../references/schema.sql', import.meta.url), 'utf8'));
const now = Date.now(), A = '0x' + '1'.repeat(40), B = '0x' + '2'.repeat(40);
const fetchOk = async (_u, o) => { const b = JSON.parse(o.body); return res(200, b.user === A ? [fakeFill(now - 3 * 864e5, 1), fakeFill(now - 864e5, 2)] : []); };
const r1 = await hl.importFills(db, [A], { fetchImpl: fetchOk, now });
ok(r1.written === 2 && r1.failed === 0, 'connector imports fills with stable ids');
ok((await hl.importFills(db, [A], { fetchImpl: fetchOk, now })).written === 0, 'repeat sync adds nothing');
const fetch429 = async () => res(429, {});
const r2 = await hl.importFills(db, [B], { fetchImpl: fetch429, now });
ok(r2.failed === 1 && r2.written === 0, 'rate limit: reported as failed after bounded retries, nothing invented');
const partial = async (_u, o) => (JSON.parse(o.body).user === A ? fetchOk(_u, o) : res(500, {}));
const r3 = await hl.importFills(db, [A, B], { fetchImpl: partial, now });
ok(r3.failed === 1 && r3.results.find((r) => r.address === A).fills === 2, 'partial failure: the good address still syncs');
const { rows: [run] } = await db.query("select last_success, error from oslo.connector_runs where connector = 'hyperliquid'");
ok(run.last_success && /failed/.test(run.error), 'connector run records last success and the error');
ok((await hl.preview(['solana-address'], { fetchImpl: fetchOk }))[0].error, 'non-EVM address is refused with a reason');
await db.close();

fs.rmSync(dir, { recursive: true, force: true });
console.log(failures ? `\n${failures} check(s) failed.` : '\nAll Hyperliquid showcase checks passed.');
process.exit(failures ? 1 : 0);
