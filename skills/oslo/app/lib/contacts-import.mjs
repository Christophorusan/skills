import { WS } from './env.mjs';
import { randomUUID } from 'node:crypto';
import { parseCsv } from './csv.mjs';
import { customerId, handleOf, walletId } from './people.mjs';

const ALIASES = {
  name: ['name', 'full name', 'display name', 'contact'],
  email: ['email', 'e-mail', 'email address', 'customer email'],
  phone: ['phone', 'phone number', 'mobile', 'tel'],
  customer: ['customer id', 'customer_id', 'customer'],
  x: ['x', 'twitter', 'x handle', 'x_handle', 'handle', 'twitter handle'],
  telegram: ['telegram', 'tg', 'telegram handle'],
  wallets: ['wallets', 'wallet', 'address', 'addresses', 'wallet address'],
  stage: ['stage', 'status'],
  pic: ['pic', 'owner', 'assigned to', 'person in charge'],
  tags: ['tags', 'tag', 'type', 'category', 'channel'],
  notes: ['notes', 'note', 'comments'],
};
export function readContacts(text, cfg) {
  const raw = parseCsv(text);
  if (!raw.length) return { raw, rows: [], map: {}, unused: [], problems: ['No contact rows found.'] };
  const cols = Object.keys(raw[0]);
  const map = Object.fromEntries(Object.entries(ALIASES).map(([k, names]) => [k, cols.find(c => names.includes(c))]));
  const unused = cols.filter(c => !Object.values(map).includes(c));
  const problems = [];
  const rows = raw.map((r, i) => {
    const get = k => (map[k] ? r[map[k]] : '') || '';
    const walletsRaw = get('wallets').split(/[;\s|]+/).filter(Boolean);
    const wallets = walletsRaw.map(w => {
      const parts = w.split(':');
      if (parts.length === 1) return walletId(w);
      const id = parts.length === 2 && walletId(parts[1]);
      return id && id.startsWith(parts[0] + ':') ? id : null;
    });
    walletsRaw.forEach((w, j) => { if (!wallets[j]) problems.push(`row ${i + 2}: "${w}" is not a wallet address, skipped`); });
    let stage = get('stage').toLowerCase().replace(/\s+/g, '_') || null;
    if (stage && !cfg.stages.includes(stage)) { problems.push(`row ${i + 2}: stage "${get('stage')}" is not one of ${cfg.stages.join(', ')}; left as prospect`); stage = null; }
    const pic = get('pic') || null;
    if (pic && cfg.team.length && !cfg.team.includes(pic)) problems.push(`row ${i + 2}: PIC "${pic}" is not in the team list (${cfg.team.join(', ')})`);
    // Customers who aren't wallets: email, phone and a tool's customer id become stable ids for events.
    const email = get('email').trim().toLowerCase() || null, phone = get('phone').trim() || null;
    const ids = [];
    if (email) { const id = customerId({ email }); id ? ids.push(id) : problems.push(`row ${i + 2}: "${email}" is not an email address, skipped`); }
    if (phone) { const id = customerId({ phone }); id ? ids.push(id) : problems.push(`row ${i + 2}: "${phone}" is not a phone number, skipped`); }
    if (get('customer')) { const id = customerId({ id: get('customer') }); id ? ids.push(id) : problems.push(`row ${i + 2}: customer id "${get('customer')}" needs the form tool:id, for example square:C123; skipped`); }
    let x = handleOf(get('x'));
    if (x && !/^[a-z0-9_]{1,15}$/.test(x)) {
      problems.push(`Row ${i + 2} has an invalid X handle. Skipping that handle.`);
      x = null;
    }
    return { name: get('name') || null, x, telegram: get('telegram').replace(/^@?/, '@').replace(/^@$/, '') || null,
      email: ids.some(id => id.startsWith('email:')) ? email : null, phone: ids.some(id => id.startsWith('phone:')) ? phone : null,
      wallets: [...wallets.filter(Boolean), ...ids], stage, pic, tags: get('tags').split(/[;|]/).map(s => s.trim()).filter(Boolean), notes: get('notes') || null };
  }).filter(r => { if (!r.x && !r.wallets.length && !r.name && !r.telegram) return false; return true; });

  return { raw, rows, map, unused, problems };
}

// The browser import is additive. Do not overwrite an existing contact or
// silently link two identities just because a CSV contains a shared handle.
const identity = r => [
  r.x && 'x:' + r.x.toLowerCase(), r.telegram && 'tg:' + r.telegram.replace(/^@/, '').toLowerCase(),
  ...r.wallets.map(w => 'wallet:' + w),
  !r.x && !r.wallets.length && !r.telegram && r.name && 'name:' + r.name.toLowerCase()
].filter(Boolean);

export async function importContacts(db, cfg, csv, write = false) {
  const { raw, rows, map, unused, problems } = readContacts(csv, cfg);
  if (!rows.length && raw.length) problems.push('Use a Name, Email, Phone, X, Telegram or Wallet column.');
  const run = async client => {
    if (write && db.kind === 'postgres') await client.query("select pg_advisory_xact_lock(hashtext($1))", ['oslo:contacts:' + WS]);
    const { rows: saved } = await client.query(
      'select name, x_handle as x, telegram, email, wallets from oslo.contacts where workspace_id = $1', [WS]);
    const seen = new Set(saved.flatMap(identity));
    const fresh = rows.filter(row => {
      const keys = identity(row);
      if (!keys.length || keys.some(k => seen.has(k))) return false;
      keys.forEach(k => seen.add(k));
      return true;
    });
    if (write) for (const r of fresh) {
      for (const wallet of new Set(r.wallets)) {
        const [chain, ...rest] = wallet.split(':'), address = rest.join(':');
        await client.query('insert into oslo.wallets (id, chain, address) values ($1,$2,$3) on conflict do nothing', [wallet, chain, address]);
        if (r.x) await client.query(`insert into oslo.routes (wallet_id, kind, value, source, status)
          values ($1,'x',$2,'your import','matched') on conflict do nothing`, [wallet, r.x]);
      }
      const id = 'contact-' + randomUUID(), stage = r.stage || 'prospect';
      await client.query(`insert into oslo.contacts (workspace_id, id, name, x_handle, telegram, email, phone, wallets, stage, pic, tags, notes, added_from)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'import')`,
        [WS, id, r.name || r.telegram || r.email, r.x, r.telegram, r.email, r.phone, [...new Set(r.wallets)], stage, r.pic, r.tags, r.notes]);
      await client.query("insert into oslo.stage_events (workspace_id, contact_id, from_stage, to_stage, by) values ($1,$2,null,$3,'import')", [WS, id, stage]);
    }
    if (write && fresh.length) await client.query(`insert into oslo.source_runs (source, last_success, rows)
      values ('contacts import', now(), $1) on conflict (source) do update set last_success = now(), rows = excluded.rows`, [fresh.length]);
    return { total: raw.length, matched: Object.values(map).filter(Boolean), unused, problems: problems.slice(0, 12),
      invalid: raw.length - rows.length, duplicates: rows.length - fresh.length, count: fresh.length,
      preview: fresh.slice(0, 5), written: write ? fresh.length : 0 };
  };
  return write ? db.transaction(run) : run(db);
}
