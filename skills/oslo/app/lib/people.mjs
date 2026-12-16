// One contact format. Every widget that shows a person (a follower, someone who mentioned you,
// a wallet that's ready to trade, an imported contact) passes a reference here and gets back
// the same object: stage, PIC, wallet holdings and fit. The page draws all of them the same way.
//
// A reference is one of: { contact: '<id>' } | { x: '<handle>' } | { wallet: '<chain>:<address>' }

import { WS } from './env.mjs';

export const handleOf = h => (h || '').trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?(x|twitter)\.com\//i, '').split(/[/?]/)[0].toLowerCase() || null;

export function walletId(raw) {
  const a = (raw || '').trim();
  if (!a) return null;
  if (a.includes(':')) return a.toLowerCase().startsWith('0x') ? null : a;                 // already '<chain>:<address>'
  if (/^0x[0-9a-fA-F]{40}$/.test(a)) return `evm:${a.toLowerCase()}`;
  if (/^bc1[02-9ac-hj-np-z]{11,71}$/.test(a)) return `bitcoin:${a}`;   // bech32 (case-insensitive, stored lowercase)
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a)) return `solana:${a}`;
  return null;
}

// A customer who isn't a wallet: an email, a phone number or a tool's own customer id ('square:C123').
// The result is stored where wallet ids go, so one person can have both.
export function customerId({ email, phone, id } = {}) {
  if (email) { const e = String(email).trim().toLowerCase(); return /^[^\s@:]+@[^\s@:]+\.[^\s@:]+$/.test(e) ? 'email:' + e : null; }
  if (phone) { const d = String(phone).replace(/[^\d+]/g, ''); return /^\+?\d{7,15}$/.test(d) ? 'phone:' + d : null; }
  if (id) { const m = String(id).trim().match(/^([a-z][a-z0-9_-]{1,31}):([A-Za-z0-9_.@+-]{1,120})$/); return m && !/^0x/i.test(m[2]) ? `${m[1]}:${m[2]}` : null; }
  return null;
}
export const isCustomerId = id => /^(email|phone):/.test(id || '');

export async function resolvePeople(db, refs) {
  const { rows: contacts } = await db.query(
    'select * from oslo.contacts where workspace_id = $1', [WS]);
  const byId = new Map(contacts.map(c => [c.id, c]));
  const byX = new Map(contacts.filter(c => c.x_handle).map(c => [c.x_handle.toLowerCase(), c]));
  const byWallet = new Map();
  for (const c of contacts) for (const w of c.wallets || []) byWallet.set(w, c);

  // 1. Match each reference to a contact if there is one.
  const out = refs.map(r => {
    const x = handleOf(r.x);
    const c = (r.contact && byId.get(r.contact)) || (x && byX.get(x)) || (r.wallet && byWallet.get(r.wallet)) || null;
    return c
      ? { key: c.id, contactId: c.id, name: c.name, x: c.x_handle, telegram: c.telegram, email: c.email || null, phone: c.phone || null, company: c.company || null, source: c.source || null, optedOut: !!c.opted_out, wallets: c.wallets || [],
          stage: c.stage, pic: c.pic, tags: c.tags || [], optedOut: c.opted_out }
      : { key: x ? `x:${x}` : `w:${r.wallet}`, contactId: null, name: r.name || null, x, telegram: null,
          wallets: r.wallet ? [r.wallet] : [], stage: null, pic: null, tags: [] };
  });

  // 2. People who aren't contacts yet: find their wallets through identity routes (X handle -> wallet).
  const needX = [...new Set(out.filter(p => !p.contactId && p.x && !p.wallets.length).map(p => p.x))];
  if (needX.length) {
    const { rows } = await db.query(
      `select lower(value) as x, wallet_id from oslo.routes
        where kind = 'x' and status <> 'wrong' and lower(value) = any($1)`, [needX]);
    const m = new Map();
    for (const r of rows) m.set(r.x, [...(m.get(r.x) || []), r.wallet_id]);
    for (const p of out) if (!p.contactId && p.x && m.has(p.x)) p.wallets = m.get(p.x);
  }
  // ...and the other way: a wallet with a known X handle shows the handle, not the address.
  const needHandle = [...new Set(out.filter(p => !p.contactId && !p.x && p.wallets.length).map(p => p.wallets[0]))];
  if (needHandle.length) {
    const { rows } = await db.query(
      `select distinct on (wallet_id) wallet_id, lower(value) as x from oslo.routes
        where kind = 'x' and status = 'verified' and wallet_id = any($1) order by wallet_id, status = 'verified' desc`, [needHandle]);
    const m = new Map(rows.map(r => [r.wallet_id, r.x]));
    for (const p of out) if (!p.contactId && !p.x && m.has(p.wallets[0])) p.x = m.get(p.wallets[0]);
  }
  // Names for people who aren't contacts, from what Oslo has seen on X.
  const needName = [...new Set(out.filter(p => !p.name && p.x).map(p => p.x))];
  if (needName.length) {
    const { rows } = await db.query(
      `select handle, name from oslo.x_followers where workspace_id = $1 and handle = any($2) and name is not null
       union all select handle, name from oslo.mentions where workspace_id = $1 and handle = any($2) and name is not null`, [WS, needName]);
    const m = new Map(rows.map(r => [r.handle, r.name]));
    for (const p of out) if (!p.name && p.x && m.has(p.x)) p.name = m.get(p.x);
  }

  // Wallet labels (e.g. an exchange, a treasury, or 'ETH holder 3' in the example) name people Oslo doesn't know yet.
  const unnamed = [...new Set(out.filter(p => !p.name && p.wallets.length).map(p => p.wallets[0]))];
  if (unnamed.length) {
    const { rows } = await db.query('select id, label from oslo.wallets where id = any($1) and label is not null', [unnamed]);
    const m = new Map(rows.map(r => [r.id, r.label]));
    for (const p of out) if (!p.name && m.has(p.wallets[0])) p.name = m.get(p.wallets[0]);
  }

  // 3. Holdings and fit for every wallet involved.
  const wallets = [...new Set(out.flatMap(p => p.wallets))];
  const hold = new Map(), fit = new Map();
  if (wallets.length) {
    const h = await db.query(
      `select wallet_id, asset, usd from oslo.holdings where wallet_id = any($1) order by usd desc nulls last`, [wallets]);
    for (const r of h.rows) hold.set(r.wallet_id, [...(hold.get(r.wallet_id) || []), r]);
    const f = await db.query('select wallet_id, score, why from oslo.fit where wallet_id = any($1)', [wallets]);
    for (const r of f.rows) fit.set(r.wallet_id, r);
  }
  for (const p of out) {
    const rows = p.wallets.flatMap(w => hold.get(w) || []);
    const byAsset = {};
    for (const r of rows) byAsset[r.asset] = (byAsset[r.asset] || 0) + Number(r.usd || 0);
    const top = Object.entries(byAsset).sort((a, b) => b[1] - a[1]);
    p.holdingsUsd = rows.length && rows.every(r => r.usd != null) ? Math.round(top.reduce((s, [, v]) => s + v, 0)) : null;
    p.topAssets = top.slice(0, 3).map(([a]) => a);
    const best = p.wallets.map(w => fit.get(w)).filter(Boolean).sort((a, b) => b.score - a.score)[0];
    p.fit = best ? best.score : null;
    p.fitWhy = best ? best.why : null;
  }
  return out;
}

// Everything the contact card shows.
export async function personCard(db, key) {
  const ref = key.startsWith('x:') ? { x: key.slice(2) } : key.startsWith('w:') ? { wallet: key.slice(2) } : { contact: key };
  const [p] = await resolvePeople(db, [ref]);
  const w = p.wallets;
  const q = (sql, params) => db.query(sql, params).then(r => r.rows);
  const [holdings, fit, routes, positions, history, follower] = await Promise.all([
    w.length ? q('select wallet_id, asset, amount, usd, observed_at, source from oslo.holdings where wallet_id = any($1) order by usd desc nulls last', [w]) : [],
    w.length ? q('select * from oslo.fit where wallet_id = any($1) order by score desc', [w]) : [],
    w.length ? q('select wallet_id, kind, value, source, status from oslo.routes where wallet_id = any($1) order by kind', [w]) : [],
    w.length ? q('select venue, asset, kind, side, ends_at, notional_usd from oslo.positions where wallet_id = any($1) and ends_at > now() order by ends_at limit 10', [w]) : [],
    p.contactId ? q('select from_stage, to_stage, by, at from oslo.stage_events where workspace_id = $1 and contact_id = $2 order by at desc limit 20', [WS, p.contactId]) : [],
    p.x ? q('select first_seen, gone_at from oslo.x_followers where workspace_id = $1 and handle = $2', [WS, p.x]) : [],
  ]);
  let notes = null;
  if (p.contactId) notes = (await q('select notes from oslo.contacts where workspace_id = $1 and id = $2', [WS, p.contactId]))[0]?.notes;
  return { ...p, notes, holdings, fitRows: fit, routes, positions, history, follower: follower[0] || null };
}

// Turn a non-contact into a contact (or return the existing one).
export async function addContact(db, key, by, from) {
  const [p] = await resolvePeople(db, [key.startsWith('x:') ? { x: key.slice(2) } : key.startsWith('w:') ? { wallet: key.slice(2) } : { contact: key }]);
  if (p.contactId) return p.contactId;
  const id = p.x ? `x-${p.x}` : `w-${p.wallets[0]}`;   // full chain:address, never truncated
  await db.query(
    `insert into oslo.contacts (workspace_id, id, name, x_handle, wallets, stage, added_from)
     values ($1, $2, $3, $4, $5, 'prospect', $6) on conflict do nothing`,
    [WS, id, p.name || (p.x ? '@' + p.x : null), p.x, p.wallets, from || 'oslo']);
  await db.query('insert into oslo.stage_events (workspace_id, contact_id, from_stage, to_stage, by) values ($1,$2,null,$3,$4)',
    [WS, id, 'prospect', by || 'oslo']);
  return id;
}
