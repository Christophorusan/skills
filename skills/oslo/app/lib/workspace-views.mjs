// The three things a business opens Oslo for, plus owning the data:
//   followUps()  who needs a follow-up, why, and the next step (rules, not guesses; every reason shows its evidence)
//   working()    leads -> conversations -> customers by source, with counts, timeframe and denominators
//   exportWorkspace() / restoreWorkspace()  everything in one JSON file; restore only into an empty workspace
//   loadSample() / removeSample()  a labelled example to try before using your own data
import fs from 'node:fs';
import { WS } from './env.mjs';

const TALKING = ['contacted', 'replied', 'in_conversation', 'in_talks', 'warmed', 'integrating', 'tasting_booked',
  'meeting_booked', 'proposal', 'onboarding', 'intro_call', 'trial', 'viewing', 'offer', 'trial_class'];
// Stages that mean someone already uses or buys your product.
// Includes every sector's buying stages (public/sectors.js) and the "lapsed" ones: they bought once.
const CUSTOMER = ['converted','activated', 'customer', 'first_trade', 'recurring', 'onboarded', 'regular', 'tried_us', 'won', 'past',
  'member', 'active', 'paying', 'first_order', 'repeat', 'vip', 'closed', 'enrolled', 'alumni', 'first_gift', 'regular_donor', 'major_donor',
  'first_purchase', 'superfan', 'lapsed', 'dormant', 'churned'];
// Only events for your own product count as buying. Activity on other venues (a trade on another exchange,
// a balance) is a signal about the person, never a purchase from you.
const ownOf = (ev, rule) => rule ? ev.filter(e =>
  e.venue.toLowerCase() === rule.venue && (e.kind.toLowerCase() === rule.kind ||
    (['first_order','first_booking'].includes(rule.kind) && e.kind.toLowerCase()===rule.kind.slice(6)))) : [];
const nameOf = c => c.name || (c.x_handle ? '@' + c.x_handle : null) || (c.wallets?.[0] ? c.wallets[0].split(':').pop().replace(/^(.{6}).*(.{4})$/, '$1…$2') : 'Unnamed');
const DAY = 86400000;
const days = (a, b = Date.now()) => Math.max(0, Math.floor((b - new Date(a).getTime()) / DAY));
const label = s => String(s || '').replaceAll('_', ' ');
const since = n => n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`;
const money = v => { v = Number(v || 0); return !v ? '' : ' · ' + (v >= 1e9 ? '$' + (v / 1e9).toFixed(1) + 'B' : v >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M' : v >= 1e4 ? '$' + Math.round(v / 1e3) + 'k' : '$' + v.toFixed(2)); };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

async function people(db) {
  const rule = (await db.query('select venue, kind from oslo.first_use_rules where workspace_id = $1', [WS])).rows[0];
  const { rows: contacts } = await db.query('select * from oslo.contacts where workspace_id = $1', [WS]);
  const ids = [...new Set(contacts.flatMap(c => c.wallets || []))];
  const { rows: events } = ids.length ? await db.query(
    'select event_id, wallet_id, venue, kind, asset, usd, at, source from oslo.events where wallet_id = any($1) order by at desc', [ids]) : { rows: [] };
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
    return { c, ev, own: ownOf(ev, rule), external: ev.filter(e => e.venue.toLowerCase() !== rule?.venue), st, last: touches[0] || null };
  });
}

export async function followUps(db, { limit = 3 } = {}) {
  const items = [];
  for (const { c, ev, own, st, last } of await people(db)) {
    if (c.opted_out || c.stage === 'excluded') continue;
    const base = { key: c.id, contactId: c.id, name: nameOf(c), company: c.company, owner: c.pic, stage: c.stage, source: c.source || ev[ev.length - 1]?.source || null,
      email: c.email, activityWallet: own[0]?.wallet_id || ev[0]?.wallet_id, lastAction: last, evidence: [...ev.slice(0, 4).map(e => ({ at: e.at, what: `${cap(label(e.kind))}${e.asset ? ' · ' + e.asset : ''}${money(e.usd)}`, source: e.source })),
        ...st.slice(0, 3).map(s => ({ at: s.at, what: `Stage ${label(s.from_stage || 'new')} → ${label(s.to_stage)}`, source: s.by || 'Oslo' }))]
        .sort((a, b) => new Date(b.at) - new Date(a.at)) };
    const quiet = last ? days(last.at) : null;
    if (own.length && !c.pic && days(own[0].at) <= 14)
      items.push({ ...base, priority: 1, age: days(own[0].at), reason: `New ${label(own[0].kind)} ${since(days(own[0].at))} · nobody owns this follow-up yet`, next: 'Assign an owner and say thanks', draft: 'thanks' });
    else if (TALKING.includes(c.stage) && quiet != null && quiet >= 7)
      items.push({ ...base, priority: 2, age: quiet, reason: `${cap(label(c.stage))}, nothing for ${quiet} days`, next: 'Send a short follow-up', draft: 'nudge' });
    else if (CUSTOMER.includes(c.stage) && own.length && days(own[0].at) >= 30)
      items.push({ ...base, priority: 3, age: days(own[0].at), reason: `${cap(label(c.stage))}, last ${label(own[0].kind)} ${days(own[0].at)} days ago`, next: 'Invite them back', draft: 'back' });
    else if (!CUSTOMER.includes(c.stage) && !TALKING.includes(c.stage) && c.stage !== 'excluded' && own.length)
      items.push({ ...base, priority: 4, age: days(own[0].at), reason: `Activated but still marked ${label(c.stage)}`, next: 'Review the activation and update their stage', draft: 'thanks' });
  }
  items.sort((a, b) => a.priority - b.priority || a.age - b.age);
  return { total: items.length, items: items.slice(0, limit), rules: [
    'New activity in the last 14 days with no owner',
    'In conversation (contacted, replied, in talks) with nothing for 7+ days',
    'Customer whose last order was 30+ days ago',
    'Prospect with an activation event'], note: 'Only your selected event on your protocol counts. People who opted out are never listed.' };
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
    const talked = TALKING.includes(c.stage) || st.some(s => TALKING.includes(s.to_stage));
    if (talked) row.conversations++;
    if (bought) { row.customers++; row.revenue += spent; }
  }
  const rows = [...groups.values()].sort((a, b) => b.customers - a.customers || b.leads - a.leads);
  const total = rows.reduce((t, r) => ({ leads: t.leads + r.leads, conversations: t.conversations + r.conversations, customers: t.customers + r.customers, revenue: t.revenue + r.revenue }), { leads: 0, conversations: 0, customers: 0, revenue: 0 });
  return { window, since: since.toISOString(), until: new Date().toISOString(), rows, total, existing: { customers: existing, activeInWindow: returning },
    definitions: { leads: 'people added in this period who were not already customers',
      conversations: 'leads who reached an outreach stage', customers: 'leads who activated or reached a user stage',
      spent: 'USD value of your activation events in this period' } };
}

// --- Customer groups, ranking and the weekly report ------------------------------------------------------------
// All three read the sector template (public/sectors.js) for names and thresholds, and count only your own
// orders, bookings, payments or signups as buying. Activity elsewhere is a signal, shown as such.
const spentOf = (own, from = 0) => own.filter(e => new Date(e.at).getTime() >= from).reduce((s, e) => s + Number(e.usd || 0), 0);
const reachable = c => !!(c.email || c.phone || c.x_handle || c.telegram);
const brief = ({ c, own }) => ({ key: c.id, name: nameOf(c), handle: c.x_handle || null, stage: c.stage, owner: c.pic, company: c.company,
  wallet: own[0]?.wallet_id || c.wallets?.find(w => !w.startsWith('email:')) || (c.email ? 'email:' + c.email : c.wallets?.[0] || null),
  detail: own.length ? `${own.length} ${label(own[0].kind)+(own.length===1?'':'s')} · last ${since(days(own[0].at))}${money(spentOf(own))}` : (c.company || label(c.stage)) });

// A saved group is a simple rule over contact fields, picked from Organize's suggestions or added by an agent.
export const groupTest = r => p => r.field === 'source' ? (p.c.source || '') === r.value : r.field === 'tag' ? (p.c.tags || []).includes(r.value)
  : r.field === 'tradedAsset' ? p.own.some(e => ['trade','fill'].includes(e.kind) && e.asset === r.value)
  : r.field === 'stage' ? p.c.stage === r.value : r.field === 'noowner' ? !p.c.pic : r.field === 'owner' ? p.c.pic === r.value
  : r.field === 'company' ? !!p.c.company : r.field === 'unreachable' ? !reachable(p.c) : false;
export async function customerGroups(db, sector, custom = []) {
  const g = sector?.groups || {}, n = g.names || {}, now = Date.now();
  const all = (await people(db)).filter(p => !p.c.opted_out && p.c.stage !== 'excluded');
  const buyers = all.filter(p => p.own.length);
  const spend = buyers.map(p => spentOf(p.own)).filter(v => v > 0).sort((a, b) => b - a);
  const cut = spend.length ? spend[Math.max(0, Math.ceil(spend.length * 0.2) - 1)] : Infinity;
  const word = (sector?.people || 'Customers').toLowerCase();
  const defs = [
    ['new', n.new || 'New this month', `First activation in the last ${g.newDays || 30} days`, p => p.own.length && days(p.own[p.own.length - 1].at) <= (g.newDays || 30)],
    ['regulars', n.regulars || 'Regulars', `${g.regularMin || 3}+ events in the last ${g.regularDays || 90} days`, p => p.own.filter(e => days(e.at) <= (g.regularDays || 90)).length >= (g.regularMin || 3)],
    ['big', n.big || 'Big spenders', `Top 20% of ${word} by protocol volume`, p => spend.length && spentOf(p.own) >= cut && spentOf(p.own) > 0],
    ['atrisk', n.atrisk || 'At risk', `Last active at least ${g.atRiskDays || 60}+ days`, p => p.own.length && days(p.own[0].at) >= (g.atRiskDays || 60)],
    ['talking', n.talking || 'In conversation', 'In a conversation stage (contacted, replied, in talks…)', p => TALKING.includes(p.c.stage)],
    ['never', n.never || 'Never bought', 'No recorded activation yet', p => !p.own.length && !CUSTOMER.includes(p.c.stage)]
  ];
  return { people: sector?.people || 'Customers', total: all.length, buyers: buyers.length, checkedAt: new Date(now).toISOString(),
    groups: [...defs, ...custom.map(r => [r.id, r.name, r.about || r.name, groupTest(r), true])].map(([id, name, rule, test, saved]) => { const m = all.filter(test); return { id, name, rule, saved: !!saved, count: m.length, members: m.slice(0, 50).map(brief) }; }),
    note: 'Groups are rules over your own data, worked out each time you open the page. Ask your agent to add one or change a rule.' };
}

// Customers: best by value, most recent or most at risk. Prospects: people who haven't bought from you, ranked by
// their activity elsewhere (a signal you sent in) and whether you can reach them. Every row says why it's there.
// What matters, chosen in Organize: each factor scores 0-1, the chosen ones are averaged into 0-100.
export const FACTORS = { spent: 'Protocol volume', recent: 'Recent activity', often: 'Frequent activity', elsewhere: 'Activity elsewhere', reach: 'Contact available', source: 'Selected source' };
function priorityOf(all, factors, source) {
  const maxSpent = Math.max(1, ...all.map(p => spentOf(p.own))), maxCount = Math.max(1, ...all.map(p => p.own.length));
  const d90 = Date.now() - 90 * DAY;
  const otherOf = p => p.external.filter(e => new Date(e.at).getTime() >= d90).reduce((s, e) => s + Number(e.usd || 0), 0);
  const maxOther = Math.max(1, ...all.map(otherOf));
  return all.map(p => {
    const lastAt = p.last?.at;
    const parts = { spent: Math.log1p(spentOf(p.own)) / Math.log1p(maxSpent), recent: lastAt ? Math.max(0, 1 - days(lastAt) / 90) : 0,
      often: p.own.length / maxCount, elsewhere: Math.log1p(otherOf(p)) / Math.log1p(maxOther), reach: reachable(p.c) ? 1 : 0,
      source: source && (p.c.source || '') === source ? 1 : 0 };
    const used = factors.filter(f => f in parts);
    const score = used.length ? Math.round(100 * used.reduce((s, f) => s + parts[f], 0) / used.length) : 0;
    const why = used.map(f => `${(f==='spent' && p.own.some(e=>/^(first_)?order$/.test(e.kind)) ? 'Spent with you' : FACTORS[f]).replace('Selected source', 'from ' + (source || 'source')).toLowerCase()} ${Math.round(parts[f] * 100)}`).join(' · ');
    return { ...brief(p), score, why };
  });
}
export async function ranking(db, { by = 'value', list = 'customers', limit = 100, factors = [], source = null } = {}, sector) {
  const all = (await people(db)).filter(p => !p.c.opted_out && p.c.stage !== 'excluded');
  const now = Date.now(), d90 = now - 90 * DAY;
  let rows;
  if (list === 'priority') {
    rows = priorityOf(all, factors.length ? factors : ['spent', 'recent', 'reach'], source);
  } else if (list === 'prospects') {
    rows = all.filter(p => !p.own.length && !CUSTOMER.includes(p.c.stage)).map(p => {
      const other = p.external;
      const value = other.filter(e => new Date(e.at).getTime() >= d90).reduce((s, e) => s + Number(e.usd || 0), 0);
      const last = other[0]?.at || p.c.last_activity_at || null;
      const score = Math.round(100 * Math.min(1, Math.log10(1 + value) / 8) * 0.6 + 100 * (last ? Math.max(0, 1 - days(last) / 90) : 0) * 0.25 + (reachable(p.c) ? 15 : 0));
      const why = [value ? `${money(value).slice(3)} activity elsewhere in 90 days` : null, last ? `last seen ${since(days(last))}` : 'no activity yet', reachable(p.c) ? 'reachable' : 'no contact route yet'].filter(Boolean).join(' · ');
      return { ...brief(p), score, value, last, why };
    });
  } else {
    rows = all.filter(p => p.own.length).map(p => {
      const value = spentOf(p.own), count = p.own.length, last = p.own[0].at, gap = days(last);
      const every = count >= 2 ? days(p.own[count - 1].at, new Date(last).getTime()) / (count - 1) : null;
      const late = every != null && gap > Math.max(7, every * 1.5);
      const score = by === 'recent' ? -gap : by === 'risk' ? (late ? gap / Math.max(1,every) * Math.log2(2 + value) : gap * 0.01) : value + count;
      const why = `${count} ${label(p.own[0].kind)+(count===1?'':'s')}${money(value)} · last ${since(gap)}${late ? ` · usually every ${Math.max(1, Math.round(every))} days` : ''}`;
      return { ...brief(p), score, value, last, count, why };
    });
  }
  rows.sort((a, b) => b.score - a.score);
  return { list, by, people: sector?.people || 'Customers', total: rows.length, rows: rows.slice(0, limit).map((r, i) => ({ rank: i + 1, ...r })),
    how: list === 'priority' ? `Priority: what you said matters most (${(factors.length ? factors : ['spent', 'recent', 'reach']).map(f => FACTORS[f]).join(', ')}), each 0-100, averaged. Change it in Setup → Audiences & stages.`
      : list === 'prospects' ? 'Prospects: no activation recorded. Score = activity elsewhere in 90 days (60%), how recent (25%), and whether you can reach them (15%). Activity elsewhere is a separate signal.'
      : { value: 'Value: total protocol volume, then number of activations.', recent: 'Recent: latest protocol activity first.', risk: 'At risk: repeat users who have gone quiet, weighted by volume.' }[by] };
}

// Outreach, laid out like Oslo Mori: one list of everyone you could reach, best fit first, with value and stage.
// Segments across the top (everyone, users, not users yet, contacted, needs a follow-up, saved groups, top tags)
// and a stage strip, because the stage says where each person is. A user has bought, booked or signed up with
// you, or sits in a customer stage; activity elsewhere never makes someone a user.
export async function outreach(db, { segment = 'everyone', stage = null, limit = 200, factors = [], source = null, saved = [] } = {}, sector) {
  const all = (await people(db)).filter(p => !p.c.opted_out && p.c.stage !== 'excluded');
  const d90 = Date.now() - 90 * DAY;
  const isUser = p => p.own.length > 0 || CUSTOMER.includes(p.c.stage);
  const fit = new Map();
  if (factors.length) for (const r of priorityOf(all, factors, source)) fit.set(r.key, r);
  else {
    const users = all.filter(isUser), others = all.filter(p => !isUser(p));
    for (const r of priorityOf(users, ['spent', 'recent', 'often'], null)) fit.set(r.key, r);
    for (const r of priorityOf(others, ['elsewhere', 'recent', 'reach'], null)) fit.set(r.key, r);
  }
  const due = new Map((await followUps(db, { limit: 100000 })).items.map(f => [f.key, f.reason]));
  const tags = new Map();
  for (const p of all) for (const t of p.c.tags || []) if (!['sample', 'research'].includes(t)) tags.set(t, (tags.get(t) || 0) + 1);
  const word = sector?.users || sector?.people || 'Customers';
  const segs = [
    ['everyone', 'Everyone', () => true],
    ['users', word, isUser],
    ['notyet', `Not ${word.toLowerCase()} yet`, p => !isUser(p)],
    ['contacted', 'Contacted', p => TALKING.includes(p.c.stage)],
    ['followup', 'Needs a follow-up', p => due.has(p.c.id)],
    ...saved.map(r => ['g:' + r.id, r.name, groupTest(r)]),
    ...[...tags].filter(([t, n]) => n >= 2 && n < all.length && !saved.some(r => r.field === 'tag' && r.value === t)).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([t]) => ['t:' + t, label(t).replace(/^./, c => c.toUpperCase()), p => (p.c.tags || []).includes(t)])
  ];
  const cur = segs.find(x => x[0] === segment) || segs[0];
  const inSeg = all.filter(cur[2]);
  const stages = {};
  for (const p of inSeg) stages[p.c.stage] = (stages[p.c.stage] || 0) + 1;
  const rows = inSeg.filter(p => !stage || p.c.stage === stage).map(p => {
    const user = isUser(p), f = fit.get(p.c.id) || { score: 0, why: '' };
    const value = user ? spentOf(p.own) : p.external.filter(e => new Date(e.at).getTime() >= d90).reduce((s, e) => s + Number(e.usd || 0), 0);
    return { ...brief(p), user, fit: f.score, why: f.why, value, valueKind: user ? 'on protocol' : 'elsewhere, 90 days', followup: due.get(p.c.id) || null };
  }).sort((a, b) => b.fit - a.fit || b.value - a.value);
  return { segment: cur[0], stage, people: word, segments: segs.map(([id, name, test]) => ({ id, name, count: all.filter(test).length })),
    stages, total: rows.length, rows: rows.slice(0, limit),
    how: factors.length ? `Fit = what you said matters most (${factors.map(f => FACTORS[f]).join(', ')}), 0-100. Change it in Setup → Audiences & stages.`
      : `Fit, 0-100: for ${word.toLowerCase()}, protocol volume, recent and how often; for everyone else, activity elsewhere, recent and whether you can reach them. Value is protocol volume for ${word.toLowerCase()}, activity elsewhere in 90 days for everyone else (a separate signal).` };
}

// This week vs last week, in the sector's words. Nothing here is estimated.
export async function weekReport(db, sector) {
  const all = await people(db), now = Date.now(), w1 = now - 7 * DAY, w2 = now - 14 * DAY;
  const inW = (at, a, b = now) => { const t = new Date(at).getTime(); return t >= a && t < b; };
  const sum = (a, b) => all.reduce((s, p) => s + p.own.filter(e => inW(e.at, a, b)).reduce((x, e) => x + Number(e.usd || 0), 0), 0);
  const newBuyers = (a, b) => all.filter(p => p.own.length && inW(p.own[p.own.length - 1].at, a, b)).length;
  const returning = all.filter(p => p.own.some(e => inW(e.at, w1)) && p.own.some(e => new Date(e.at).getTime() < w1)).length;
  const contacted = (a, b) => all.filter(p => p.st.some(s => TALKING.includes(s.to_stage) && inW(s.at, a, b))).length;
  const added = (a, b) => all.filter(p => inW(p.c.created_at, a, b)).length;
  const stages = {};
  for (const p of all) if (!p.c.opted_out) stages[p.c.stage] = (stages[p.c.stage] || 0) + 1;
  const m = (label, now7, prev7, kind) => ({ label, value: now7, previous: prev7, kind });
  return { since: new Date(w1).toISOString(), until: new Date(now).toISOString(), money: sector?.money || 'Revenue', people: sector?.people || 'Customers',
    metrics: [m(sector?.money || 'Revenue', sum(w1, now), sum(w2, w1), 'money'), m(`New ${(sector?.people || 'customers').toLowerCase()}`, newBuyers(w1, now), newBuyers(w2, w1)),
      m('Came back', returning, null), m('Contacted', contacted(w1, now), contacted(w2, w1)), m('Added to contacts', added(w1, now), added(w2, w1))],
    stages, note: `Last 7 days compared with the 7 days before. ${sector?.money || 'Revenue'} and new ${(sector?.people || 'customers').toLowerCase()} count only the selected activation event on your protocol.` };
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
        const vals = cols.map(k => t==='settings' && k==='value' ? JSON.stringify(row[k]) : row[k] !== null && typeof row[k] === 'object' && !Array.isArray(row[k]) ? JSON.stringify(row[k]) : row[k]);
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
  // Sample stages follow this workspace's own stages (a café's "regular", an agency's "active").
  const pick = (list, fallback) => config.stages.find(x => list.includes(x)) || fallback;
  const lead = config.stages[0] || 'prospect', buyer = pick(CUSTOMER, 'customer'), talk = pick(TALKING, 'in_conversation');
  await db.query(`update oslo.contacts set stage = $2 where workspace_id = $1 and 'sample' = any(tags)`, [WS, lead]);
  await db.query(`update oslo.contacts set stage = $2 where workspace_id = $1 and 'sample' = any(tags) and email = 'maya.okafor@example.com'`, [WS, buyer]);
  await db.query(`update oslo.contacts set stage = $3, last_activity_at = $2 where workspace_id = $1 and email = 'priya.raman@example.com'`, [WS, at(12), talk]);
  for (const [email, source, company] of [['leo.brandt@example.com', 'instagram', null], ['maya.okafor@example.com', 'walk-in', null],
    ['priya.raman@example.com', 'referral', 'Sample Studio Co'], ['tom.ellis@example.com', 'website', null]])
    await db.query(`update oslo.contacts set source = $2, company = coalesce(company, $3) where workspace_id = $1 and email = $4 and 'sample' = any(tags)`, [WS, source, company, email]);
  // Leo: new and coming often. Maya: a regular who has gone quiet. Tom and Priya: no purchase yet.
  const events = [
    { id: 'sample-order-0801', email: 'leo.brandt@example.com', kind: 'first_order', item: 'Oat flat white', amount: 5.25, at: at(20) },
    { id: 'sample-order-0861', email: 'leo.brandt@example.com', kind: 'order', item: 'Oat flat white, croissant', amount: 9.75, at: at(13) },
    { id: 'sample-order-0941', email: 'leo.brandt@example.com', kind: 'order', item: 'Oat flat white', amount: 5.25, at: at(6) },
    { id: 'sample-order-1001', email: 'leo.brandt@example.com', kind: 'order', item: 'Oat flat white', amount: 5.25, at: at(1) },
    { id: 'sample-order-0501', email: 'maya.okafor@example.com', kind: 'first_order', item: 'Cortado', amount: 4.5, at: at(95) },
    { id: 'sample-order-0601', email: 'maya.okafor@example.com', kind: 'order', item: 'Cortado, banana bread', amount: 8.5, at: at(76) },
    { id: 'sample-order-0701', email: 'maya.okafor@example.com', kind: 'order', item: 'Office order: 12 coffees', amount: 54, at: at(50) }];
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

export { people, TALKING, CUSTOMER, nameOf, days, since, money, label, spentOf, reachable, brief };
