// Fill Oslo with made-up sample data so you can see every widget working before connecting real sources.
// Every name and handle starts with "sample_". Remove it all with: npm run sample -- --remove
import { openDb } from '../lib/db.mjs';
import { WS } from '../lib/env.mjs';
import { loadConfig } from '../lib/config.mjs';

const db = await openDb();
const cfg = loadConfig();
const q = (s, p) => db.query(s, p);

if (process.argv.includes('--remove')) {
  const { rows } = await q(`select id from oslo.wallets where label = 'sample'`);
  const ids = rows.map(r => r.id);
  for (const t of ['activity_current', 'holdings', 'positions', 'routes', 'fit']) await q(`delete from oslo.${t} where wallet_id = any($1)`, [ids]);
  await q(`delete from oslo.wallets where label = 'sample'`);
  await q(`delete from oslo.contacts where workspace_id = $1 and added_from = 'sample'`, [WS]);
  await q(`delete from oslo.stage_events where workspace_id = $1 and by = 'sample'`, [WS]);
  await q(`delete from oslo.x_followers where workspace_id = $1 and handle like 'sample\\_%'`, [WS]);
  await q(`delete from oslo.mentions where workspace_id = $1 and handle like 'sample\\_%'`, [WS]);
  await q(`delete from oslo.source_runs where source like 'sample %'`);
  console.log(`Removed sample data (${ids.length} wallets).`);
  await db.close(); process.exit(0);
}

let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = a => a[Math.floor(rnd() * a.length)];
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const sol = () => Array.from({ length: 44 }, () => pick(B58)).join('');
const evm = () => '0x' + Array.from({ length: 40 }, () => pick('0123456789abcdef')).join('');
const NAMES = ['maya', 'ravi', 'jun', 'lena', 'omar', 'tess', 'kofi', 'ines', 'arlo', 'nadia', 'theo', 'priya', 'sven', 'yara', 'cole', 'mira',
  'dax', 'esme', 'luca', 'noor', 'ivo', 'zara', 'remy', 'ana', 'bo', 'cleo', 'eli', 'fern', 'gus', 'hana', 'ike', 'juno', 'kai_r', 'lior', 'mo', 'nell'];
const assets = (cfg.assets || ['SOL', 'BTC', 'ETH']).map(String);
const venues = (cfg.venues || ['venue A']).map(String);
const kind = (cfg.triggers || [])[0]?.kind || 'option';
const team = cfg.team.length ? cfg.team : ['Alex', 'Sam'];
const stages = cfg.stages.filter(s => s !== 'excluded');

const people = NAMES.map((n, i) => ({ h: 'sample_' + n, name: n.replace('_r', '').replace(/^./, c => c.toUpperCase()) + ' (sample)', w: i % 3 ? `solana:${sol()}` : `evm:${evm()}`, i }));
for (const p of people) {
  const [chain, address] = p.w.split(':');
  await q(`insert into oslo.wallets (id, chain, address, label) values ($1,$2,$3,'sample') on conflict do nothing`, [p.w, chain, address]);
  for (const a of assets.slice(0, 1 + (p.i % assets.length))) {
    const usd = Math.round(2000 + rnd() * rnd() * 400000);
    await q(`insert into oslo.holdings (wallet_id, asset, amount, usd, source) values ($1,$2,$3,$4,'sample') on conflict (wallet_id, asset) do update set usd = excluded.usd`, [p.w, a, usd / 100, usd]);
  }
  if (p.i % 4 !== 3) {                                   // three in four have traded
    const v = pick(venues), at = new Date(Date.now() - rnd() * 20 * 864e5);
    for (const [metric, value] of [['notional_usd', Math.round(5000 + rnd() * 300000)], ['sells', p.i % 2 ? 1 : 0], ['tenor_days', Math.round(3 + rnd() * 25)]])
      await q(`insert into oslo.activity_current (venue, wallet_id, metric, value, observed_at, source) values ($1,$2,$3,$4,$5,'sample') on conflict do nothing`, [v, p.w, metric, value, at]);
    if (p.i % 3 === 0) await q(`insert into oslo.positions (venue, wallet_id, asset, kind, ends_at, notional_usd, side, observed_at) values ($1,$2,$3,$4,$5,$6,'sell',now()) on conflict do nothing`,
      [v, p.w, pick(assets), kind, new Date(Date.now() + (1 + rnd() * 6) * 864e5), Math.round(20000 + rnd() * 200000)]);
  }
  if (p.i < 24) await q(`insert into oslo.routes (wallet_id, kind, value, source, status) values ($1,'x',$2,'sample',$3) on conflict do nothing`, [p.w, p.h, p.i % 5 === 0 ? 'unverified' : 'matched']);
}
// 12 contacts across stages; a few moved this week.
for (const p of people.slice(0, 12)) {
  const stage = stages[p.i % stages.length];
  await q(`insert into oslo.contacts (workspace_id, id, name, x_handle, wallets, stage, pic, tags, added_from) values ($1,$2,$3,$4,$5,$6,$7,$8,'sample') on conflict do nothing`,
    [WS, 'x-' + p.h, p.name, p.h, [p.w], stage, p.i % 3 ? team[p.i % team.length] : null, [pick(['trader', 'kol', 'desk', 'community'])]]);
  await q(`insert into oslo.stage_events (workspace_id, contact_id, from_stage, to_stage, by, at) values ($1,$2,null,'prospect','sample', now() - interval '20 days')`, [WS, 'x-' + p.h]);
  if (stage !== 'prospect') await q(`insert into oslo.stage_events (workspace_id, contact_id, from_stage, to_stage, by, at) values ($1,$2,'prospect',$3,'sample', now() - make_interval(days => $4))`, [WS, 'x-' + p.h, stage, p.i % 9]);
}
// Followers: 30, a few new this week, one left.
for (const p of people.slice(4, 34)) await q(`insert into oslo.x_followers (workspace_id, handle, name, followers, first_seen, gone_at) values ($1,$2,$3,$4, now() - make_interval(days => $5), $6) on conflict do nothing`,
  [WS, p.h, p.name, Math.round(100 + rnd() * 20000), p.i % 6 === 0 ? 2 : 10 + p.i, p.i === 33 ? new Date(Date.now() - 2 * 864e5) : null]);
const POSTS = ['Been using this for weekly calls on my SOL, the expiry flow is clean.', 'Thread: how covered calls work, and what you give up (the upside above the strike).',
  'New team member announced today, strong security background.', 'Podcast this week with the founders on onchain options.', 'Anyone compared premiums across venues this week?',
  'The UI got a lot faster since the last update.', 'Wrote up my first month selling calls, the good and the bad.', 'Is there a way to roll a position before expiry?'];
for (const [i, t] of POSTS.entries()) { const p = people[(i * 5 + 2) % people.length];
  await q(`insert into oslo.mentions (workspace_id, id, handle, name, text, likes, views, url, posted_at) values ($1,$2,$3,$4,$5,$6,$7,$8, now() - make_interval(hours => $9)) on conflict do nothing`,
    [WS, 'sample-' + i, p.h, p.name, t, Math.round(rnd() * 60), Math.round(200 + rnd() * 3000), 'https://x.com/', 6 + i * 20]); }
await q(`insert into oslo.source_runs (source, last_success, rows) values ('sample venue indexer', now() - interval '2 hours', $1), ('sample holdings', now() - interval '30 hours', $1)
  on conflict (source) do update set last_success = excluded.last_success`, [people.length]);
console.log(`Sample data added: ${people.length} wallets, 12 contacts, 30 followers, ${POSTS.length} mentions. Now run: npm run score`);
await db.close();
