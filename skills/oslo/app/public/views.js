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
    <p><button class="btn primary" data-sample="load">Explore Hyperliquid</button> <button class="btn" data-agent-task="contacts">Use my own data with my agent</button></p>
    <p class="muted">Explore a fictional Hyperliquid team. Its data stays separate from your workspace.</p></div>`;
}
const sampleBar = (esc, on) => on ? `<div class="os-sample-bar"><span>Sample data is on. These people are fictional.</span><button class="os-link" data-sample="remove">Remove sample</button></div>` : '';

function draftFor(item, business) {
  const first = (item.name || '').replace(/^Sample /, '').split(' ')[0] || 'there';
  const sign = business ? `\n\n${business}` : '';
  if (item.draft === 'thanks') return `Hi ${first}, thanks for trying us out. Was there anything you found confusing or wanted help with?${sign}`;
  if (item.draft === 'back') return `Hi ${first}, it's been a while! What could we improve to make it worth coming back?${sign}`;
  return `Hi ${first}, just following up on our last conversation. Is this still something you're interested in? Happy to answer any questions.${sign}`;
}

export async function renderFollowups(el, ctx) {
  const { api, esc, openPerson, business } = ctx;
  el.onoslochange = () => renderFollowups(el, ctx);
  const [f, info] = await Promise.all([api('/api/followups?limit=50'), api('/api/agent'), loadOrder(api)]);
  const sample = await hasSample(api);
  if (!f.items.length) {
    el.innerHTML = info.counts.contacts ? `${sampleBar(esc, sample)}<div class="os-tile"><h3>You're caught up</h3><p class="muted">Nobody needs a follow-up by these rules right now.</p><p><button class="btn" data-goto="outreachlist">See who to reach next</button></p>${rules(esc, f)}</div>`
      : startHere(esc, 'Follow-ups appear when you have contacts or customers: who to reach out to, why, and what to say.');
    return bind(el, ctx);
  }
  el.innerHTML = `${sampleBar(esc, sample)}<p class="os-hint">${f.items.length === f.total ? f.total : 'First '+f.items.length+' of '+f.total} ${f.total === 1 ? 'follow-up' : 'follow-ups'} · sorted by priority</p>
    ${f.items.map((i, n) => `<article class="os-tile os-follow" data-i="${n}">
      <div class="os-follow-top"><b>${esc(i.name)}</b>${i.company ? `<span class="muted">${esc(i.company)}</span>` : ''}<span class="pill" style="background:${stageBg(i.stage)}">${esc(label(i.stage))}</span></div>
      <p class="os-reason">${esc(i.reason)}</p>
      <div class="os-kv"><span>Next step</span><span><b>${esc(i.next)}</b></span>
        <span>Owner</span><span>${i.owner ? esc(i.owner) : '<span class="muted">Nobody yet</span>'}</span>
        <span>Last action</span><span>${i.lastAction ? `${esc(i.lastAction.what)} · ${esc(ago(i.lastAction.at))}` : '–'}</span>
        <span>Source</span><span>${esc(i.source ? label(i.source).replace('protocol webhook', 'sent to Oslo') : 'Unknown')}</span></div>
      <details class="os-evidence"><summary>Evidence (${i.evidence.length})</summary>${i.evidence.map(e => `<div>${esc(when(e.at))} · ${esc(e.what)} <span class="muted">· ${esc(label(e.source).replace('protocol webhook', 'sent to Oslo'))}</span></div>`).join('') || '<div class="muted">No events yet.</div>'}</details>
      <div class="os-actions"><button class="btn" data-open="${esc(i.key)}" data-wallet="${esc(i.activityWallet || (i.email ? 'email:' + i.email : ''))}">Assign or move stage</button> <button class="btn" data-draft="${n}">Draft a reply</button></div>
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
    <div class="os-tile"><table class="os-table"><thead><tr><th>Source</th><th>Leads</th><th>Conversations</th><th>Users</th><th>Volume</th></tr></thead><tbody>
      ${w.rows.map(r => `<tr><td>${esc(label(r.source))}</td><td>${r.leads}</td><td>${r.conversations} <span class="muted">· ${pct(r.conversations, r.leads)}</span></td><td>${r.customers} <span class="muted">· ${pct(r.customers, r.leads)}</span></td><td>${usd(r.revenue)}</td></tr>`).join('')}
      <tr class="os-total"><td>All sources</td><td>${w.total.leads}</td><td>${w.total.conversations} <span class="muted">· ${pct(w.total.conversations, w.total.leads)}</span></td><td>${w.total.customers} <span class="muted">· ${pct(w.total.customers, w.total.leads)}</span></td><td>${usd(w.total.revenue)}</td></tr>
    </tbody></table></div>
    <div class="os-tile"><h3>Existing users</h3><p>${w.existing.customers} ${w.existing.customers === 1 ? 'customer' : 'customers'} from before this period · ${w.existing.activeInWindow} active in it. Counted separately, so they never inflate new-lead numbers.</p></div>
    <details class="os-rules"><summary class="muted">How Oslo counts leads</summary><ul>${Object.entries(w.definitions).map(([k, v]) => `<li><b>${esc(k)}</b>: ${esc(v)}</li>`).join('')}</ul><p class="muted">"Unknown" means the import had no source column. Ask your agent to add sources when you bring contacts in.</p></details>`;
  bindWindow(el, ctx); bind(el, ctx);
}
const bindWindow = (el, ctx) => el.querySelectorAll('[data-window]').forEach(b => b.onclick = () => renderWorking(el, ctx, b.dataset.window));

export async function renderLeads(el, ctx) {
  const { api, esc, prefs, saveIdeal } = ctx;
  const contacts = await api('/api/contacts');
  const found = contacts.filter(c => (c.tags || []).includes('research'));
  const ideal = prefs?.setup?.ideal || '';
  el.innerHTML = `<div class="os-tile"><h3>Your ideal customer</h3>
      <textarea class="os-ideal" maxlength="280" placeholder="e.g. Perps protocols that could integrate our exchange">${esc(ideal)}</textarea>
      <p><button class="btn" data-save-ideal>Save</button> <button class="btn primary" data-agent-task="leads">Have my agent find leads like this</button></p>
      <p class="muted">Your agent searches public sources and adds each match as an unverified prospect with its evidence, a link and the date. Nobody is contacted.</p></div>
    ${ctx.crypto ? '<div class="os-tile"><h3>Hyperliquid</h3><p class="muted">Check a trade or identify a vault leader before adding a prospect.</p><button class="btn" data-goto="discover">Browse traders</button> <button class="btn" data-goto="vaults">Browse vaults</button></div>' : ''}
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
const bindOpen = (el, ctx) => el.querySelectorAll('[data-open]').forEach(b => { b.onclick = () => ctx.openPerson(b.dataset.wallet || null, b.dataset.open); if (b.tagName === 'ARTICLE') b.onkeydown = e => { if (e.key === 'Enter') b.onclick(); }; });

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
  // The public example does not allow deleting contacts.
  if (ctx.paper) del.hidden = true;
  const chosen = () => picks.filter(x => x.checked).map(x => x.dataset.pick);
  const all = t.querySelector('[data-all]');
  const sync = () => { const n = chosen().length; bar.hidden = !n; t.querySelector('[data-n]').textContent = `${n} selected`; del.dataset.sure = ''; del.textContent = 'Delete'; all.checked = n > 0 && n === picks.length; all.indeterminate = n > 0 && n < picks.length; };
  picks.forEach(x => x.onchange = sync);
  all.onchange = e => { picks.forEach(x => x.checked = e.target.checked); sync(); };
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
  el.onoslochange = () => renderAllContacts(el, ctx);
  const [list] = await Promise.all([api('/api/contacts'), loadOrder(api)]);
  const sample = list.some(c => c.tags?.includes('sample'));
  if (!list.length) { el.innerHTML = startHere(esc, 'Your contacts appear here. Your agent brings them in from a spreadsheet, a CRM or your phone.'); return bind(el, ctx); }
  const rows = list.map(c => ({ key: c.id, name: c.name || c.email || c.phone || 'Unnamed', stage: c.stage, owner: c.owner,
    detail: [c.company, c.email, c.source && 'from ' + label(c.source), c.opted_out && 'do not contact'].filter(Boolean).join(' · ') }));
  el.innerHTML = `${sampleBar(esc, sample)}<p class="os-hint">${ctx.paper?'Team shortlist · ':''}${list.length}${list.length >= 1000 ? '+ (newest 1000)' : ''} contacts${ctx.paper ? "" : " · tick rows to delete them"}</p>${contactTable(esc, rows)}`;
  bindOpen(el, ctx); bindTable(el, ctx); bind(el, ctx);
}

// Illustrative Hyperliquid overview only. Actual group membership and imports stay untouched.
const overview = new Map(Object.entries({
 'New users':36200,'Power users':96840,'Top volume':400000,'Going quiet':186400,
 'In conversation':3640,'Not activated':48000,'Market makers':1850,
 'BTC traders':214800,'HYPE traders':156400,'RWA traders':48500,'Hypurr holders':612
}));
export async function renderGroups(el, ctx, open = null) {
  const selection = open;
  el.onoslochange = () => renderGroups(el, ctx, selection);
  const only = open && typeof open === 'object' ? open.only : null;
  if (only) open = only;
  const { api, esc } = ctx;
  const [g, sample] = await Promise.all([api('/api/customer-groups'), hasSample(api), loadOrder(api)]);
  if (!g.total) { el.innerHTML = startHere(esc, `After you import contacts, group them by activity, volume and first use.`); return bind(el, ctx); }
  const groupSize = x => ctx.paper && overview.has(x.name) ? overview.get(x.name).toLocaleString('en-US') : x.count;
  const sel = g.groups.find(x => x.id === open);
  if (only) {
    if (!sel) { el.innerHTML = '<p class="os-empty">This group no longer exists. Rename or remove the channel.</p>'; return; }
    el.innerHTML = `<p class="os-hint">${ctx.paper ? "Team shortlist · " : ""}${sel.count} ${esc(g.people.toLowerCase())} · ${esc(sel.rule)}${sel.count > 50 ? ' · showing 50' : ''}</p>${sel.members.length ? contactTable(esc, sel.members) : ctx.paper ? '<p class="muted">No matching contacts on the team shortlist. The overview shows simulated totals.</p>' : '<p class="muted">Nobody right now.</p>'}`;
    bindOpen(el, ctx); bindTable(el, ctx); return;
  }
  el.innerHTML = `${sampleBar(esc, sample)}<p class="os-hint">${ctx.paper ? '2,048,000 contacts · 2,000,000 traders · 48,000 prospects · Simulated totals' : `${g.total} ${esc(g.people.toLowerCase())} · ${g.buyers} with a recorded activation`}</p>
    <div class="os-groups">${g.groups.map(x => `<button class="os-tile os-group ${x.id === open ? 'on' : ''}" data-group="${x.id}">
      <span class="os-count">${groupSize(x)}</span><b>${ctx.pinned?.(x.id) ? '<i class="os-hash">#</i> ' : ''}${esc(x.name)}</b><small>${esc(x.rule)}</small>
      <span class="os-faces">${x.members.slice(0, 5).map(m => face(esc, m)).join('')}${!ctx.paper && x.count > 5 ? `<small>+${x.count - 5}</small>` : ''}</span></button>`).join('')}</div>
    ${sel ? `<div class="os-tile" data-group-detail><h3>${esc(sel.name)} <small class="muted">· ${ctx.paper?'Team shortlist · ':''}${sel.count}${sel.count > 50 ? ', showing 50' : ''}</small></h3><p class="muted">${esc(sel.rule)}</p>
      <p>${ctx.pinned?.(sel.id) ? '<span class="os-tag">In Channels</span>' : `<button class="btn" data-pin="${esc(sel.id)}">Pin as a channel</button>`}</p>
</div>${sel.members.length ? contactTable(esc, sel.members) : ctx.paper ? '<p class="muted">No matching contacts on the team shortlist. The overview shows simulated totals.</p>' : '<p class="muted">Nobody right now.</p>'}` : ''}
    <p class="muted">${ctx.paper?'Groups overlap. Open a group to see examples from the team shortlist.':esc(g.note)} <button class="os-link" data-agent-task="channel">Add a group with my agent →</button></p>`;
  el.querySelectorAll('[data-group]').forEach(b => b.onclick = async () => {
    await renderGroups(el, ctx, b.dataset.group === open ? null : b.dataset.group);
    el.querySelector('[data-group-detail]')?.scrollIntoView({block:'center'});
  });
  el.querySelector('[data-pin]')?.addEventListener('click', async e => {
    const button = e.currentTarget;
    button.disabled = true;
    try { await ctx.pinGroup(sel); } finally { button.disabled = false; }
  });
  bindOpen(el, ctx); bindTable(el, ctx); bind(el, ctx);
}

export async function renderRanking(el, ctx, list = 'customers', by = 'value', chosen = false) {
  const { api, esc } = ctx;
  if (!chosen && list === 'customers' && (await api('/api/organize')).priority?.factors?.length) list = 'priority';
  const [r, sample] = await Promise.all([api(`/api/ranking?list=${list}&by=${by}`), hasSample(api), loadOrder(api)]);
  const tabs = `<div class="os-chips">${[['priority', 'Priority'], ['customers', r.people], ['prospects', 'Prospects']].map(([id, t]) => `<button class="os-chip ${id === list ? 'on' : ''}" data-list="${id}">${esc(t)}</button>`).join('')}
    ${list === 'customers' ? `<span class="os-sep"></span>${[['value', 'Value'], ['recent', 'Recent'], ['risk', 'At risk']].map(([id, t]) => `<button class="os-chip ${id === by ? 'on' : ''}" data-by="${id}">${t}</button>`).join('')}` : ''}</div>`;
  // Contacts but no purchases yet (a protocol before launch, a new agency): open on prospects instead.
  if (!r.total && list === 'customers' && !chosen && (await api('/api/agent')).counts.contacts) return renderRanking(el, ctx, 'prospects', 'value');
  if (!r.total) {
    const hasContacts = list === 'customers' && (await api('/api/agent')).counts.contacts;
    el.innerHTML = tabs + (hasContacts ? `<div class="os-tile"><h3>No activations yet</h3><p class="muted">This list fills in after your first verified activation.</p><button class="btn" data-agent-task="events">Connect my protocol</button></div>`
      : list === 'customers' ? startHere(esc, `See users ranked by protocol volume, recency and how long they’ve been away.`)
      : `<div class="os-tile"><h3>No prospects yet</h3><p class="muted">Prospects are contacts with no recorded activation, ranked by activity your agent sends in from elsewhere and whether you can reach them.</p><button class="btn" data-agent-task="leads">Find prospects with my agent</button></div>`);
  } else {
    el.innerHTML = `${sampleBar(esc, sample)}${tabs}<p class="os-hint">${r.total} ${list === 'customers' ? esc(r.people.toLowerCase()) : list === 'priority' ? 'contacts' : 'prospects'}${r.total > r.rows.length ? `, top ${r.rows.length}` : ''} · ${esc(r.how)}</p>
      <div class="os-tile os-mlist">${r.rows.map(m => row(esc, m, `<span class="os-rank">${list !== 'customers' ? `<b>${m.score}</b>/100` : '#' + m.rank}</span>`)).join('')}</div>`;
  }
  el.querySelectorAll('[data-list]').forEach(b => b.onclick = () => renderRanking(el, ctx, b.dataset.list, 'value', true));
  el.querySelectorAll('[data-by]').forEach(b => b.onclick = () => renderRanking(el, ctx, list, b.dataset.by, true));
  bindOpen(el, ctx); bind(el, ctx);
}

// Outreach, like Oslo Mori: segment chips, a stage strip, then one table (name, fit, value, stage). Best fit first.
// Click a person for their card and next steps. Stage pills show where each person is; users are marked.
export async function renderOutreach(el, ctx, segment = 'everyone', stage = null) {
  const { api, esc } = ctx;
  const q = new URLSearchParams({ segment, ...(stage ? { stage } : {}) });
  const request = el.outreachRequest = Symbol();
  const [r, sample] = await Promise.all([api('/api/outreach?' + q), hasSample(api), loadOrder(api)]);
  if (request !== el.outreachRequest) return;
  const extra = r.segments.filter(x => x.id.includes(':'));
  const chips = `<div class="os-chips os-segments">${r.segments.filter(x => !x.id.includes(':') && (x.count || x.id === r.segment || ['everyone','users','notyet'].includes(x.id))).map(x => `<button class="os-chip ${x.id === r.segment ? 'on' : ''}" aria-pressed="${x.id === r.segment}" data-seg="${esc(x.id)}">${esc(x.name)} <small>${x.count}</small></button>`).join('')}
    ${extra.length ? `<select aria-label="Groups and tags" class="os-chip ${r.segment.includes(':') ? 'on' : ''}" data-group-filter><option value="everyone">Groups &amp; tags</option>${extra.map(x => `<option value="${esc(x.id)}" ${x.id === r.segment ? 'selected' : ''}>${esc(x.name)} (${x.count})</option>`).join('')}</select>` : ''}</div>`;
  const order = [...ORDER.filter(s => r.stages[s]), ...Object.keys(r.stages).filter(s => !ORDER.includes(s))];
  const strip = order.length > 1 ? `<div class="os-stagestrip">${order.map(s => `<button class="pill ${stage === s ? 'on' : ''}" style="--stage:${stageBg(s)}" aria-pressed="${stage === s}" data-stage="${esc(s)}">${esc(label(s))} <b>${r.stages[s]}</b></button>`).join('')}${stage ? '<button class="os-link" data-stage="">All stages</button>' : ''}</div>` : '';
  if (!r.total && segment === 'everyone' && !stage) { el.innerHTML = startHere(esc, `Everyone you could reach, best fit first, with what they're worth and the stage they're at.`); return bind(el, ctx); }
  el.innerHTML = `${sampleBar(esc, sample)}${chips}${strip}
    ${r.total > r.rows.length ? `<p class="os-hint">Showing the top ${r.rows.length} of ${r.total} by fit.</p>` : ''}
    ${r.rows.length ? `<div class="os-otable" role="table"><div class="os-orow os-ohead" role="row"><span>${ctx.paper?'Shortlist':'Name'} · ${r.total}</span><span>Fit ↓</span><span>Value</span><span>Stage</span><span class="os-owner">Owner</span></div>
    ${r.rows.map(m => `<button class="os-orow" role="row" data-open="${esc(m.key)}" data-wallet="${esc(m.wallet || '')}">
      <span class="os-oname">${face(esc, m)}<span><b>${esc(m.name)}</b><small>${m.followup ? `<em>${esc(m.followup)}</em>` : [m.handle && m.name !== '@' + m.handle ? '@' + esc(m.handle) : '', m.company ? esc(m.company) : '', m.user && m.detail ? esc(m.detail) : m.wallet && !m.wallet.startsWith('email:') ? esc(m.wallet.split(':').pop().replace(/^(.{9}).*(.{4})$/, '$1…$2')) : ''].filter(Boolean).join(' · ') || (m.user ? esc(m.detail || '') : '')}</small></span></span>
      <span title="${esc(m.why)}"><i class="os-fit ${m.fit >= 70 ? 'hi' : m.fit >= 40 ? 'mid' : ''}">${m.fit}<small>/100</small></i></span>
      <span title="${esc(m.valueKind)}">${usd(m.value)}${m.value ? `<small>${esc(m.valueKind)}</small>` : ''}</span>
      <span><span class="pill" style="--stage:${stageBg(m.stage)};background:var(--stage)">${esc(label(m.stage))}</span><small class="os-user">${m.user ? esc(r.people.replace(/s$/, '').toLowerCase()) : ''}</small><small class="os-narrow-owner">${esc(m.owner || 'Unassigned')}</small></span>
      <span class="os-owner ${m.owner ? '' : 'muted'}">${esc(m.owner || 'Unassigned')}</span></button>`).join('')}</div>`
    : '<p class="os-empty">Nobody here right now.</p>'}
    <details class="os-how"><summary class="muted">How fit and value work</summary><p class="muted">${esc(r.how)}</p></details>
    <p><button class="btn" data-goto="leads">Find new people like your best ${esc(r.people.toLowerCase())}</button></p>`;
  el.onoslochange = () => renderOutreach(el, ctx, r.segment, stage);
  el.querySelector('[data-group-filter]')?.addEventListener('change', e => renderOutreach(el, ctx, e.target.value));
  el.querySelectorAll('[data-seg]').forEach(b => b.onclick = () => renderOutreach(el, ctx, b.dataset.seg, null));
  el.querySelectorAll('[data-stage]').forEach(b => b.onclick = () => renderOutreach(el, ctx, r.segment, b.dataset.stage === stage ? null : b.dataset.stage || null));
  bindOpen(el, ctx); bind(el, ctx);
}

export async function renderMarkets(el, ctx, channel) {
  const {api, esc} = ctx;
  if (channel === 'competitor-fees') {
    el.innerHTML = `<div class="os-market-report">
      <h3>Cost of a ${usd(200000)} BTC perp trade</h3>
      <p class="os-hint">Compare taker orders of the same size at the same time and fee tier. Keep funding separate.</p>
      <div class="os-tile os-cost">
        <small>Worked example · fictional quote</small>
        <div class="os-cost-line"><span>Trading fee</span><b>3 bps</b><span>$60</span></div>
        <div class="os-cost-line"><span>Slippage</span><b>2 bps</b><span>$40</span></div>
        <div class="os-cost-line"><b>Execution cost</b><b>5 bps</b><b>$100</b></div>
      </div>
      <h3>Venue comparison</h3>
      <div class="os-tile os-cost">${['Hyperliquid','dYdX','GMX'].map(name=>`<div class="os-quote"><b>${name}</b><span>Quote needed</span></div>`).join('')}</div>
      <p class="os-hint">Awaiting comparable fee and execution data.</p></div>`;
    return;
  }
  const {snapshot, trades} = await api('/api/hyperliquid-example');
  const docs = 'https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint/perpetuals';
  const metric = (label, value) => `<div><small>${label}</small><b>${value}</b></div>`;
  const measure = (value, total) => `<td>${usd(value)}<span class="os-market-bar" aria-hidden="true"><i style="width:${Math.min(100,100*value/total)}%"></i></span></td>`;
  el.innerHTML = `<div class="os-market-report">
    <p class="os-hint">${channel ? 'Hyperliquid baseline · ' : ''}Public market snapshot · ${esc(snapshot.at)} · <a href="${docs}">Hyperliquid API</a></p>
    <div class="os-tile os-figures">${metric('24h perp volume',usd(snapshot.volume))}${metric('Open interest',usd(snapshot.oi))}</div>
    <div class="os-tile os-market-list"><table aria-label="Selected perpetual markets">
      <thead><tr><th scope="col">Market</th><th scope="col">24h volume</th><th scope="col">Open interest</th></tr></thead>
      <tbody>${snapshot.markets.map(m => `<tr><th scope="row">${esc(m.market)}-PERP</th>${measure(m.volume,snapshot.volume)}${measure(m.oi,snapshot.oi)}</tr>`).join('')}</tbody>
    </table><small>Bars show each market’s share of the default perp DEX total. Open interest uses mark prices.</small></div>
    ${channel ? '<p>Compare dYdX and GMX using the same 24-hour window and open interest timestamp.</p><p class="muted">Awaiting comparable venue data.</p>' : `
    <h3>Simulated audience · last 7 days</h3>
    <div class="os-tile os-figures">${metric('Active trader wallets','183,000')}${metric('Depositing wallets','57,800')}</div>
    <h3>Team shortlist · example trades</h3>
    <div class="os-feed">${trades.map(t=>`<button class="os-trade" data-open="${esc(t.wallet_id)}" data-wallet="${esc(t.wallet_id)}"><b>${esc(t.wallet_id.split(':').pop().replace(/^(.{9}).*(.{4})$/,'$1…$2'))}</b> traded <strong>${usd(t.usd)}</strong> in <strong style="white-space:nowrap">${esc(t.asset)}-PERP</strong><small>${esc(ago(t.at))}</small></button>`).join('') || '<p class="os-hint">No trades on the shortlist in the last seven days.</p>'}</div>`}
    </div>`;
  bindOpen(el,ctx);
}

export async function renderWeek(el, ctx) {
  if (ctx.paper) return renderMarkets(el,ctx);
  const { api, esc } = ctx;
  const [w, cfg, sample] = await Promise.all([api('/api/week'), api('/api/config'), hasSample(api)]);
  ORDER = cfg.stages;
  const total = Object.values(w.stages).reduce((a, b) => a + b, 0);
  if (!total) { el.innerHTML = startHere(esc, `Once you import activity, compare new users, returning users, volume and outreach with the week before.`); return bind(el, ctx); }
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

// --- Setup guide: six chapters from empty to useful. Each ticks itself off when Oslo can see the work is done. ----
export async function renderGuide(el, ctx, open = null) {
  const { api, esc } = ctx;
  const [g, info] = await Promise.all([api('/api/guide'), api('/api/agent')]);
  const cur = open || (info.simulated ? 'organize' : g.chapters.find(c => !c.done)?.id || 'yours');
  const body = await chapterBody(cur, ctx, info);
  el.innerHTML = `<p class="os-hint">${g.done} of ${g.total} steps complete. Pick up where you left off.</p>
    <div class="os-guidebar"><span style="width:${Math.round(100 * g.done / g.total)}%"></span></div>
    <ol class="os-guide">${g.chapters.map((c, n) => `<li class="os-tile ${c.done ? 'done' : ''} ${c.id === cur ? 'open' : ''}">
      <button class="os-ghead" aria-expanded="${c.id === cur}" data-ch="${c.id}"><i aria-hidden="true">${c.done ? '✓' : n + 1}</i><span><b>${esc(c.title)}</b><small>${esc(c.about)}</small></span><small class="muted">${ctx.paper && c.id==='contacts'?'2,048,000 simulated contacts':esc(c.detail)}</small></button>
      ${c.id === cur ? `<div class="os-gbody">${body}</div>` : ''}</li>`).join('')}</ol>`;
  el.querySelectorAll('[data-ch]').forEach(b => b.onclick = () => renderGuide(el, ctx, b.dataset.ch === cur ? '__none' : b.dataset.ch));
  const again = () => renderGuide(el, ctx, cur);
  el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => ({ invite:()=>document.querySelector('[data-os=team]')?.click(), agent: ctx.openAgent, tools: ctx.openTools, theme: () => { ctx.theme(); again(); } })[b.dataset.go]?.());
  // Organize: what matters (up to 3) and suggested groups.
  el.querySelectorAll('[data-factor]').forEach(b => b.onchange = () => { const on = el.querySelectorAll('[data-factor]:checked'); if (on.length > 3) { b.checked = false; ctx.toast('Choose up to three. Deselect one to replace it.'); }
    const source = el.querySelector('[data-source-choice]');
    if (source) source.hidden = !el.querySelector('[data-factor][value="source"]:checked'); });
  el.querySelector('[data-save-priority]')?.addEventListener('click', async e => {
    const factors = [...el.querySelectorAll('[data-factor]:checked')].map(x => x.value), source = el.querySelector('[data-psource]')?.value || null;
    try { await api('/api/organize', { action: 'priority', factors, source: factors.includes('source') ? source : null }); ctx.toast('Saved. Outreach now sorts by what matters to you.'); await ctx.changed(); } catch (err) { ctx.toast(err.message); }
  });
  el.querySelectorAll('[data-addgroup]').forEach(b => b.onclick = async () => { await api('/api/organize', { action: 'addGroup', group: JSON.parse(b.dataset.addgroup) }); ctx.toast('Group saved in Contacts'); await ctx.changed(); });
  el.querySelectorAll('[data-rmgroup]').forEach(b => b.onclick = async () => { await api('/api/organize', { action: 'removeGroup', id: b.dataset.rmgroup }); again(); });
  el.querySelector('[data-save-pipeline]')?.addEventListener('click',async()=>{
    const stages=el.querySelector('[data-pipeline]').value.split(',').map(x=>x.trim().toLowerCase().replace(/\s+/g,'_')).filter(Boolean);
    try {await api('/api/stages',{stages});ctx.toast('Pipeline saved');await ctx.changed();}catch(error){ctx.toast(error.message);}
  });
  el.querySelector('[data-save-alerts]')?.addEventListener('click', async () => { await api('/api/alerts', { on: [...el.querySelectorAll('[data-alert]:checked')].map(x => x.value) }); ctx.toast('Saved. Alerts show in Explore.'); await ctx.changed(); });
  el.querySelector('[data-finish]')?.addEventListener('click', async () => { await api('/api/guide', { action: 'finish' }); ctx.toast('Setup finished. Change anything any time.'); await ctx.changed(); });
  bindOpen(el, ctx); bind(el, ctx);
}

async function chapterBody(id, ctx, info) {
  const { api, esc } = ctx, btn = (attr, t, primary) => `<button class="btn ${primary ? 'primary' : ''}" ${attr}>${esc(t)}</button>`;
  if (id === 'backend') {
    const local = info.workspace.storage.kind === 'local';
    return `<div class="os-kv"><span>Storage</span><span>${info.simulated?'Temporary demo. Restarts clear all examples.':local ? `On this computer · <code>${esc(info.workspace.storage.dir)}</code>` : 'Shared Postgres database'}</span>
      <span>Agent</span><span>Use ChatGPT with Codex, Claude Code or a Groq-powered agent with terminal access. A chat window alone cannot run Oslo.</span></div>
      <p>${btn('data-agent-task="verify"', 'Copy setup task', true)} ${btn('data-agent-task="cloud"', 'Supabase or AWS setup')}</p>
      <p class="muted">A check-in confirms access at that moment. You can work locally and move to shared storage later.</p>`;
  }
  if (id === 'contacts') return `<p>Start with a CRM export, a spreadsheet or an approved email contact list. Preview five rows, duplicates and opt-outs before import. Use a wallet or stable account ID to match activity.</p>
      <p>${btn('data-agent-task="contacts"', 'Bring in contacts with my agent', true)} ${info.counts.contacts ? '' : btn('data-sample="load"', 'Open the Hyperliquid demo')}</p>`;
  if (id === 'organize') {
    const o = await api('/api/organize'), on = o.priority?.factors || [];
    const sources = o.suggestions.filter(x => x.field === 'source').map(x => x.value);
    return `<h4>1. How should Oslo rank contacts?</h4><p class="muted">Choose up to three factors for the fit score in Outreach.</p>
      <div class="os-tracks">${Object.entries(o.factors).map(([k, t]) => `<label><input type="checkbox" data-factor value="${k}" ${on.includes(k) ? 'checked' : ''}>${esc(t)}</label>`).join('')}</div>
      ${sources.length || o.priority?.source ? `<p class="muted" data-source-choice ${on.includes('source') ? '' : 'hidden'}>Priority source <select data-psource>${[...new Set([o.priority?.source, ...sources].filter(Boolean))].map(v => `<option ${v === o.priority?.source ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></p>` : ''}
      <p>${btn('data-save-priority', 'Save priorities', true)}</p>
      <h4>2. Save a group</h4><p class="muted">Open Contacts → Groups to pin a group as a channel.</p>
      ${o.groups.length ? `<div class="os-saved">${o.groups.map(x => `<span class="os-chip on">${esc(x.name)} <button class="os-x" data-rmgroup="${esc(x.id)}" aria-label="Remove ${esc(x.name)}">×</button></span>`).join('')}</div>` : ''}
      ${o.suggestions.length ? `<details class="os-suggestions" ${o.groups.length ? '' : 'open'}><summary>Suggested groups (${o.suggestions.length})</summary><div class="os-suggest">${o.suggestions.map(x => `<button class="os-chip" data-addgroup='${esc(JSON.stringify(x))}'>+ ${esc(x.name)} <b>${x.count}</b></button>`).join('')}</div></details>` : '<p class="muted">No suggestions yet. Bring in contacts with sources, tags or owners and they appear here.</p>'}
      <h4>3. Stages and owners</h4><p class="muted">${info.workspace.stages.filter(x=>x!=='excluded').map(x=>esc(label(x))).join(' → ')}. Assign an owner on each contact card.</p>
      <p>${btn('data-agent-task="stages"', 'Change stages with my agent')}</p>
      <details class="os-stage-edit"><summary>Edit stages</summary><label>Separate names with commas<input data-pipeline maxlength="480" value="${esc(info.workspace.stages.filter(x=>x!=='excluded').map(label).join(', '))}"></label>
      <small>Keep Prospect and Activated. Stages with contacts must stay until you move those contacts.</small>
      <p>${btn('data-save-pipeline','Save stages',true)}</p></details>`;
  }
  if (id === 'connectors') {
    const sector = (await api('/api/sectors')).find(x => x.name === info.workspace.sector);
    return `<p>Track <b>${esc(info.firstEvent?.event?.replaceAll('_',' ') || 'your first event')}</b> on <b>${esc(info.firstEvent?.source || 'your protocol')}</b>. Connect a read-only export, API or indexer. Check one authorized record before enabling sync. Arkham labels and activity elsewhere are research signals.</p>
      <p>${btn('data-agent-task="events"', 'Connect my protocol', true)} ${btn('data-agent-task="enrich"', 'Add Arkham or Nansen')} ${btn('data-go="tools"', 'See your sources')}</p>
      ${sector?.signals?.length ? `<p class="muted">Signals worth connecting for ${esc(sector.name.toLowerCase())}:</p><ul class="os-siglist">${sector.signals.map(([, n, a]) => `<li><b>${esc(n)}</b> <span class="muted">· ${esc(a)}</span></li>`).join('')}</ul>
` : ''}`;
  }
  if (id === 'triggers') {
    const a = await api('/api/alerts');
    return `<p>Choose what Oslo should flag. Alerts show in Explore, your feed. Oslo never contacts anyone.</p>
      <div class="os-tracks">${Object.entries(a.names).map(([k, t]) => `<label><input type="checkbox" data-alert value="${k}" ${a.on.includes(k) ? 'checked' : ''}>${esc(t)}</label>`).join('')}</div>
      <p>${btn('data-save-alerts', 'Save alerts', true)}</p>`;
  }
  return `<p>Pin a list to Home, add channels for your team and choose a theme. Your changes stay in this workspace.</p>
    <p>${info.simulated?'':btn('data-go="invite"', 'Invite teammates')} ${btn('data-agent-task="channel"', 'Add a channel or change Home with my agent')} ${btn('data-go="theme"', 'Switch light or dark')}</p>
    <p>${btn('data-finish', 'Finish setup', true)}</p><p class="muted">You can reopen this guide from Workspace setup.</p>`;
}

// Explore: one feed, like X. Alerts the person switched on and signals from elsewhere, newest first, with chips
// to filter by kind. Each post is a person and what just happened; click to open them.
export async function renderSignals(el, ctx, filter = 'all') {
  const { api, esc } = ctx;
  const [sg, al] = await Promise.all([api('/api/signals'), api('/api/alerts'), loadOrder(api)]);
  const posts = [...al.items.map(m => ({ ...m, tag: al.names[m.kind], group: 'alerts' })), ...sg.items.map(m => ({ ...m, tag: label(m.kind), group: m.kind }))]
    .sort((a, b) => new Date(b.at) - new Date(a.at));
  const chips = [['all', 'All', al.total + sg.total], ['alerts', 'Alerts', al.items.length], ...sg.kinds.map(k => [k.kind, label(k.kind), k.count])];
  const shown = posts.filter(p => filter === 'all' || p.group === filter).slice(0, 80);
  const text = p => p.group === 'alerts' ? p.what : p.usd ? usd(p.usd) : 'New activity';
  el.innerHTML = `<div class="os-chips">${chips.map(([id, t, n]) => `<button class="os-chip ${id === filter ? 'on' : ''}" data-f="${esc(id)}">${esc(t.replace(/^./, c => c.toUpperCase()))} <small>${n}</small></button>`).join('')}</div>
    ${shown.length ? `<div class="os-feed">${shown.map(p => `<article class="os-post" data-open="${esc(p.key)}" data-wallet="${esc(p.wallet || '')}" tabindex="0">
      ${face(esc, p)}<div><div class="os-post-head"><b>${esc(p.name)}</b>${p.handle && p.name !== '@' + p.handle ? `<span class="muted">@${esc(p.handle)}</span>` : ''}<span class="muted">· ${esc(ago(p.at))}</span>
        <span class="os-post-tag ${p.group === 'alerts' ? 'alert' : ''}">${esc(p.tag)}</span></div>
      <p>${esc(text(p))}${p.source && p.group !== 'alerts' ? ` <span class="muted">on ${esc(label(p.source))}</span>` : ''}</p></div>
      <span class="pill" style="background:${stageBg(p.stage)}">${esc(label(p.stage))}</span></article>`).join('')}</div>`
      : `<div class="os-tile"><h3>Your feed is quiet</h3><p class="muted">${!al.on.length ? 'Switch on alerts in the setup guide, and ' : ''}connect a signal so activity from elsewhere shows up here${sg.suggested.length ? ': ' + sg.suggested.map(([, n]) => esc(n.toLowerCase())).join(', ') : ''}.</p>
        <p>${!al.on.length ? '<button class="btn" data-guide>Choose alerts</button> ' : ''}<button class="btn" data-agent-task="tool">Connect a signal with my agent</button></p></div>`}
    <p class="muted">${esc(sg.note)}</p>`;
  el.querySelectorAll('[data-f]').forEach(b => b.onclick = () => renderSignals(el, ctx, b.dataset.f));
  el.querySelector('[data-guide]')?.addEventListener('click', () => ctx.go?.('guide'));
  bindOpen(el, ctx); bind(el, ctx);
}

// Backend, Data & agent: the plumbing in one place, out of the way of daily work.
export async function renderBackendData(el, ctx) {
  const { api, esc } = ctx;
  const [info, check, g] = await Promise.all([api('/api/agent'), api('/api/agent-check'), api('/api/guide').catch(() => null)]);
  const tile = (go, title, about, note = '') => `<button class="os-tile os-group" data-bk="${go}"><b>${esc(title)}</b><small>${esc(about)}</small>${note ? `<span class="os-tag">${esc(note)}</span>` : ''}</button>`;
  el.innerHTML = `<div class="os-groups">
    ${tile('tools', 'Sources', 'What feeds this workspace and whether it works. Your agent connects new ones.', '')}
    ${tile('agent', 'Your agent', 'The remote control: tasks to import, connect and change settings.', check ? 'Connected' : 'Not connected')}
    ${tile('yours', 'Your data', 'Where it lives, what an agent can see, backup and restore.', `${info.counts.contacts} contacts · ${info.counts.events} events`)}
    ${tile('inbox', info.firstEvent ? `New ${label(info.firstEvent.event).replace(/^first /, '')}s` : 'First events', 'Your first-use event for each new user, with who it belongs to.', '')}
    ${tile('guide', 'Setup guide', 'The six setup steps, any time.', g ? `${g.done}/${g.total}` : '')}
    ${ctx.crypto ? tile('rankings', 'Wallet explorer', 'Rank wallets by goals and on-chain activity.', '') : ''}
  </div>`;
  el.querySelectorAll('[data-bk]').forEach(b => b.onclick = () => ({ tools: ctx.openTools, agent: ctx.openAgent, yours: ctx.yourData, inbox: ctx.inbox, guide: () => ctx.go('guide'), rankings: ctx.rankings })[b.dataset.bk]?.());
}

// Where data lives, what an agent can see, how to disconnect, and a backup file.
export async function showYourData({ panel, api, esc, toast }) {
  const [info, check] = await Promise.all([api('/api/agent'), api('/api/agent-check')]);
  const local = info.workspace.storage.kind === 'local';
  panel(`<h3>Your data</h3>
    <div class="os-kv"><span>Where it lives</span><span>${local ? `On this computer: <code>${esc(info.workspace.storage.dir)}</code>` : 'Your Postgres database (DATABASE_URL in app/.env)'}</span>
      <span>What's in it</span><span>${info.counts.contacts} contacts · ${info.counts.events} events</span>
      <span>Access</span><span>${info.shared?"Team sign-in":"This computer"} · <code>${esc(location.origin)}</code></span></div>
    <h4>What a connected agent can see</h4>
    <p class="muted">A coding agent with access can use the Oslo API, so it can read and change anything here while it runs. Its check-in shares only the workspace name and counts. Contact details need an explicit request, and every task asks before changing anything.</p>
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
  el.querySelectorAll('[data-goto]').forEach(b => b.onclick = () => ctx.go?.(b.dataset.goto));
  el.querySelectorAll('[data-sample]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    if (b.dataset.sample === 'load') return location.assign('/?ws=demo');
    try { const r = await ctx.api('/api/sample', { action: b.dataset.sample }); ctx.toast(b.dataset.sample === 'load' ? `Sample loaded: ${r.contacts} people, ${r.events} orders` : `Sample removed`); await ctx.changed(); }
    catch (e) { ctx.toast(e.message); b.disabled = false; }
  });
  el.querySelectorAll('[data-agent-task]').forEach(b => b.onclick = () => ctx.task(b.dataset.agentTask));
}
