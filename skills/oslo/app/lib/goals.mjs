// Goals: who matters for which outcome, and why. The same wallet can be excluded for "First trade" and top priority
// for "Bring traders back". Every result carries its status, score parts and plain-English reasons with dates.
//
// status: 'eligible' | 'excluded' | 'unknown' (Oslo never treats "not checked" as "no activity").
// score parts are kept apart: activity (how much they do), recency (how recently), size (what they hold).
// Contactability and consent are separate fields, never mixed into the score.

import { matchesAsset, spotPair } from './connectors/hyperliquid.mjs';

const DAY = 864e5;
const fmt = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const usd = (v) => v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `$${Math.round(v / 1e3)}k` : `$${Math.round(v)}`;
const ago = (d, now) => { const n = Math.max(0, Math.round((now - new Date(d)) / DAY)); return n === 0 ? 'today' : n === 1 ? '1 day ago' : `${n} days ago`; };

export async function loadFacts(db) {
  const q = (s, p) => db.query(s, p).then((r) => r.rows);
  const [wallets, events, holdings, coverage, routes, people] = await Promise.all([
    q('select id, chain, address, label from oslo.wallets order by id'),
    q('select event_id, wallet_id, venue, kind, asset, usd::float as usd, at, source from oslo.events order by at desc'),
    q('select wallet_id, asset, amount::float as amount, usd::float as usd from oslo.holdings'),
    q('select venue, wallet_id, checked_from, checked_to, source from oslo.coverage'),
    q(`select wallet_id, kind, value, status from oslo.routes`),
    q(`select id, wallets, opted_out, stage, pic from oslo.contacts`).catch(() => []),
  ]);
  const by = (rows, k = 'wallet_id') => rows.reduce((m, r) => m.set(r[k], [...(m.get(r[k]) || []), r]), new Map());
  const displayEvents = events.map(event => event.venue === 'hyperliquid' && event.kind === 'fill'
    ? { ...event, asset: spotPair(event.asset) }
    : event);
  return { wallets, events: by(displayEvents), holdings: by(holdings), coverage: by(coverage), routes: by(routes),
    contactOf: new Map(people.flatMap((c) => (c.wallets || []).map((w) => [w, c]))) };
}

export function groupsOf(routes = []) {
  return routes.filter((r) => r.kind === 'label' && r.value.startsWith('group:')).map((r) => r.value.slice(6));
}

// Evaluate one goal for every wallet. weights may be overridden (preview before saving).
export function evaluate(goal, facts, config, weightsOverride, now = Date.now()) {
  const venue = config.venue || 'hyperliquid';
  const w = { ...(goal.weights || {}), ...(weightsOverride || {}) };
  const total = (w.activity || 0) + (w.recency || 0) + (w.size || 0) || 1;
  const e = goal.eligible || {};
  const kind = e.kind || config.conversion || 'fill';
  const venueName = config.venue_name || (venue === 'hyperliquid' ? 'Hyperliquid' : cap(venue));
  const rows = facts.wallets.map((wal) => {
    const evs = facts.events.get(wal.id) || [];
    const here = evs.filter(x => x.venue === venue && x.kind === kind && matchesAsset(x, e.asset));
    const elsewhere = evs.filter((x) => x.venue !== venue && x.kind !== 'wallet_connected');
    const cov = (facts.coverage.get(wal.id) || []).find((c) => c.venue === venue);
    const lastHere = here[0], lastElse = elsewhere[0];
    const daysHere = lastHere ? (now - new Date(lastHere.at)) / DAY : null;
    const daysElse = lastElse ? (now - new Date(lastElse.at)) / DAY : null;
    const vol30 = (list) => list.filter((x) => now - new Date(x.at) <= 30 * DAY).reduce((s, x) => s + (x.usd || 0), 0);
    const held = (facts.holdings.get(wal.id) || []).reduce((s, h) => s + (h.usd || 0), 0);
    const reasons = [];
    let status = 'eligible', activityBase;

    if (e.venue_fills === 'none') {                                     // First trade
      activityBase = vol30(elsewhere);
      if (!cov && !here.length) { status = 'unknown'; reasons.push(`Unknown: Oslo has no ${venueName} coverage for this ${wal.chain === 'evm' ? 'wallet' : wal.chain + ' address'}`); }
      else if (here.length) { status = 'excluded'; reasons.push(`Excluded: already ${kind === "fill" ? "trades" : "made a " + kind} on ${venueName} (last ${kind} ${fmt(lastHere.at)}, ${ago(lastHere.at, now)})`); }
      else reasons.push(`No ${venueName} ${kind} between ${fmt(cov.checked_from)} and ${fmt(cov.checked_to)}`);
      if (status !== 'excluded') {
        if (!lastElse || daysElse > e.other_activity_days) { status = status === 'unknown' ? 'unknown' : 'excluded'; reasons.push(lastElse ? `Not active elsewhere in the last ${e.other_activity_days} days (last: ${lastElse.venue}, ${ago(lastElse.at, now)})` : 'No activity seen on other protocols'); }
        else reasons.push(`Active elsewhere: ${lastElse.kind} on ${lastElse.venue}, ${usd(lastElse.usd)}, ${ago(lastElse.at, now)}`);
      }
    } else if (e.venue_quiet_days != null) {                            // Bring traders back
      activityBase = vol30(elsewhere) + here.reduce((s, x) => s + (x.usd || 0), 0) * 0.5;
      if (!cov) { status = 'unknown'; reasons.push(`Unknown: Oslo has no ${venueName} coverage for this wallet`); }
      else if (!here.length) { status = 'excluded'; reasons.push(`Excluded: no ${kind} on ${venueName} in the window checked`); }
      else if (daysHere < e.venue_quiet_days) { status = 'excluded'; reasons.push(`Excluded: still active on ${venueName} (last ${kind} ${ago(lastHere.at, now)})`); }
      else reasons.push(`Last ${venueName} ${kind} ${fmt(lastHere.at)} (${ago(lastHere.at, now)}), ${usd(lastHere.usd)} ${lastHere.asset}`);
      if (status === 'eligible') {
        if (!lastElse || daysElse > e.other_activity_days) { status = 'excluded'; reasons.push(`No activity elsewhere in the last ${e.other_activity_days} days`); }
        else reasons.push(`Active again elsewhere: ${lastElse.kind} on ${lastElse.venue}, ${usd(lastElse.usd)}, ${ago(lastElse.at, now)}`);
      }
    } else {                                                             // Active traders
      activityBase = vol30(here);
      if (!cov && !lastHere) { status = 'unknown'; reasons.push(`Unknown: Oslo has no ${venueName} coverage for this wallet`); }
      else if (!lastHere || daysHere > e.venue_active_days) { status = 'excluded'; reasons.push(lastHere ? `Excluded: last ${kind} ${ago(lastHere.at, now)} (more than ${e.venue_active_days} days)` : `Excluded: no ${venueName} ${kind}s`); }
      else {
        reasons.push(`${here.filter((x) => now - new Date(x.at) <= 30 * DAY).length} ${kind}s in 30 days, ${usd(vol30(here))} volume, last ${ago(lastHere.at, now)}`);
        if (daysHere > 14) reasons.push(`Slowing down: no ${kind} in ${Math.round(daysHere)} days`);
      }
    }
    const flags = (facts.routes.get(wal.id) || []).filter(r => r.kind === 'label' && r.status !== 'wrong' && r.value.startsWith('flag:')).map(r => r.value.slice(5));
    if (flags.some(f => ['contract','treasury','bridge','exchange','program','program-owned'].includes(f))) {
      status = 'excluded';
      reasons.unshift('Review separately · ' + flags.join(', '));
    }
    const recencyDays = e.venue_active_days != null ? daysHere : daysElse;
    const parts = {
      activity: Math.min(1, Math.log10(1 + (activityBase || 0)) / 6.5),          // ~$3M = 1
      recency: recencyDays == null ? 0 : Math.max(0, 1 - recencyDays / 30),
      size: Math.min(1, Math.log10(1 + held) / 6.5),
    };
    const rawScore = status === 'eligible' ? 100 * ((w.activity || 0) * parts.activity + (w.recency || 0) * parts.recency + (w.size || 0) * parts.size) / total : null;
    const score = rawScore == null ? null : Math.round(rawScore);
    if (held) reasons.push(`Holds ${usd(held)} (${(facts.holdings.get(wal.id) || []).map((h) => h.asset).join(', ')})`);
    const contact = facts.contactOf.get(wal.id);
    const xr = (facts.routes.get(wal.id) || []).find((r) => r.kind === 'x' && r.status !== 'wrong');
    return { wallet: wal.id, flags, protocol: protocolOf(wal.id, facts), label: wal.label || wal.address, chain: wal.chain, status, score, rawScore, parts, reasons,
      contactable: !!xr, consent: contact ? !contact.opted_out : null, groups: groupsOf(facts.routes.get(wal.id)), rule: goal.rule };
  });
  const order = { eligible: 0, unknown: 1, excluded: 2 };
  rows.sort((a, b) => order[a.status] - order[b.status]
    || (b.rawScore ?? -1) - (a.rawScore ?? -1)
    || a.wallet.localeCompare(b.wallet));
  let rank = 0;
  for (const x of rows) x.rank = x.status === 'eligible' ? ++rank : null;
  return rows;
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Starting groups are saved views over the same records (computed, never copied).
export function groupRows(group, facts) {
  if (group.by === 'all') return facts.wallets;
  if (group.by === 'balance') return facts.wallets.filter(w => facts.holdings.get(w.id)?.some(h => h.asset === group.asset && h.amount > 0));
  if (group.by === 'event') return facts.wallets.filter(w => facts.events.get(w.id)?.some(x =>
    (!group.venue || x.venue === group.venue) && (!group.kind || x.kind === group.kind) && matchesAsset(x, group.asset)));
  if (group.by === 'protocol') return facts.wallets.filter((w) => groupsOf(facts.routes.get(w.id)).some((g) => g.startsWith('protocols')));
  return facts.wallets.filter((w) => groupsOf(facts.routes.get(w.id)).includes(group.id));
}
export function protocolOf(walletId, facts) {
  const g = groupsOf(facts.routes.get(walletId)).find((x) => x.startsWith('protocols:'));
  return g ? g.split(':')[1] : null;
}
