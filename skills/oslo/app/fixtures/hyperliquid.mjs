// Hyperliquid · Illustrative demo · Synthetic data.
// 70 distinct synthetic wallets in five starting groups, with events relative to today so the goals stay meaningful.
// Deterministic: the same wallets, groups and stories every time. Hyperliquid does not use, sponsor or endorse Oslo.

const DAY = 864e5;
const PRICES = { HYPE: 30, ETH: 3500, SOL: 180, BTC: 95000 };          // illustrative prices for the example only
const EVM_PROTOCOLS = ['Aave', 'Uniswap', 'Lido', 'GMX', 'Pendle', 'Ethena'];
const SOL_PROTOCOLS = ['Jupiter', 'Raydium', 'Kamino', 'Drift'];
const KIND = { Aave: 'deposit', Uniswap: 'swap', Lido: 'stake', GMX: 'perp trade', Pendle: 'yield trade', Ethena: 'mint', Jupiter: 'swap', Raydium: 'swap', Kamino: 'deposit', Drift: 'perp trade' };

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function buildHyperliquidExample(now = Date.now()) {
  const r = rng(70);                                   // fresh seed each call: same wallets every time
  const pick = (a) => a[Math.floor(r() * a.length)];
  const hex = (n) => Array.from({ length: n }, () => pick('0123456789abcdef')).join('');
  const b58 = (n) => Array.from({ length: n }, () => pick('123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz')).join('');
  const bech = (n) => Array.from({ length: n }, () => pick('qpzry9x8gf2tvdw0s3jn54khce6mua7l')).join('');
  const wallets = [], events = [], holdings = [], coverage = [];
  let n = 0, ev = 0;
  const wallet = (chain, label, group, extra = {}) => {
    n++;
    const address = chain === 'evm' ? '0x' + hex(40) : chain === 'solana' ? b58(44) : 'bc1q' + bech(38);
    const w = { id: `${chain}:${address}`, chain, address, label: `${label}`, group, ...extra };
    wallets.push(w);
    if (chain === 'evm') coverage.push({ venue: 'hyperliquid', wallet_id: w.id, from: now - 180 * DAY, to: now, source: 'fixture' });
    return w;
  };
  const event = (w, venue, kind, asset, usd, daysAgo) =>
    events.push({ event_id: `fixture:${++ev}`, wallet_id: w.id, venue, kind, asset, usd: Math.round(usd), at: new Date(now - daysAgo * DAY - Math.floor(r() * 6) * 3600e3), source: 'fixture' });
  const hold = (w, asset, amount) => holdings.push({ wallet_id: w.id, asset, amount, usd: Math.round(amount * PRICES[asset]), source: 'fixture' });

  // 1. Top HYPE traders: heavy, recent HYPE fills. #5 is slowing down (last fill 19 days ago): a retention signal.
  for (let i = 1; i <= 5; i++) {
    const w = wallet('evm', `HYPE trader ${i}`, 'top_hype');
    const last = i === 5 ? 19 : i - 1;
    const base = 2_400_000 / i;
    for (let k = 0; k < 6; k++) event(w, 'hyperliquid', 'fill', 'HYPE', base / 6 * (0.7 + r() * 0.6), last + k * 4);
    event(w, 'hyperliquid', 'fill', 'BTC', base / 10, last + 2);
    hold(w, 'ETH', 8 + r() * 40);
  }
  // 2. ETH holders: big native ETH, mostly no Hyperliquid history. #1–#3 swapped recently (first-trade candidates);
  //    #4 is idle (not eligible anywhere); #5 traded Hyperliquid 60 days ago and is active elsewhere (bring back).
  for (let i = 1; i <= 5; i++) {
    const w = wallet('evm', `ETH holder ${i}`, 'eth_holders');
    hold(w, 'ETH', [620, 410, 260, 180, 95][i - 1]);
    if (i <= 3) event(w, 'Uniswap', 'swap', 'ETH', 40_000 / i, 1 + i * 2);
    if (i === 5) { event(w, 'hyperliquid', 'fill', 'ETH', 85_000, 60); event(w, 'Lido', 'stake', 'ETH', 120_000, 4); }
  }
  // 3. SOL holders and 4. BTC holders: Hyperliquid accounts are EVM addresses, so Oslo can't check these wallets
  //    there: their first-trade status is "Unknown", never "no fill".
  for (let i = 1; i <= 5; i++) {
    const w = wallet('solana', `SOL holder ${i}`, 'sol_holders');
    hold(w, 'SOL', [52_000, 31_000, 18_000, 9_500, 4_200][i - 1]);
    if (i <= 4) event(w, 'Jupiter', 'swap', 'SOL', 60_000 / i, i * 3);
  }
  for (let i = 1; i <= 5; i++) {
    const w = wallet('bitcoin', `BTC holder ${i}`, 'btc_holders');
    hold(w, 'BTC', [140, 85, 42, 19, 7.5][i - 1]);
  }
  // 5. Other protocols: five active wallets from each of 10 example protocols (synthetic activity).
  //    EVM #1 traded Hyperliquid 45 days ago and used the protocol 2 days ago: the "bring traders back" story.
  //    EVM #2 is an active Hyperliquid trader. The rest have never traded there (first trade).
  for (const p of [...EVM_PROTOCOLS, ...SOL_PROTOCOLS]) {
    const evm = EVM_PROTOCOLS.includes(p);
    for (let i = 1; i <= 5; i++) {
      const w = wallet(evm ? 'evm' : 'solana', `${p} user ${i}`, 'protocols', { protocol: p });
      const size = (6 - i) * (20_000 + r() * 30_000);
      event(w, p, KIND[p], evm ? 'ETH' : 'SOL', size, i === 1 ? 2 : 1 + Math.floor(r() * 20));
      if (evm && i === 1) event(w, 'hyperliquid', 'fill', 'HYPE', 150_000 + r() * 80_000, 45);
      if (evm && i === 2) { event(w, 'hyperliquid', 'fill', 'ETH', 60_000, 5); event(w, 'hyperliquid', 'fill', 'HYPE', 40_000, 9); }
      hold(w, evm ? 'ETH' : 'SOL', evm ? 5 + r() * 60 : 300 + r() * 4000);
    }
  }
  return { wallets, events, holdings, coverage, prices: PRICES };
}

// Same 70 identities and outside activity. Only this product records deposits and loans.
export function buildLendingExample(now = Date.now()) {
  const x = buildHyperliquidExample(now);
  x.coverage.forEach(c => { c.venue = 'example-lend'; });
  x.wallets.filter(w => w.chain === 'evm').forEach((w, i) => {
    const add = (kind, days, usd) => x.events.push({
      event_id: `fixture:lend:${i}:${kind}`, wallet_id: w.id, venue: 'example-lend',
      kind, asset: 'USDC', usd, at: new Date(now - days * DAY), source: 'fixture'
    });
    if (i % 3 === 0 || w.label.endsWith('user 1')) add('deposit', i % 2 ? 6 : 45, 250000 - i * 4800);
    if (i % 4 === 0) add('borrow', i % 19 + 1, 84000 - i * 1800);
  });
  return x;
}

export async function loadHyperliquidExample(db, now = Date.now(), lending = false) {
  const x = lending ? buildLendingExample(now) : buildHyperliquidExample(now);
  for (const w of x.wallets) {
    await db.query(`insert into oslo.wallets (id, chain, address, label) values ($1,$2,$3,$4) on conflict (id) do update set label = excluded.label`,
      [w.id, w.chain, w.address, w.label]);
    await db.query(`insert into oslo.routes (wallet_id, kind, value, source, status) values ($1,'label',$2,'fixture','verified') on conflict do nothing`,
      [w.id, `group:${w.group}${w.protocol ? ':' + w.protocol : ''}`]);
  }
  for (const e of x.events)
    await db.query(`insert into oslo.events (event_id, wallet_id, venue, kind, asset, usd, at, source) values ($1,$2,$3,$4,$5,$6,$7,$8)
      on conflict (event_id) do update set at = excluded.at, usd = excluded.usd`, [e.event_id, e.wallet_id, e.venue, e.kind, e.asset, e.usd, e.at, e.source]);
  for (const h of x.holdings)
    await db.query(`insert into oslo.holdings (wallet_id, asset, amount, usd, source) values ($1,$2,$3,$4,$5)
      on conflict (wallet_id, asset) do update set amount = excluded.amount, usd = excluded.usd, observed_at = now()`, [h.wallet_id, h.asset, h.amount, h.usd, h.source]);
  for (const c of x.coverage)
    await db.query(`insert into oslo.coverage (venue, wallet_id, checked_from, checked_to, source) values ($1,$2,$3,$4,$5)
      on conflict (venue, wallet_id) do update set checked_from = excluded.checked_from, checked_to = excluded.checked_to`,
      [c.venue, c.wallet_id, new Date(c.from), new Date(c.to), c.source]);
  await db.query(`insert into oslo.source_runs (source, last_success, rows) values ($2, now(), $1)
    on conflict (source) do update set last_success = now(), rows = excluded.rows`, [x.events.length, lending ? 'Lending example (synthetic)' : 'Hyperliquid example (synthetic)']);
  return { wallets: x.wallets.length, events: x.events.length };
}
