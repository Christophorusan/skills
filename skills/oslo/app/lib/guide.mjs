// The setup guide: six chapters that walk a new workspace from empty to useful, each ticked off by what Oslo can
// see (never by a button that says "done"), plus the data behind two of them:
//   suggestGroups()  groups worth saving, read from the contact list itself (sources, tags, owners, gaps)
//   alertsFeed()     what the chosen triggers caught in the last 7 days
//   signalsFeed()    activity from elsewhere (other venues, reviews, funding…), the Explore page
import { people, TALKING, CUSTOMER, days, since, money, label, reachable, brief, spentOf } from './workspace-views.mjs';

const DAY = 86400000;
export const ALERTS = {
  first: 'Someone buys for the first time',
  quiet: 'A regular goes quiet',
  big: 'A big spender buys again',
  added: 'New contacts arrive',
  signal: 'A signal comes in from elsewhere'
};

// Suggestions come from the data: each is a rule with its count, so people see why it's worth a group.
export async function suggestGroups(db, saved = []) {
  const all = (await people(db)).filter(p => !p.c.opted_out && p.c.stage !== 'excluded');
  const have = new Set(saved.map(g => `${g.field}:${g.value ?? ''}`));
  const out = [];
  const add = (field, value, name, about, count) => { if (count >= 2 && count < all.length && !have.has(`${field}:${value ?? ''}`)) out.push({ field, value, name, about, count }); };
  const tally = f => { const m = new Map(); for (const p of all) for (const v of [].concat(f(p) || [])) if (v) m.set(v, (m.get(v) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
  for (const [v, n] of tally(p => p.c.source).slice(0, 4)) add('source', v, `From ${label(v)}`, `Contacts whose source is ${label(v)}`, n);
  for (const [v, n] of tally(p => (p.c.tags || []).filter(t => !['sample', 'research'].includes(t))).slice(0, 4)) add('tag', v, label(v).replace(/^./, c => c.toUpperCase()), `Tagged ${label(v)}`, n);
  add('noowner', null, 'Nobody owns them', 'Contacts with no owner yet', all.filter(p => !p.c.pic).length);
  for (const [v, n] of tally(p => p.c.pic).slice(0, 3)) add('owner', v, `${v}'s contacts`, `Owned by ${v}`, n);
  add('company', null, 'Businesses', 'Contacts with a company', all.filter(p => p.c.company).length);
  add('unreachable', null, 'No way to reach yet', 'No email, phone, X or Telegram', all.filter(p => !reachable(p.c)).length);
  return { total: all.length, suggestions: out.slice(0, 10) };
}

export async function alertsFeed(db, on = [], sector) {
  const all = await people(db), since7 = Date.now() - 7 * DAY;
  const recent = at => at && new Date(at).getTime() >= since7;
  const g = sector?.groups || {}, items = [];
  const spend = all.map(p => spentOf(p.own)).filter(v => v > 0).sort((a, b) => b - a);
  const cut = spend.length ? spend[Math.max(0, Math.ceil(spend.length * 0.2) - 1)] : Infinity;
  for (const p of all) {
    if (p.c.opted_out) continue;
    const b = brief(p), first = p.own[p.own.length - 1], last = p.own[0];
    if (on.includes('first') && first && recent(first.at)) items.push({ kind: 'first', at: first.at, ...b, what: `First ${label(first.kind).replace(/^first /, '')}${money(first.usd)}` });
    if (on.includes('quiet') && p.own.length >= 2) {
      const gap = days(last.at), every = days(first.at, new Date(last.at).getTime()) / (p.own.length - 1);
      if (gap >= Math.max(7, every * 1.5) && gap <= Math.max(7, every * 1.5) + 7) items.push({ kind: 'quiet', at: new Date(new Date(last.at).getTime() + every * 1.5 * DAY).toISOString(), ...b, what: `Usually every ${Math.max(1, Math.round(every))} days, now ${gap} days quiet` });
    }
    if (on.includes('big') && last && recent(last.at) && spentOf(p.own) >= cut && p.own.length > 1) items.push({ kind: 'big', at: last.at, ...b, what: `Bought again${money(last.usd)}` });
    if (on.includes('added') && recent(p.c.created_at)) items.push({ kind: 'added', at: p.c.created_at, ...b, what: `Added${p.c.source ? ' from ' + label(p.c.source) : ''}` });
    if (on.includes('signal')) for (const e of p.ev.filter(e => !p.own.includes(e) && recent(e.at)).slice(0, 1))
      items.push({ kind: 'signal', at: e.at, ...b, what: `${label(e.kind).replace(/^./, c => c.toUpperCase())}${money(e.usd)} · ${label(e.source)}` });
  }
  items.sort((a, b) => new Date(b.at) - new Date(a.at));
  return { on, names: ALERTS, total: items.length, items: items.slice(0, 50) };
}

// Signals: everything that happened elsewhere, newest first, grouped by kind. Never counted as buying from you.
export async function signalsFeed(db, sector) {
  const all = await people(db), rows = [];
  for (const p of all) for (const e of p.ev.filter(e => !p.own.includes(e))) rows.push({ ...brief(p), kind: e.kind, at: e.at, usd: Number(e.usd || 0), source: e.source });
  rows.sort((a, b) => new Date(b.at) - new Date(a.at));
  const kinds = new Map();
  for (const r of rows) { const k = kinds.get(r.kind) || kinds.set(r.kind, { kind: r.kind, count: 0, usd: 0, latest: r.at, sources: new Set() }).get(r.kind); k.count++; k.usd += r.usd; k.sources.add(r.source); }
  return { total: rows.length, kinds: [...kinds.values()].map(k => ({ ...k, sources: [...k.sources] })).sort((a, b) => b.count - a.count),
    items: rows.slice(0, 60).map(r => ({ ...r, what: `${label(r.kind).replace(/^./, c => c.toUpperCase())}${money(r.usd)} · ${label(r.source)} · ${since(days(r.at))}` })),
    suggested: sector?.signals || [], note: 'Signals are activity elsewhere that your tools or agent send in. They help you decide who matters; they never count as buying from you.' };
}

// Each chapter is done when Oslo can see it, not when someone clicks a box.
export function guideStatus({ storage, agent, counts, settings, connectors, events }) {
  const custom = (connectors || []).filter(c => c.custom && c.verified).length;
  const toolEvents = events.tool > 0;
  const chapters = [
    { id: 'backend', title: 'Backend', about: 'Where your data lives, and your agent connected to it.',
      done: !!agent, detail: `${storage.kind === 'local' ? 'On this computer' : 'Shared Postgres'} · ${agent ? 'agent connected: ' + agent.agent : 'no agent yet'}` },
    { id: 'contacts', title: 'Bring in contacts', about: 'Your agent imports them from wherever they are, preview first.',
      done: counts.contacts > 0, detail: counts.contacts ? `${counts.contacts} contacts` : 'none yet' },
    { id: 'organize', title: 'Organize', about: "Say what matters, save groups for the long list, set stages and owners.",
      done: !!settings['guide:priority']?.factors?.length && (settings['guide:groups'] || []).length > 0,
      detail: [settings['guide:priority']?.factors?.length ? 'priority set' : 'priority not set', `${(settings['guide:groups'] || []).length} saved groups`].join(' · ') },
    { id: 'connectors', title: 'Sources', about: 'Your agent connects where you get paid, booked or signed up, and your signals.',
      done: custom > 0 || toolEvents, detail: custom || toolEvents ? `${custom} built by your agent · ${events.tool} events from tools` : 'nothing connected yet' },
    { id: 'triggers', title: 'Triggers & signals', about: 'Choose what Oslo should flag for you.',
      done: (settings['guide:alerts'] || []).length > 0, detail: (settings['guide:alerts'] || []).length ? `${settings['guide:alerts'].length} on` : 'none on' },
    { id: 'yours', title: 'Make it yours', about: 'Home layout, channels and look. Then it’s yours to change any time.',
      done: !!settings['guide:done'], detail: settings['guide:done'] ? 'finished' : 'not yet' }
  ];
  return { done: chapters.filter(c => c.done).length, total: chapters.length, chapters };
}
