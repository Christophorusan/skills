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
  company: ['company', 'organization', 'organisation', 'business', 'account'],
  source: ['source', 'lead source', 'acquisition source', 'utm source', 'found us via', 'how they found us'],
  last: ['last activity', 'last_activity', 'last contacted', 'last contact', 'last order', 'last seen'],
  optout: ['do not contact', 'do_not_contact', 'dnc', 'opted out', 'opt out', 'opt-out', 'unsubscribed', 'suppressed', 'suppression'],
};
// Do-not-contact must be unambiguous: anything else stops the import rather than guessing permission.
const YES = new Set(['yes', 'y', 'true', '1', 'x', 'dnc', 'opted out', 'unsubscribed', 'suppressed']);
const NO = new Set(['', 'no', 'n', 'false', '0']);
const OPTOUT_STAGES = new Set(['excluded', 'do_not_contact', 'dnc', 'opted_out', 'opt_out', 'unsubscribed', 'suppressed']);
const OPTOUT_NOTE = /\b(do not|don'?t|never|not to be|asked not to|no longer wants? to be) (contact|email|message|dm|reach)|\bunsubscribe|\bopt(ed)?[ -]?out\b|\bdo[ -]not[ -]contact\b/i;
export function readContacts(text, cfg) {
  const raw = parseCsv(text);
  if (!raw.length) return { raw, rows: [], map: {}, unused: [], problems: ['No contact rows found.'] };
  const cols = Object.keys(raw[0]);
  const map = Object.fromEntries(Object.entries(ALIASES).map(([k, names]) => [k, cols.find(c => names.includes(c))]));
  const unused = cols.filter(c => !Object.values(map).includes(c));
  const problems = [], blocking = [];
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
    const stageOptOut = stage && OPTOUT_STAGES.has(stage);
    if (stage && !cfg.stages.includes(stage) && !stageOptOut) { problems.push(`row ${i + 2}: stage "${get('stage')}" is not one of ${cfg.stages.join(', ')}; left as prospect`); stage = null; }
    if (stageOptOut && !cfg.stages.includes(stage)) stage = cfg.stages.includes('excluded') ? 'excluded' : null;
    const pic = get('pic') || null;
    if (pic && cfg.team.length && !cfg.team.includes(pic)) problems.push(`row ${i + 2}: owner "${pic}" isn't on the team yet (${cfg.team.join(', ')}). Imported as a label; invite them to assign follow-ups.`);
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
    const dnc = get('optout').trim().toLowerCase();
    let opted_out = false;
    if (YES.has(dnc)) opted_out = true;
    else if (!NO.has(dnc)) blocking.push(`row ${i + 2}: do-not-contact value "${get('optout')}" isn't yes or no. Fix it before importing.`);
    // Permission written somewhere else still counts. When in doubt, don't contact.
    if (!opted_out && stageOptOut) { opted_out = true; problems.push(`row ${i + 2}: stage "${get('stage')}" means do not contact. Marked as opted out.`); }
    if (!opted_out && OPTOUT_NOTE.test(get('notes'))) { opted_out = true; problems.push(`row ${i + 2}: notes say not to contact them. Marked as opted out.`); }
    const lastRaw = get('last').trim(), last = lastRaw ? new Date(lastRaw) : null;
    if (lastRaw && !Number.isFinite(last.getTime())) problems.push(`row ${i + 2}: last activity "${lastRaw}" isn't a date, skipped`);
    return { company: get('company').trim() || null, source: get('source').trim().toLowerCase() || null,
      last_activity_at: last && Number.isFinite(last.getTime()) ? last.toISOString() : null, opted_out,
      name: get('name') || null, x, telegram: get('telegram').replace(/^@?/, '@').replace(/^@$/, '') || null,
      email: ids.some(id => id.startsWith('email:')) ? email : null, phone: ids.some(id => id.startsWith('phone:')) ? phone : null,
      wallets: [...wallets.filter(Boolean), ...ids], stage, pic, tags: get('tags').split(/[;|]/).map(s => s.trim()).filter(Boolean), notes: get('notes') || null };
  }).filter(r => { if (!r.x && !r.wallets.length && !r.name && !r.telegram) return false; return true; });

  return { raw, rows, map, unused, problems, blocking };
}

// The browser import is additive. Do not overwrite an existing contact or
// silently link two identities just because a CSV contains a shared handle.
const identity = r => [
  r.x && 'x:' + r.x.toLowerCase(), r.telegram && 'tg:' + r.telegram.replace(/^@/, '').toLowerCase(),
  ...r.wallets.map(w => 'wallet:' + w),
  !r.x && !r.wallets.length && !r.telegram && r.name && 'name:' + r.name.toLowerCase()
].filter(Boolean);

export async function importContacts(db, cfg, csv, write = false) {
  const { raw, rows, map, unused, problems, blocking } = readContacts(csv, cfg);
  if (write && blocking.length) throw Object.assign(new Error(blocking[0]), { status: 400 });
  // Owner names are labels from the file, not accounts: list the ones that match nobody on the team.
  const owners = [...new Set(rows.map(r => r.pic).filter(Boolean))];
  const unmatchedOwners = owners.filter(o => !cfg.team.includes(o));
  if (!rows.length && raw.length) problems.push('Use a Name, Email, Phone, X, Telegram or Wallet column.');
  const run = async client => {
    if (write && db.kind === 'postgres') await client.query("select pg_advisory_xact_lock(hashtext($1))", ['oslo:contacts:' + WS]);
    const { rows: saved } = await client.query(
      'select id, opted_out, name, x_handle as x, telegram, email, wallets from oslo.contacts where workspace_id = $1', [WS]);
    const seen = new Set(saved.flatMap(identity));
    const owner = new Map(saved.flatMap(c => identity(c).map(k => [k, c])));
    const optOuts = new Set();
    const fresh = rows.filter(row => {
      const keys = identity(row);
      // A later opt-out always wins over an earlier import; nothing else about an existing contact changes.
      const existing = keys.map(k => owner.get(k)).find(Boolean);
      if (existing && row.opted_out && !existing.opted_out) optOuts.add(existing.id);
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
      await client.query(`insert into oslo.contacts (workspace_id, id, name, x_handle, telegram, email, phone, wallets, stage, pic, tags, notes, added_from, company, source, last_activity_at, opted_out)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'import',$13,$14,$15,$16)`,
        [WS, id, r.name || r.telegram || r.email, r.x, r.telegram, r.email, r.phone, [...new Set(r.wallets)], stage, r.pic, r.tags, r.notes, r.company, r.source, r.last_activity_at, r.opted_out]);
      await client.query("insert into oslo.stage_events (workspace_id, contact_id, from_stage, to_stage, by) values ($1,$2,null,$3,'import')", [WS, id, stage]);
    }
    if (write) for (const id of optOuts) await client.query('update oslo.contacts set opted_out = true where workspace_id = $1 and id = $2', [WS, id]);
    if (write && fresh.length) await client.query(`insert into oslo.source_runs (source, last_success, rows)
      values ('contacts import', now(), $1) on conflict (source) do update set last_success = now(), rows = excluded.rows`, [fresh.length]);
    return { total: raw.length, matched: Object.values(map).filter(Boolean), unused, problems: problems.slice(0, 12),
      invalid: raw.length - rows.length, duplicates: rows.length - fresh.length, count: fresh.length,
      preview: fresh.slice(0, 5), written: write ? fresh.length : 0, blocking, unmatchedOwners,
      optOuts: optOuts.size, optedOut: fresh.filter(r => r.opted_out).length };
  };
  return write ? db.transaction(run) : run(db);
}
