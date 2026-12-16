// The three things a business opens Oslo for, plus owning the data:
//   followUps()  who needs a follow-up, why, and the next step (rules, not guesses; every reason shows its evidence)
//   working()    leads -> conversations -> customers by source, with counts, timeframe and denominators
//   exportWorkspace() / restoreWorkspace()  everything in one JSON file; restore only into an empty workspace
//   loadSample() / removeSample()  a labelled example to try before using your own data
import fs from 'node:fs';
import { WS } from './env.mjs';

const TALKING = ['contacted', 'replied', 'in_conversation', 'in_talks', 'warmed', 'integrating', 'tasting_booked'];
// Stages that mean someone already uses or buys your product.
const CUSTOMER = ['customer', 'first_trade', 'recurring', 'onboarded', 'regular'];
// Only events for your own product count as buying. Activity on other venues (a trade on another exchange,
// a balance) is a signal about the person, never a purchase from you.
const OWN = /^(first_)?(order|booking|purchase|payment|sale|signup|subscription|deposit_to_us)/;
const ownOf = (ev, kind) => ev.filter(e => e.kind === kind || OWN.test(e.kind));
const nameOf = c => c.name || (c.x_handle ? '@' + c.x_handle : null) || (c.wallets?.[0] ? c.wallets[0].split(':').pop().replace(/^(.{6}).*(.{4})$/, '$1…$2') : 'Unnamed');
const DAY = 86400000;
const days = (a, b = Date.now()) => Math.max(0, Math.floor((b - new Date(a).getTime()) / DAY));
const label = s => String(s || '').replaceAll('_', ' ');
const since = n => n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`;
const money = v => { v = Number(v || 0); return !v ? '' : ' · ' + (v >= 1e9 ? '$' + (v / 1e9).toFixed(1) + 'B' : v >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M' : v >= 1e4 ? '$' + Math.round(v / 1e3) + 'k' : '$' + v.toFixed(2)); };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

async function ruleKind(db) { return (await db.query('select kind from oslo.first_use_rules where workspace_id = $1', [WS])).rows[0]?.kind || null; }
async function people(db) {
  const kind = await ruleKind(db);
  const { rows: contacts } = await db.query('select * from oslo.contacts where workspace_id = $1', [WS]);
  const ids = [...new Set(contacts.flatMap(c => c.wallets || []))];
  const { rows: events } = ids.length ? await db.query(
    'select event_id, wallet_id, kind, asset, usd, at, source from oslo.events where wallet_id = any($1) order by at desc', [ids]) : { rows: [] };
  const { rows: stages } = await db.query('select contact_id, from_stage, to_stage, by, at from oslo.stage_events where workspace_id = $1 order by at desc', [WS]);
  const byWallet = new Map();
  for (const e of events) (byWallet.get(e.wallet_id) || byWallet.set(e.wallet_id, []).get(e.wallet_id)).push(e);
  const byContact = new Map();
  for (const s of stages) (byContact.get(s.contact_id) || byContact.set(s.contact_id, []).get(s.contact_id)).push(s);
  return contacts.map(c => {
    const ev = (c.wallets || []).flatMap(w => byWallet.get(w) || []).sort((a, b) => new Date(b.at) - new Date(a.at));
    const st = (byContact.get(c.id) || []).filter(s => s.by !== 'import');
    const touches = [
      ev[0] && { at: ev[0].at, what: `${cap(label(ev[0].kind))}${ev[0].asset ? ' · ' + ev[0].asset : ''}${money(ev[0].usd)}`, source: ev[0].source },
      st[0] && { at: st[0].at, what: `Moved to ${label(st[0].to_stage)}${st[0].by ? ' by ' + st[0].by : ''}`, source: 'Oslo' },
      c.last_activity_at && { at: c.last_activity_at, what: 'Last activity in your import', source: 'your import' }
    ].filter(Boolean).sort((a, b) => new Date(b.at) - new Date(a.at));
    return { c, ev, own: ownOf(ev, kind), st, last: touches[0] || null };
  });
}

export async function followUps(db, { limit = 3 } = {}) {
  const items = [];
  for (const { c, ev, own, st, last } of await people(db)) {
    if (c.opted_out || c.stage === 'excluded') continue;
    const base = { key: c.id, contactId: c.id, name: nameOf(c), company: c.company, owner: c.pic, stage: c.stage, source: c.source || ev[ev.length - 1]?.source || null,
      email: c.email, lastAction: last, evidence: [...ev.slice(0, 4).map(e => ({ at: e.at, what: `${cap(label(e.kind))}${e.asset ? ' · ' + e.asset : ''}${money(e.usd)}`, source: e.source })),
        ...st.slice(0, 3).map(s => ({ at: s.at, what: `Stage ${label(s.from_stage || 'new')} → ${label(s.to_stage)}`, source: s.by || 'Oslo' }))]
        .sort((a, b) => new Date(b.at) - new Date(a.at)) };
    const quiet = last ? days(last.at) : null;
    if (own.length && !c.pic && days(own[0].at) <= 14)
      items.push({ ...base, priority: 1, age: days(own[0].at), reason: `New ${label(own[0].kind)} ${since(days(own[0].at))} and nobody owns this customer yet`, next: 'Assign an owner and say thanks', draft: 'thanks' });
    else if (TALKING.includes(c.stage) && quiet != null && quiet >= 7)
      items.push({ ...base, priority: 2, age: quiet, reason: `${cap(label(c.stage))}, nothing for ${quiet} days`, next: 'Send a short follow-up', draft: 'nudge' });
    else if (CUSTOMER.includes(c.stage) && own.length && days(own[0].at) >= 30)
      items.push({ ...base, priority: 3, age: days(own[0].at), reason: `${cap(label(c.stage))}, last ${label(own[0].kind)} ${days(own[0].at)} days ago`, next: 'Invite them back', draft: 'back' });
    else if (!CUSTOMER.includes(c.stage) && !TALKING.includes(c.stage) && c.stage !== 'excluded' && own.length)
      items.push({ ...base, priority: 4, age: days(own[0].at), reason: `Bought or signed up but still marked ${label(c.stage)}`, next: 'Move to customer and say thanks', draft: 'thanks' });
  }
  items.sort((a, b) => a.priority - b.priority || a.age - b.age);
  return { total: items.length, items: items.slice(0, limit), rules: [
    'New activity in the last 14 days with no owner',
    'In conversation (contacted, replied, in talks) with nothing for 7+ days',
    'Customer whose last order was 30+ days ago',
    'Prospect who already bought or signed up'], note: 'Only orders, bookings, payments, signups or the event you watch count, never activity elsewhere. People who opted out are never listed.' };
}

// Funnel by source. Leads are people added in the window (prospects, not people who were already customers).
// Conversations and customers count only among those leads, so every number has the same denominator.
export async function working(db, { window = 90 } = {}) {
  const since = window === 'all' ? new Date(0) : new Date(Date.now() - Number(window) * DAY);
  const all = await people(db);
  const groups = new Map();
  const g = k => groups.get(k) || groups.set(k, { source: k, leads: 0, conversations: 0, customers: 0, revenue: 0 }).get(k);
  let returning = 0, existing = 0;
  for (const { c, ev, own, st } of all) {
    const inWindow = new Date(c.created_at) >= since;
    const spent = own.filter(e => new Date(e.at) >= since).reduce((s, e) => s + Number(e.usd || 0), 0);
    const startedCustomer = st.length ? st[st.length - 1].from_stage === 'customer' : false;
    const wasCustomerAtImport = c.added_from === 'import' && CUSTOMER.includes(c.stage) && !st.some(s => CUSTOMER.includes(s.to_stage) && s.by !== 'import');
    if (!inWindow || wasCustomerAtImport || startedCustomer) {
      if (CUSTOMER.includes(c.stage) || own.length) { existing++; if (own.some(e => new Date(e.at) >= since)) returning++; }
      continue;
    }
    const row = g(c.source || ev[ev.length - 1]?.source?.replace('protocol webhook', 'sent to Oslo') || 'unknown');
    row.leads++;
    const bought = CUSTOMER.includes(c.stage) || own.length > 0;
    const talked = bought || TALKING.includes(c.stage) || st.some(s => TALKING.includes(s.to_stage));
    if (talked || bought) row.conversations++;
    if (bought) { row.customers++; row.revenue += spent; }
  }
  const rows = [...groups.values()].sort((a, b) => b.customers - a.customers || b.leads - a.leads);
  const total = rows.reduce((t, r) => ({ leads: t.leads + r.leads, conversations: t.conversations + r.conversations, customers: t.customers + r.customers, revenue: t.revenue + r.revenue }), { leads: 0, conversations: 0, customers: 0, revenue: 0 });
  return { window, since: since.toISOString(), until: new Date().toISOString(), rows, total, existing: { customers: existing, activeInWindow: returning },
    definitions: { leads: 'people added in this period who were not already customers',
      conversations: 'of those leads, people you contacted or who bought', customers: 'of those leads, people who bought from you or reached a customer stage (activity elsewhere does not count)',
      spent: 'orders and payments for your own product in this period' } };
}

// --- Own your data ---------------------------------------------------------------------------------------------
const TABLES = ['wallets', 'routes', 'contacts', 'stage_events', 'first_use_rules', 'events', 'new_users', 'coverage', 'connector_runs', 'source_runs', 'settings'];
const KEYS = { wallets: ['id'], routes: ['wallet_id', 'kind', 'value'], events: ['event_id'], connector_runs: ['connector'], source_runs: ['source'] };

export async function exportWorkspace(db, name) {
  const tables = {};
  for (const t of TABLES) tables[t] = (await db.query(`select * from oslo.${t}`)).rows;
  return { oslo_export: 1, exported_at: new Date().toISOString(), workspace: name || null,
    counts: Object.fromEntries(TABLES.map(t => [t, tables[t].length])), tables };
}

export async function restoreWorkspace(db, data) {
  if (data?.oslo_export !== 1 || typeof data.tables !== 'object') throw Object.assign(new Error('This is not an Oslo export file.'), { status: 400 });
  const n = async sql => (await db.query(sql)).rows[0].n;
  if (await n('select count(*)::int as n from oslo.contacts') || await n('select count(*)::int as n from oslo.events'))
    throw Object.assign(new Error('Restore only goes into an empty workspace, so nothing is overwritten. Start a fresh one first.'), { status: 409 });
  const restored = {};
  await db.transaction(async tx => {
    for (const t of TABLES) {
      const rows = Array.isArray(data.tables[t]) ? data.tables[t] : [];
      let count = 0;
      for (const r of rows) {
        const row = 'workspace_id' in r ? { ...r, workspace_id: WS } : { ...r };
        const cols = Object.keys(row).filter(k => /^[a-z_]+$/.test(k));
        const vals = cols.map(k => row[k] !== null && typeof row[k] === 'object' && !Array.isArray(row[k]) ? JSON.stringify(row[k]) : row[k]);
        const res = await tx.query(`insert into oslo.${t} (${cols.join(',')}) values (${cols.map((_, i) => '$' + (i + 1)).join(',')}) on conflict do nothing returning 1`, vals);
        count += res.rows.length;
      }
      restored[t] = count;
    }
  });
  return { restored };
}

// --- Sample data ------------------------------------------------------------------------------------------------
// A fictional coffee shop, tagged "sample" so it can be removed in one step. Never mixed silently with real data.
export async function loadSample(db, { importContacts, ingest, config, appDir }) {
  const csv = fs.readFileSync(new URL('../fixtures/coffee-shop/contacts.csv', import.meta.url), 'utf8');
  const res = await importContacts(db, config, csv, true);
  await db.query(`update oslo.contacts set tags = array_append(tags, 'sample') where workspace_id = $1 and notes like 'SAMPLE DATA%' and not ('sample' = any(tags))`, [WS]);
  const now = Date.now(), at = d => new Date(now - d * DAY).toISOString();
  await db.query(`update oslo.contacts set stage = 'in_conversation', last_activity_at = $2 where workspace_id = $1 and email = 'priya.raman@example.com'`, [WS, at(12)]);
  for (const [email, source, company] of [['leo.brandt@example.com', 'instagram', null], ['maya.okafor@example.com', 'walk-in', null],
    ['priya.raman@example.com', 'referral', 'Sample Studio Co'], ['tom.ellis@example.com', 'website', null]])
    await db.query(`update oslo.contacts set source = $2, company = coalesce(company, $3) where workspace_id = $1 and email = $4 and 'sample' = any(tags)`, [WS, source, company, email]);
  const events = [
    { id: 'sample-order-1001', email: 'leo.brandt@example.com', kind: 'first_order', item: 'Oat flat white', amount: 5.25, at: at(1) },
    { id: 'sample-order-0901', email: 'maya.okafor@example.com', kind: 'first_order', item: 'Cortado', amount: 4.5, at: at(41) }];
  let written = 0;
  try { written = (await ingest(db, { events }, { source: 'sample' })).written; } catch (e) { if (e.status !== 409) throw e; }
  return { contacts: res.written, events: written };
}
export async function removeSample(db) {
  const { rows } = await db.query(`delete from oslo.contacts where workspace_id = $1 and 'sample' = any(tags) returning id`, [WS]);
  await db.query(`delete from oslo.stage_events where workspace_id = $1 and contact_id = any($2)`, [WS, rows.map(r => r.id)]);
  const ev = await db.query(`delete from oslo.events where source = 'sample' returning event_id`);
  return { contacts: rows.length, events: ev.rows.length };
}
