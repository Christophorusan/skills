// Pages for the three things a business opens Oslo for, plus "Your data". Oslo shows; the agent changes.
// Every number names its timeframe and denominator; every follow-up shows why, with evidence.
const when = d => d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '';
const ago = d => { if (!d) return ''; const n = Math.floor((Date.now() - new Date(d)) / 86400000); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`; };
const usd = v => { v = Number(v || 0); return !v ? '–' : v >= 1e9 ? '$' + (v / 1e9).toFixed(1) + 'B' : v >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M' : v >= 1e4 ? '$' + Math.round(v / 1e3) + 'k' : '$' + v.toFixed(2); };
const pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '–';
const label = s => String(s || '').replaceAll('_', ' ');
const PALETTE = ['#a99eea', '#ffd23f', '#7fb0ff', '#ff7344', '#2ec28b', '#fddde0', '#fffbc4'];
// Stages get palette colours in the order the workspace lists them, so neighbours never share a colour.
let ORDER = [];
const loadOrder = async api => { try { ORDER = (await api('/api/config')).stages || []; } catch {} };
const stageBg = s => { if (ORDER.includes(s)) return `var(--s-${s}, ${PALETTE[ORDER.indexOf(s) % PALETTE.length]})`; let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return `var(--s-${s}, ${PALETTE[h % PALETTE.length]})`; };

// Empty workspace: try the labelled sample, or bring your own data in through the agent.
function startHere(esc, what) {
  return `<div class="os-tile os-start-here"><h3>Nothing to show yet</h3>
    <p class="muted">${esc(what)}</p>
    <p><button class="btn primary" data-sample="load">Try it with sample data</button> <button class="btn" data-agent-task="contacts">Use my own data with my agent</button></p>
    <p class="muted">Sample data is a fictional coffee shop, marked "Sample". Remove it in one click when you're ready.</p></div>`;
}
const sampleBar = (esc, on) => on ? `<div class="os-sample-bar"><span>Sample data is on. These people are fictional.</span><button class="os-link" data-sample="remove">Remove sample</button></div>` : '';

function draftFor(item, business) {
  const first = (item.name || '').replace(/^Sample /, '').split(' ')[0] || 'there';
  const sign = business ? `\n\n${business}` : '';
  if (item.draft === 'thanks') return `Hi ${first}, thanks for coming in${item.lastAction?.what ? ` (${item.lastAction.what.split(' · ').slice(1).join(', ')})` : ''}. It was great to have you. Anything we can do better next time?${sign}`;
  if (item.draft === 'back') return `Hi ${first}, it's been a while! We'd love to see you again. Is there anything new you'd like us to have?${sign}`;
  return `Hi ${first}, just following up on our last conversation. Is this still something you're interested in? Happy to answer any questions.${sign}`;
}

export async function renderFollowups(el, ctx) {
  const { api, esc, openPerson, business } = ctx;
  const [f, info] = await Promise.all([api('/api/followups?limit=3'), api('/api/agent'), loadOrder(api)]);
  const sample = await hasSample(api);
  if (!f.items.length) {
    el.innerHTML = info.counts.contacts ? `${sampleBar(esc, sample)}<div class="os-tile"><h3>You're caught up</h3><p class="muted">Nobody needs a follow-up by these rules right now.</p>${rules(esc, f)}</div>`
      : startHere(esc, 'Follow-ups appear when you have contacts or customers: who to reach out to, why, and what to say.');
    return bind(el, ctx);
  }
  el.innerHTML = `${sampleBar(esc, sample)}<p class="os-hint">${f.items.length} of ${f.total} who need a follow-up · newest first</p>
    ${f.items.map((i, n) => `<article class="os-tile os-follow" data-i="${n}">
      <div class="os-follow-top"><b>${esc(i.name)}</b>${i.company ? `<span class="muted">${esc(i.company)}</span>` : ''}<span class="pill" style="background:${stageBg(i.stage)}">${esc(label(i.stage))}</span></div>
      <p class="os-reason">${esc(i.reason)}</p>
      <div class="os-kv"><span>Next step</span><span><b>${esc(i.next)}</b></span>
        <span>Owner</span><span>${i.owner ? esc(i.owner) : '<span class="muted">Nobody yet</span>'}</span>
        <span>Last action</span><span>${i.lastAction ? `${esc(i.lastAction.what)} · ${esc(ago(i.lastAction.at))}` : '–'}</span>
        <span>Source</span><span>${esc(i.source ? label(i.source).replace('protocol webhook', 'sent to Oslo') : 'Unknown')}</span></div>
      <details class="os-evidence"><summary>Evidence (${i.evidence.length})</summary>${i.evidence.map(e => `<div>${esc(when(e.at))} · ${esc(e.what)} <span class="muted">· ${esc(label(e.source).replace('protocol webhook', 'sent to Oslo'))}</span></div>`).join('') || '<div class="muted">No events yet.</div>'}</details>
      <div class="os-actions"><button class="btn" data-open="${esc(i.key)}" data-wallet="${esc(i.email ? 'email:' + i.email : '')}">Assign or move stage</button> <button class="btn" data-draft="${n}">Draft a reply</button></div>
      <div class="os-draft" hidden><textarea class="os-prompt" aria-label="Draft reply">${esc(draftFor(i, business))}</textarea>
        <p class="muted">Oslo never sends. Copy it, edit it and send it yourself.</p><button class="btn" data-copy-draft>Copy draft</button></div>
    </article>`).join('')}
    <p><button class="os-link" data-agent-task="drafts">Have my agent draft all of them →</button></p>${rules(esc, f)}`;
  el.querySelectorAll('[data-draft]').forEach(b => b.onclick = () => { const d = b.closest('article').querySelector('.os-draft'); d.hidden = !d.hidden; });
  el.querySelectorAll('[data-copy-draft]').forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(b.closest('.os-draft').querySelector('textarea').value); b.textContent = 'Copied'; } catch { b.closest('.os-draft').querySelector('textarea').select(); } });
  el.querySelectorAll('[data-open]').forEach(b => b.onclick = () => openPerson(b.dataset.wallet || null, b.dataset.open));
  bind(el, ctx);
}
const rules = (esc, f) => `<details class="os-rules"><summary class="muted">How follow-ups are chosen</summary><ul>${f.rules.map(r => `<li>${esc(r)}</li>`).join('')}</ul><p class="muted">${esc(f.note)}</p></details>`;

export async function renderWorking(el, ctx, window = '90') {
  const { api, esc } = ctx;
  const [w, sample] = await Promise.all([api('/api/working?window=' + window), hasSample(api)]);
  const choose = ['30', '90', '365', 'all'].map(v => `<button class="os-chip ${v === window ? 'on' : ''}" data-window="${v}">${v === 'all' ? 'All time' : v === '365' ? '12 months' : v + ' days'}</button>`).join('');
  if (!w.total.leads && !w.existing.customers) { el.innerHTML = `<div class="os-chips">${choose}</div>` + startHere(esc, 'See which sources bring people in, how many you talk to and how many become customers.'); bindWindow(el, ctx); return bind(el, ctx); }
  const range = window === 'all' ? 'All time' : `${when(w.since)} – ${when(w.until)}`;
  el.innerHTML = `${sampleBar(esc, sample)}<div class="os-chips">${choose}</div>
    <p class="os-hint">${esc(range)} · ${w.total.leads} new ${w.total.leads === 1 ? 'lead' : 'leads'} · percentages are of each source's leads</p>
    <div class="os-tile"><table class="os-table"><thead><tr><th>Source</th><th>Leads</th><th>Conversations</th><th>Customers</th><th>Spent</th></tr></thead><tbody>
      ${w.rows.map(r => `<tr><td>${esc(label(r.source))}</td><td>${r.leads}</td><td>${r.conversations} <span class="muted">· ${pct(r.conversations, r.leads)}</span></td><td>${r.customers} <span class="muted">· ${pct(r.customers, r.leads)}</span></td><td>${usd(r.revenue)}</td></tr>`).join('')}
      <tr class="os-total"><td>All sources</td><td>${w.total.leads}</td><td>${w.total.conversations} <span class="muted">· ${pct(w.total.conversations, w.total.leads)}</span></td><td>${w.total.customers} <span class="muted">· ${pct(w.total.customers, w.total.leads)}</span></td><td>${usd(w.total.revenue)}</td></tr>
    </tbody></table></div>
    <div class="os-tile"><h3>Existing customers</h3><p>${w.existing.customers} ${w.existing.customers === 1 ? 'customer' : 'customers'} from before this period · ${w.existing.activeInWindow} active in it. Counted separately, so they never inflate new-lead numbers.</p></div>
    <details class="os-rules"><summary class="muted">What the numbers mean</summary><ul>${Object.entries(w.definitions).map(([k, v]) => `<li><b>${esc(k)}</b>: ${esc(v)}</li>`).join('')}</ul><p class="muted">"Unknown" means the import had no source column. Ask your agent to add sources when you bring contacts in.</p></details>`;
  bindWindow(el, ctx); bind(el, ctx);
}
const bindWindow = (el, ctx) => el.querySelectorAll('[data-window]').forEach(b => b.onclick = () => renderWorking(el, ctx, b.dataset.window));

export async function renderLeads(el, ctx) {
  const { api, esc, prefs, saveIdeal } = ctx;
  const contacts = await api('/api/contacts');
  const found = contacts.filter(c => (c.tags || []).includes('research'));
  const ideal = prefs?.setup?.ideal || '';
  el.innerHTML = `<div class="os-tile"><h3>Your ideal customer</h3>
      <textarea class="os-ideal" maxlength="280" placeholder="e.g. Offices with 20 to 100 people within a mile of the shop that order coffee for meetings">${esc(ideal)}</textarea>
      <p><button class="btn" data-save-ideal>Save</button> <button class="btn primary" data-agent-task="leads">Have my agent find leads like this</button></p>
      <p class="muted">Your agent searches public sources and adds each match as an unverified prospect with its evidence, a link and the date. Nobody is contacted.</p></div>
    <div class="os-tile"><h3>Found by research ${found.length ? `<small class="muted">· ${found.length}</small>` : ''}</h3>
      ${found.length ? found.map(c => `<div class="os-lead"><b>${esc(c.company || c.name)}</b> <span class="os-tag todo">Unverified</span> <span class="muted">· added ${esc(when(c.created_at))}</span></div>`).join('')
        : '<p class="muted">None yet. New prospects stay separate from your existing customers and are marked unverified until you check them.</p>'}</div>`;
  el.querySelector('[data-save-ideal]').onclick = async e => { await saveIdeal(el.querySelector('.os-ideal').value.trim()); e.target.textContent = 'Saved'; };
  bind(el, ctx);
}

// --- Groups, ranking, this week: the same pages for every sector, in that sector's words -------------------------
const initials = n => String(n || '?').replace(/^Sample /, '').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
const face = (esc, m) => `<span class="os-face" style="background:${stageBg(m.key)}" title="${esc(m.name)}">${esc(initials(m.name))}</span>`;
const row = (esc, m, extra = '') => `<button class="os-mrow" data-open="${esc(m.key)}" data-wallet="${esc(m.wallet || '')}">${face(esc, m)}
  <span><b>${esc(m.name)}</b><small>${esc(m.company && !m.detail.includes(m.company) ? m.company + ' · ' : '')}${esc(m.why || m.detail)}</small></span>${extra}<span class="pill" style="background:${stageBg(m.stage)}">${esc(label(m.stage))}</span></button>`;
const bindOpen = (el, ctx) => el.querySelectorAll('[data-open]').forEach(b => b.onclick = () => ctx.openPerson(b.dataset.wallet || null, b.dataset.open));

// A contact table like Clay: tick rows (or all), then delete them. Deleting asks once more and says it can't be undone.
function contactTable(esc, rows) {
  return `<div class="os-tile os-ctable"><div class="os-cbar" hidden><span data-n></span><button class="btn" data-del>Delete</button><button class="os-link" data-clear>Clear</button></div>
    <table class="os-table"><thead><tr><th class="os-cb"><input type="checkbox" data-all aria-label="Select all"></th><th>Name</th><th>Details</th><th>Stage</th><th>Owner</th></tr></thead><tbody>
    ${rows.map(m => `<tr><td class="os-cb"><input type="checkbox" data-pick="${esc(m.key)}" aria-label="Select ${esc(m.name)}"></td>
      <td><button class="os-cname" data-open="${esc(m.key)}" data-wallet="${esc(m.wallet || '')}">${face(esc, m)}<b>${esc(m.name)}</b></button></td>
      <td class="muted">${esc(m.detail || '')}</td><td><span class="pill" style="background:${stageBg(m.stage)}">${esc(label(m.stage))}</span></td><td>${m.owner ? esc(m.owner) : '<span class="muted">–</span>'}</td></tr>`).join('')}
    </tbody></table></div>`;
}
function bindTable(el, ctx) {
  const t = el.querySelector('.os-ctable'); if (!t) return;
  const picks = [...t.querySelectorAll('[data-pick]')], bar = t.querySelector('.os-cbar'), del = t.querySelector('[data-del]');
  const chosen = () => picks.filter(x => x.checked).map(x => x.dataset.pick);
  const sync = () => { const n = chosen().length; bar.hidden = !n; t.querySelector('[data-n]').textContent = `${n} selected`; del.dataset.sure = ''; del.textContent = 'Delete'; t.querySelector('[data-all]').checked = n && n === picks.length; };
  picks.forEach(x => x.onchange = sync);
  t.querySelector('[data-all]').onchange = e => { picks.forEach(x => x.checked = e.target.checked); sync(); };
  t.querySelector('[data-clear]').onclick = () => { picks.forEach(x => x.checked = false); sync(); };
  del.onclick = async () => {
    const ids = chosen(); if (!ids.length) return;
    if (!del.dataset.sure) { del.dataset.sure = 'yes'; del.textContent = `Delete ${ids.length} for good? This can't be undone`; return; }
    del.disabled = true;
    try { const r = await ctx.api('/api/contacts/delete', { ids }); ctx.toast(`Deleted ${r.deleted} ${r.deleted === 1 ? 'contact' : 'contacts'}`); await ctx.changed(); }
    catch (e) { ctx.toast(e.message); del.disabled = false; }
  };
}

export async function renderAllContacts(el, ctx) {
  const { api, esc } = ctx;
  const [list, sample] = await Promise.all([api('/api/contacts'), hasSample(api), loadOrder(api)]);
  if (!list.length) { el.innerHTML = startHere(esc, 'Your contacts appear here. Your agent brings them in from a spreadsheet, a CRM or your phone.'); return bind(el, ctx); }
  const rows = list.map(c => ({ key: c.id, name: c.name || c.email || c.phone || 'Unnamed', wallet: c.email ? 'email:' + c.email : '', stage: c.stage, owner: c.owner,
    detail: [c.company, c.email, c.source && 'from ' + label(c.source), c.opted_out && 'do not contact'].filter(Boolean).join(' · ') }));
  el.innerHTML = `${sampleBar(esc, sample)}<p class="os-hint">${list.length}${list.length >= 1000 ? '+ (newest 1000)' : ''} contacts · tick rows to delete them</p>${contactTable(esc, rows)}`;
  bindOpen(el, ctx); bindTable(el, ctx); bind(el, ctx);
}

export async function renderGroups(el, ctx, open = null) {
  const { api, esc } = ctx;
  const [g, sample] = await Promise.all([api('/api/customer-groups'), hasSample(api), loadOrder(api)]);
  if (!g.total) { el.innerHTML = startHere(esc, `Groups sort your ${g.people.toLowerCase()} by what they do: new, regulars, big spenders, at risk, and people who haven't bought yet.`); return bind(el, ctx); }
  const sel = g.groups.find(x => x.id === open);
  el.innerHTML = `${sampleBar(esc, sample)}<p class="os-hint">${g.total} ${esc(g.people.toLowerCase())} · ${g.buyers} have bought from you</p>
    <div class="os-groups">${g.groups.map(x => `<button class="os-tile os-group ${x.id === open ? 'on' : ''}" data-group="${x.id}">
      <span class="os-count">${x.count}</span><b>${esc(x.name)}</b><small>${esc(x.rule)}</small>
      <span class="os-faces">${x.members.slice(0, 5).map(m => face(esc, m)).join('')}${x.count > 5 ? `<small>+${x.count - 5}</small>` : ''}</span></button>`).join('')}</div>
    ${sel ? `<div class="os-tile"><h3>${esc(sel.name)} <small class="muted">· ${sel.count}${sel.count > 50 ? ', showing 50' : ''}</small></h3><p class="muted">${esc(sel.rule)}</p>
</div>${sel.members.length ? contactTable(esc, sel.members) : '<p class="muted">Nobody right now.</p>'}` : ''}
    <p class="muted">${esc(g.note)} <button class="os-link" data-agent-task="channel">Add a group with my agent →</button></p>`;
  el.querySelectorAll('[data-group]').forEach(b => b.onclick = () => renderGroups(el, ctx, b.dataset.group === open ? null : b.dataset.group));
  bindOpen(el, ctx); bindTable(el, ctx); bind(el, ctx);
}

export async function renderRanking(el, ctx, list = 'customers', by = 'value', chosen = false) {
  const { api, esc } = ctx;
  const [r, sample] = await Promise.all([api(`/api/ranking?list=${list}&by=${by}`), hasSample(api), loadOrder(api)]);
  const tabs = `<div class="os-chips">${[['customers', r.people], ['prospects', 'Prospects']].map(([id, t]) => `<button class="os-chip ${id === list ? 'on' : ''}" data-list="${id}">${esc(t)}</button>`).join('')}
    ${list === 'customers' ? `<span class="os-sep"></span>${[['value', 'Value'], ['recent', 'Recent'], ['risk', 'At risk']].map(([id, t]) => `<button class="os-chip ${id === by ? 'on' : ''}" data-by="${id}">${t}</button>`).join('')}` : ''}</div>`;
  // Contacts but no purchases yet (a protocol before launch, a new agency): open on prospects instead.
  if (!r.total && list === 'customers' && !chosen && (await api('/api/agent')).counts.contacts) return renderRanking(el, ctx, 'prospects', 'value');
  if (!r.total) {
    const hasContacts = list === 'customers' && (await api('/api/agent')).counts.contacts;
    el.innerHTML = tabs + (hasContacts ? `<div class="os-tile"><h3>No purchases yet</h3><p class="muted">This ranks ${esc(r.people.toLowerCase())} who have bought from you. It fills in once your orders, bookings, payments or trades reach Oslo. Activity elsewhere shows under Prospects.</p><button class="btn" data-agent-task="events">Send purchases with my agent</button></div>`
      : list === 'customers' ? startHere(esc, `Your ${r.people.toLowerCase()} ranked by what they spend, how recently they came and who's slipping away. It fills in once orders, bookings or payments reach Oslo.`)
      : `<div class="os-tile"><h3>No prospects yet</h3><p class="muted">Prospects are contacts who haven't bought yet, ranked by activity your agent sends in from elsewhere and whether you can reach them.</p><button class="btn" data-agent-task="leads">Find prospects with my agent</button></div>`);
  } else {
    el.innerHTML = `${sampleBar(esc, sample)}${tabs}<p class="os-hint">${r.total} ${list === 'customers' ? esc(r.people.toLowerCase()) : 'prospects'}${r.total > r.rows.length ? `, top ${r.rows.length}` : ''} · ${esc(r.how)}</p>
      <div class="os-tile os-mlist">${r.rows.map(m => row(esc, m, `<span class="os-rank">${list === 'prospects' ? `<b>${m.score}</b>/100` : '#' + m.rank}</span>`)).join('')}</div>`;
  }
  el.querySelectorAll('[data-list]').forEach(b => b.onclick = () => renderRanking(el, ctx, b.dataset.list, 'value', true));
  el.querySelectorAll('[data-by]').forEach(b => b.onclick = () => renderRanking(el, ctx, list, b.dataset.by, true));
  bindOpen(el, ctx); bind(el, ctx);
}

export async function renderWeek(el, ctx) {
  const { api, esc } = ctx;
  const [w, cfg, sample] = await Promise.all([api('/api/week'), api('/api/config'), hasSample(api)]);
  ORDER = cfg.stages;
  const total = Object.values(w.stages).reduce((a, b) => a + b, 0);
  if (!total) { el.innerHTML = startHere(esc, `Every week: ${w.money.toLowerCase()}, new ${w.people.toLowerCase()}, who came back and who you contacted, against the week before.`); return bind(el, ctx); }
  const fmt = (m, v) => m.kind === 'money' ? usd(v) : String(v);
  const delta = m => m.previous == null ? '' : m.value === m.previous ? 'same as last week' : `${m.value > m.previous ? 'up' : 'down'} from ${fmt(m, m.previous)}`;
  const order = [...cfg.stages.filter(s => w.stages[s]), ...Object.keys(w.stages).filter(s => !cfg.stages.includes(s))];
  el.innerHTML = `${sampleBar(esc, sample)}<p class="os-hint">${esc(when(w.since))} – ${esc(when(w.until))}</p>
    <div class="os-metrics">${w.metrics.map(m => `<div class="os-tile os-metric"><small>${esc(m.label)}</small><b>${esc(fmt(m, m.value))}</b><span class="muted">${esc(delta(m))}</span></div>`).join('')}</div>
    <div class="os-tile"><h3>Where everyone is</h3><div class="os-stagebar">${order.map(s => `<span style="flex:${w.stages[s]};background:${stageBg(s)}" title="${esc(label(s))}: ${w.stages[s]}"></span>`).join('')}</div>
      <div class="os-stagekey">${order.map(s => `<span><i style="background:${stageBg(s)}"></i>${esc(label(s))} <b>${w.stages[s]}</b></span>`).join('')}</div></div>
    <p class="muted">${esc(w.note)}</p>`;
  bind(el, ctx);
}

// Where data lives, what an agent can see, how to disconnect, and a backup file.
export async function showYourData({ panel, api, esc, toast }) {
  const [info, check] = await Promise.all([api('/api/agent'), api('/api/agent-check')]);
  const local = info.workspace.storage.kind === 'local';
  panel(`<h3>Your data</h3>
    <div class="os-kv"><span>Where it lives</span><span>${local ? `On this computer: <code>${esc(info.workspace.storage.dir)}</code>` : 'Your Postgres database (DATABASE_URL in app/.env)'}</span>
      <span>What's in it</span><span>${info.counts.contacts} contacts · ${info.counts.events} events</span>
      <span>Online?</span><span>No. Oslo runs on this computer at <code>${esc(location.origin)}</code>. Nothing is sent anywhere unless you or your agent connect a tool.</span></div>
    <h4>What a connected agent can see</h4>
    <p class="muted">A coding agent on this computer can call Oslo's API, so it can read and change anything here while it runs. Its check-in shares only the workspace name and counts. Contact details need an explicit request, and every task asks before changing anything.</p>
    <div class="os-check ${check ? 'ok' : ''}">${check ? `Last check: <b>${esc(check.agent)}</b> · ${esc(new Date(check.at).toLocaleString())}` : 'No agent has checked in.'}</div>
    <h4>Disconnect</h4>
    <p class="muted">Close the agent's session: Oslo has no account link to revoke. To stop tools sending events, delete <code>OSLO_PROTOCOL_EVENTS_KEY</code> from <code>app/.env</code> and restart, and a new key is made. Disconnect agent-built tools from Connect a tool. Stop Oslo with <code>node scripts/launch.mjs --stop</code>.</p>
    <p>${check ? '<button class="btn" data-forget>Forget the last agent check</button>' : ''}</p>
    <h4>Backup</h4>
    <p class="muted">One file with your contacts, stages, notes, events, tool details and settings. Restore it into an empty workspace with your agent.</p>
    <p><button class="btn primary" data-export>Download backup</button> <button class="btn" data-agent-task="backup">Restore with my agent</button></p>`);
  const root = document.querySelector('#panel');
  root.querySelector('[data-export]').onclick = async () => {
    const data = await api('/api/export');
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' })),
      download: `oslo-backup-${new Date().toISOString().slice(0, 10)}.json` });
    a.click(); URL.revokeObjectURL(a.href); toast(`Backup saved: ${data.counts.contacts} contacts, ${data.counts.events} events`);
  };
  root.querySelector('[data-forget]')?.addEventListener('click', async () => { await api('/api/agent-check', { action: 'forget' }); showYourData({ panel, api, esc, toast }); });
  root.querySelector('[data-agent-task]').onclick = () => document.dispatchEvent(new CustomEvent('oslo:task', { detail: 'backup' }));
}

async function hasSample(api) { return (await api('/api/contacts')).some(c => (c.tags || []).includes('sample')); }
function bind(el, ctx) {
  el.querySelectorAll('[data-sample]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    try { const r = await ctx.api('/api/sample', { action: b.dataset.sample }); ctx.toast(b.dataset.sample === 'load' ? `Sample loaded: ${r.contacts} people, ${r.events} orders` : `Sample removed`); await ctx.changed(); }
    catch (e) { ctx.toast(e.message); b.disabled = false; }
  });
  el.querySelectorAll('[data-agent-task]').forEach(b => b.onclick = () => ctx.task(b.dataset.agentTask));
}
