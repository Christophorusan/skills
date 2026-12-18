import {publicEvidence} from './discover.js';
import { signIn, teamPanel } from './access.js';
import { showImport } from './import.js?v=20261216s';
import { mountExample, renderActivity, renderNotice } from './profiles.js?v=profiles3';
import { mark } from './marks.js?v=20261216s';
import { connectorPanel } from './sources.js?v=20261216s';
import { mountWorkspace } from './workspace.js?v=aud4';
import { showTools } from './tools.js?v=20261216s';
import { showAgent, showTask } from './agent.js?v=20261216s';
import { renderFollowups, renderWorking, renderLeads, showYourData, renderGroups, renderAllContacts, renderRanking, renderWeek, renderMarkets, renderGuide, renderSignals, renderBackendData, renderOutreach } from './views.js?v=aud4';
import { tracks, trackOf } from './setup.js?v=20261216s';
let HOME_PREFS = null;
// Oslo home screen. Widgets you can add, remove, resize and reorder; one contact row everywhere.
const $ = s => document.querySelector(s);
let desk;
let seenFocus=Date.now(), following=false;
setInterval(async()=>{
  if(following || !desk || user?.shared || user?.role!=='owner' || document.hidden || !$('#panel').hidden) return;
  following=true;
  try {
    if(sessionStorage.getItem('oslo.paused')) { seenFocus=Date.now(); return; }
    const request=await api('/api/focus');
    if(!request.page || request.at<=seenFocus || sessionStorage.getItem('oslo.paused')) return;
    seenFocus=request.at;
    if(document.querySelector('.os-welcome, input:focus,textarea:focus,select:focus,[contenteditable]:focus') || !$('#panel').hidden)
      return toast('Agent requested '+request.page+'. Finish editing first.');
    await start();
    desk.go(request.page);
    toast('Opened by your agent');
  } catch(e) { console.debug('Agent navigation unavailable',e.message); }
  finally {following=false;}
},2500);
// The release opens the team only.
// Old demo links should open the private workspace without importing anything.
const paper = false;
if(new URLSearchParams(location.search).get('ws')==='demo') location.replace('/?ws=team');
const workspaceKey = paper ? 'paper' : 'team';
const WSID = 'team';
let user;
const api = (path, body) => fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json', 'x-oslo-workspace': workspaceKey }, body: JSON.stringify(body) } : { headers: { 'x-oslo-workspace': workspaceKey } })
  .then(async r => { const j = await r.json(); if (r.status===401 && user?.shared && user.role) location.reload(); if (!r.ok) throw new Error(j.error || r.statusText); return j; });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ROWS = { s: 4, m: 6, l: 12 };

let CFG, CAT, LAYOUT = [];
const people = new Map();              // key -> person, so menus and the card can find them

// ---------- the one contact row: name · value · fit · stage ----------
const money = v => v == null ? '<span class="dash">—</span>' : v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `$${Math.round(v / 1e3)}k` : v > 0 && v < 100 && v % 1 ? `$${v.toFixed(2)}` : `$${Math.round(v)}`;
const label = s => s ? s.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()) : 'Add';
// Stages your agent adds get a colour from the palette, so every pill stays readable.
const PALETTE = ['#a99eea', '#ffd23f', '#7fb0ff', '#ff7344', '#2ec28b', '#fddde0', '#fffbc4'];
const stageBg = s => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return `var(--s-${s}, ${PALETTE[h % PALETTE.length]})`; };
function displayName(p) {
  if (WSID !== 'team' && / user [0-9]+$/i.test(p.name) && p.wallets?.[0]) return short(p.wallets[0]);
  return p.name || (p.x ? '@' + p.x : p.wallets?.[0] ? short(p.wallets[0]) : 'Unknown');
}
// Wallets are shortened; customer ids (email, phone, square:C123) are shown as they are.
function short(w) {
  const [kind, ...rest] = w.split(':'), a = rest.join(':');
  if (['evm','solana','bitcoin','ethereum'].includes(kind) || /^0x/.test(a)) return a.slice(0, 6) + '…' + a.slice(-4);
  return kind === 'email' || kind === 'phone' ? a : `${kind} ${a}`;
}
function sub(p, meta) { return meta || [p.x && p.name ? '@' + p.x : null, p.email, !p.email && p.phone].filter(Boolean).join(' · ') || (p.wallets.length ? short(p.wallets[0]) : ''); }

function avatar(p) {
  const name = WSID !== 'team' && / user [0-9]+$/i.test(p.name) ? '' : p.name || p.x;
  const words = name?.match(/[\p{L}\p{N}]+/gu) || [];
  const initials = words.filter(word => !/^\d+$/.test(word)).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase();
  return `<span class="person-avatar" aria-hidden="true">${initials ? esc(initials) : '◈'}</span>`;
}
// A stable colour per person for the Black theme's faces.
function faceColor(p) { const s = p.name || p.x || p.wallets?.[0] || ''; let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % 6;
}

function evidence(x) {
  const recent = x.reasons.find(r => /^Active (again )?elsewhere:/.test(r));
  if (!recent) return x.reasons[0];
  const detail = recent.split(': ').slice(1).join(': ');
  const idle = x.reasons[0].match(/\((\d+ days ago)\)/);
  return (idle ? 'Last ' + (WSID === 'lending' ? 'deposit' : 'fill') + ' ' + idle[1] + ' · ' : '') + detail[0].toUpperCase() + detail.slice(1);
}
function row(p, meta, x) {
  people.set(p.key, p);
  const fit = p.fit == null ? '<span class="dash">—</span>' : p.fit;
  return `<div class="row" tabindex="0" ${x ? 'data-wallet="' + esc(x.wallet) + '"' : ''} data-key="${esc(p.key)}" title="${esc(p.fitWhy || '')}">
    <div class="av" data-c="${faceColor(p)}">${avatar(p)}</div>
    <div class="nm"><b>${esc(displayName(p))}</b><small>${esc(sub(p, meta))}</small></div>
    <div class="fit ${p.fit >= 70 ? 'hi' : ''}">${fit}</div>
    <div class="val">${x?.balance != null ? esc(x.balance.toLocaleString('en-US',{maximumFractionDigits:8})+' '+x.asset) : x?.volume != null ? money(x.volume) : x?.amount != null ? money(Number(x.amount)) : money(p.holdingsUsd)}</div>
    <button class="pill ${p.stage ? '' : 'none'}" data-stage="${esc(p.key)}" style="${p.stage ? `background:${stageBg(p.stage)}` : ''}">${esc(label(p.stage))}</button>
  </div>`;
}

// ---------- widgets ----------
async function render() {
  const home = $('#home');
  $('#empty').hidden = LAYOUT.length > 0;
  home.innerHTML = LAYOUT.map((w, i) => {
    const meta = CAT.find(c => c.id === w.id) || { title: w.id };
    return `<section class="w ${w.size}" data-i="${i}" draggable="true">
      <div class="wh"><h2>${esc(meta.title)}</h2><span class="sum" id="sum-${w.id}">Loading…</span><button class="more" data-wmenu="${i}" aria-label="Widget options">⋯</button></div>
      <div class="wb" id="body-${w.id}"></div></section>`;
  }).join('');
  await Promise.all(LAYOUT.map(fill));
}

async function fill(w) {
  const meta = CAT.find(c => c.id === w.id) || {};
  const body = document.getElementById('body-' + w.id), sum = document.getElementById('sum-' + w.id);
  try {
    const d = await api(`/api/widget?id=${w.id}&settings=${encodeURIComponent(JSON.stringify(w.settings || {}))}`);
    sum.textContent = d.summary || '';
    const n = ROWS[w.size] || 6;
    let html = '';
    if (meta.view === 'feed') {
      html = d.rows.slice(0, Math.max(2, n / 2)).map(r => `<div class="post">${row(r.person)}
        <p>${esc(r.post.text.length > 160 ? r.post.text.slice(0, 160) + '…' : r.post.text)}</p>
        <div class="st">${r.post.likes ?? 0} likes${r.post.views ? ' · ' + r.post.views.toLocaleString('en-US') + ' views' : ''} · <a href="${esc(r.post.url)}" target="_blank" rel="noopener">Open on X</a></div></div>`).join('');
    } else if (meta.view === 'pipeline') {
      html = `<div class="stages">${d.stages.filter(s => s.stage !== 'excluded').map(s => `<div class="stg"><b>${s.n}</b><span>${esc(label(s.stage))}</span></div>`).join('')}</div>`
        + d.rows.slice(0, n - 2).map(r => row(r.person, r.meta)).join('');
    } else if (meta.view === 'health') {
      html = d.health.map(h => `<div class="hl"><span class="source-name">${mark(h.source,18)} ${esc(h.source)}</span><span class="${h.ok ? 'ok' : 'bad'}">${h.ok ? 'fresh' : h.error ? 'failing' : 'stale'}${h.hours != null ? ` · ${h.hours}h ago` : ''}</span></div>`).join('') || '<p class="empty">No sources have run yet.</p>';
    } else {
      html = d.rows.slice(0, n).map(r => row(r.person, r.meta)).join('');
    }
    if (!html) html = `<p class="empty">${meta.missing?.length ? 'Needs ' + esc(meta.missing.join(', ')) : w.id === 'contacts' ? 'Set a stage on a wallet above to save it here.' : 'Nothing here yet.'}</p>`;
    const total = d.rows?.length || 0, shown = meta.view === 'feed' ? Math.max(2, n / 2) : n;
    body.innerHTML = html + (total > shown ? `<div class="wf"><button class="link" data-all="${w.id}">Show all ${total}</button></div>` : '');
  } catch (e) { sum.textContent = ''; body.innerHTML = `<p class="empty bad">${esc(e.message)}</p>`; }
}

async function saveLayout() {
  LAYOUT = await api('/api/layout', { widgets: LAYOUT });
  await render();
}

// ---------- menus ----------
function openMenu(x, y, items) {
  const m = $('#menu');
  m.innerHTML = items.map((it, i) => it.hd ? `<div class="hd">${esc(it.hd)}</div>` : `<button data-mi="${i}" class="${it.on ? 'on' : ''}">${esc(it.label)}</button>`).join('');
  m.hidden = false;
  const r = m.getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px';
  m.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
  m.onclick = e => { const b = e.target.closest('[data-mi]'); if (!b) return; m.hidden = true; items[+b.dataset.mi].run(); };
}
document.addEventListener('click', e => { if (!e.target.closest('#menu') && !e.target.closest('[data-stage],[data-wmenu],[data-os=switch],#snav-ws')) $('#menu').hidden = true; });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { $('#menu').hidden = true; closePanel(); $('#gallery').hidden = true; } });

function stageItems(p) {
  return [{ hd: 'Stage' }, ...CFG.stages.map(s => ({ label: label(s), on: p.stage === s, run: () => act(p.key, 'stage', s) }))];
}
function personItems(p) {
  const items = [{ label: 'Open card', run: () => openCard(p.key) }, ...stageItems(p),
    { hd: 'Assign owner' }, ...CFG.team.map(t => ({ label: t, on: p.pic === t, run: () => act(p.key, 'pic', t) })),
    ...(p.pic ? [{ label: 'Unassigned', run: () => act(p.key, 'pic', null) }] : [])];
  if (!p.contactId) items.splice(1, 0, { label: 'Add as contact', run: () => act(p.key, 'add') });
  else items.push({ hd: 'Contact' }, { label: 'Archive', run: () => act(p.key, 'archive') });
  return items;
}
function widgetItems(i) {
  const w = LAYOUT[i];
  return [{ hd: 'Size' }, ...['s', 'm', 'l'].map(s => ({ label: { s: 'Small', m: 'Medium', l: 'Large' }[s], on: w.size === s, run: () => { w.size = s; saveLayout(); } })),
    { hd: 'Widget' }, { label: 'About this widget', run: () => toast((CAT.find(c => c.id === w.id) || {}).about || '') },
    { label: 'Remove from home', run: () => { LAYOUT.splice(i, 1); saveLayout(); toast('Removed. Its data is kept; add it back any time.'); } }];
}

async function act(key, action, value) {
  try {
    const card = await api('/api/person', { key, action, value });
    toast(action === 'stage' ? `${displayName(card)}: ${label(value)}` : action === 'pic' ? (value ? `Owner: ${value}` : 'Owner removed') : action === 'archive' ? 'Archived' : 'Added as contact');
    await Promise.all([render(), renderGrowth(), loadInbox()]);
    await $('#desk [data-view]')?.onoslochange?.();
    if (!$('#panel').hidden) {
      const id = $('#panel [data-wallet-id]')?.dataset.walletId;
      if (id) await openWallet(id);
      else await openCard(card.key);
    }
  } catch (e) { toast(e.message); }
}

// ---------- events on the home screen ----------
for (const area of [$('#home'),$('#desk')]) {
area.addEventListener('click', e => {
  const st = e.target.closest('.row [data-stage]');
  if (st) { const p = people.get(st.dataset.stage); const r = st.getBoundingClientRect(); return openMenu(r.left, r.bottom + 4, p.stage ? stageItems(p) : [{ label: 'Add as contact', run: () => act(p.key, 'add') }, ...stageItems(p)]); }
  const wm = e.target.closest('[data-wmenu]');
  if (wm) { const r = wm.getBoundingClientRect(); return openMenu(r.left - 150, r.bottom + 4, widgetItems(+wm.dataset.wmenu)); }
  const all = e.target.closest('.wf button[data-all]');
  if (all) return showAll(all.dataset.all);
  const rw = e.target.closest('.row');
  if (rw && !e.target.closest('a')) rw.dataset.wallet ? openWallet(rw.dataset.wallet) : openCard(rw.dataset.key);
});
area.addEventListener('contextmenu', e => {
  const rw = e.target.closest('.row');
  if (rw) { e.preventDefault(); return openMenu(e.clientX, e.clientY, personItems(people.get(rw.dataset.key))); }
  const w = e.target.closest('.w');
  if (w) { e.preventDefault(); openMenu(e.clientX, e.clientY, widgetItems(+w.dataset.i)); }
});
}
// drag to reorder
let dragFrom = null;
$('#home').addEventListener('dragstart', e => { const w = e.target.closest('.w'); if (!w) return; dragFrom = +w.dataset.i; w.classList.add('dragging'); });
$('#home').addEventListener('dragend', e => e.target.closest('.w')?.classList.remove('dragging'));
$('#home').addEventListener('dragover', e => { const w = e.target.closest('.w'); if (w) { e.preventDefault(); document.querySelectorAll('.over').forEach(o => o.classList.remove('over')); w.classList.add('over'); } });
$('#home').addEventListener('drop', e => {
  const w = e.target.closest('.w'); if (!w || dragFrom == null) return;
  e.preventDefault(); const to = +w.dataset.i; const [m] = LAYOUT.splice(dragFrom, 1); LAYOUT.splice(to, 0, m); dragFrom = null; saveLayout();
});

// ---------- the gallery (add widgets like apps) ----------
$('#add').onclick = () => {
  const g = $('#gallery');
  g.innerHTML = `<button class="btn close" data-x>Close</button><h3 style="margin:0">Add a widget</h3>
    <p class="muted" style="margin:4px 0 0">Each widget is a folder in <code>app/widgets/</code>. Ask your agent for a new one, for example: "add a widget for our Telegram group members".</p>
    <div class="gl">${CAT.map(c => { const on = LAYOUT.some(w => w.id === c.id); return `<div class="gi"><b>${esc(c.title)}</b><p>${esc(c.about)}</p>
      ${c.missing.length ? `<span class="need">Needs ${esc(c.missing.join(', '))}</span>` : ''}
      <button class="btn ${on ? '' : 'primary'}" data-toggle="${c.id}">${on ? 'Remove' : 'Add'}</button></div>`; }).join('')}</div>`;
  g.hidden = false; $('#scrim').hidden = false;
};
$('#gallery').addEventListener('click', async e => {
  if (e.target.closest('[data-x]')) { $('#gallery').hidden = true; $('#scrim').hidden = true; return; }
  const t = e.target.closest('[data-toggle]'); if (!t) return;
  const id = t.dataset.toggle, i = LAYOUT.findIndex(w => w.id === id);
  if (i >= 0) LAYOUT.splice(i, 1); else LAYOUT.push({ id, size: 'm', settings: (CAT.find(c => c.id === id) || {}).settings || {} });
  await saveLayout(); $('#add').onclick();
});
$('#scrim').onclick = () => { closePanel(); $('#gallery').hidden = true; };

// ---------- the contact card ----------
function closePanel() { $('#panel').hidden = true; $('#scrim').hidden = true; }
async function openCard(key, preferWallet = false) {
  if (key.startsWith('w:')) return openWallet(key.slice(2));
  const p = await api('/api/person?key=' + encodeURIComponent(key)).catch(e => (toast(e.message), null));
  if (!p) return;
  people.set(p.key, p);
  if (preferWallet) {
    // Email is a contact route. Prefer a linked wallet, but never guess between accounts.
    const accounts = p.wallets.filter(id => !/^(email|phone):/.test(id));
    if (accounts.length === 1) return openWallet(accounts[0]);
    if (p.wallets.length === 1) return openWallet(p.wallets[0]);
  }
  const st = s => s.replace(/_/g, ' ');
  $('#panel').innerHTML = `<button class="btn close" data-close>Close</button>
    <h3>${esc(displayName(p))}</h3><div class="muted">${[p.x && '@' + p.x, p.telegram && 'Telegram ' + p.telegram].filter(Boolean).map(esc).join(' · ') || '&nbsp;'}</div>
    <h4>Summary</h4><div class="kv">
      <span class="muted">Stage</span><span><button class="pill ${p.stage ? '' : 'none'}" data-cstage style="${p.stage ? `background:${stageBg(p.stage)}` : ''}">${esc(label(p.stage))}</button></span>
      <span class="muted">Value</span><span>${money(p.holdingsUsd)}${p.topAssets?.length ? ' · ' + esc(p.topAssets.join(', ')) : ''}</span>
      <span class="muted">Fit</span><span><b>${p.fit ?? '—'}</b>${p.fitWhy ? ' · ' + esc(p.fitWhy) : ''}</span>
      <span class="muted">Assigned to</span><span><button class="link" data-cpic>${esc(p.pic || 'Assign')}</button></span>
      ${p.follower ? `<span class="muted">Follows you</span><span>${p.follower.gone_at ? 'left ' + new Date(p.follower.gone_at).toLocaleDateString() : 'since ' + new Date(p.follower.first_seen).toLocaleDateString()}</span>` : ''}
    </div>
    ${p.fitRows.length ? `<h4>Why this fit</h4><table class="tbl">${p.fitRows.slice(0, 1).map(f => `<tr><td>Match</td><td>${Math.round(f.match * 100)}%</td></tr><tr><td>Readiness</td><td>${Math.round(f.readiness * 100)}%</td></tr><tr><td>Reach</td><td>${Math.round(f.reach * 100)}%</td></tr>`).join('')}</table>` : ''}
    ${p.holdings.length ? `<h4>Holdings</h4><table class="tbl">${p.holdings.slice(0, 12).map(h => `<tr><td>${esc(h.asset)} <span class="muted">${esc(short(h.wallet_id))}</span></td><td>${money(Number(h.usd))}</td></tr>`).join('')}</table>` : ''}
    ${p.positions.length ? `<h4>Ending soon</h4><table class="tbl">${p.positions.map(x => `<tr><td>${esc(x.asset)} ${esc(x.kind)} · ${esc(x.venue)}</td><td>${new Date(x.ends_at).toLocaleDateString()} · ${money(Number(x.notional_usd))}</td></tr>`).join('')}</table>` : ''}
    ${p.routes.length ? `<h4>How to reach them</h4><table class="tbl">${p.routes.map(r => `<tr><td>${esc(r.kind)} ${esc(r.value)}</td><td class="muted">${esc(r.status)}</td></tr>`).join('')}</table>` : ''}
    ${p.wallets.length ? `<h4>Wallets</h4><table class="tbl">${p.wallets.map(w => `<tr><td>${esc(w.split(':')[0])}</td><td><button class="link" data-view-wallet="${esc(w)}">${esc(short(w))} · View activity →</button></td></tr>`).join('')}</table>` : ''}
    ${p.contactId ? `<h4>Notes</h4><textarea id="notes" placeholder="Context for the team">${esc(p.notes || '')}</textarea>` : ''}
    ${p.history.length ? `<h4>Stage history</h4><table class="tbl">${p.history.map(h => `<tr><td>${esc(st(h.from_stage || 'new'))} → ${esc(st(h.to_stage))} <span class="muted">${esc(h.by || '')}</span></td><td class="muted">${new Date(h.at).toLocaleDateString()}</td></tr>`).join('')}</table>` : ''}`;
  $('#panel').hidden = false; $('#scrim').hidden = false;
  $('#panel').onclick = e => {
    if (e.target.closest('[data-close]')) return closePanel();
    const r = e.target.getBoundingClientRect();
    const wallet = e.target.closest('[data-view-wallet]');
    if (wallet) return openWallet(wallet.dataset.viewWallet);
    if (e.target.closest('[data-cstage]')) return openMenu(r.left, r.bottom + 4, stageItems(p));
    if (e.target.closest('[data-cpic]')) return openMenu(r.left, r.bottom + 4, [{ hd: 'Assign owner' }, ...CFG.team.map(t => ({ label: t, on: p.pic === t, run: () => act(p.key, 'pic', t) }))]);
  };
  const n = $('#notes'); if (n) n.onchange = () => api('/api/person', { key: p.key, action: 'note', value: n.value }).then(() => toast('Note saved'));
}

async function showAll(id) {
  const meta = CAT.find(c => c.id === id) || {};
  const w = LAYOUT.find(x => x.id === id);
  const d = await api(`/api/widget?id=${id}&settings=${encodeURIComponent(JSON.stringify(w?.settings || {}))}`);
  $('#panel').innerHTML = `<button class="btn close" data-close>Close</button><h3>${esc(meta.title)}</h3><div class="muted">${esc(d.summary)}</div><div style="margin-top:12px">${d.rows.map(r => row(r.person, r.meta)).join('')}</div>`;
  $('#panel').hidden = false; $('#scrim').hidden = false;
  $('#panel').onclick = e => {
    if (e.target.closest('[data-close]')) return closePanel();
    const st = e.target.closest('[data-stage]');
    if (st) { const p = people.get(st.dataset.stage); const r = st.getBoundingClientRect(); return openMenu(r.left, r.bottom + 4, stageItems(p)); }
    const rw = e.target.closest('.row'); if (rw) openCard(rw.dataset.key);
  };
  $('#panel').oncontextmenu = e => { const rw = e.target.closest('.row'); if (rw) { e.preventDefault(); openMenu(e.clientX, e.clientY, personItems(people.get(rw.dataset.key))); } };
}

let tt; function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = !t; clearTimeout(tt); tt = setTimeout(() => el.hidden = true, 2600); }

// ---------- start ----------
let spotlight, sources = [], allWorkspaces, firstUse, revision = 0;
const views = { demo: 'users', team: 'users', lending: 'rankings' };
if (new URLSearchParams(location.search).get('view') === 'rankings' && Object.hasOwn(views, WSID)) views[WSID] = 'rankings';
function showView(view) {
  views[WSID] = view;
  const walkthrough = WSID === 'demo' && view === 'users';
  const inbox = WSID === 'team' && view === 'users';
  const home = view === 'users' && (WSID === 'demo' || WSID === 'team');
  document.body.classList.toggle('os-home-open', home);
  $('#desk').hidden = !home;
  if (home) window.scrollTo(0,0);
  if (WSID === 'demo') {
    const cur = allWorkspaces.find(w => w.id === 'demo');
    $('#banner span').textContent = walkthrough
      ? 'Public profiles and a simulated wallet · Independent example, unaffiliated with Hyperliquid.'
      : cur.name + ' · ' + cur.wallets + ' synthetic wallets · Independent example, unaffiliated with Hyperliquid.';
  }
  $('#sidenav').querySelectorAll('[data-rgoal]').forEach(b => b.classList.toggle('on', view === 'rankings' && b.dataset.rgoal === G.goal));
  $('#demo-tabs').hidden = WSID === 'lending';
  $('#demo-tabs [data-view=users]').textContent = 'Home';
  if (inbox && desk) loadInbox().catch(e => toast(e.message));
  $('#user-example').hidden = true;
  $('#workspace-content').hidden = home || walkthrough;
  $('#growth').hidden = inbox;
  $('#add').hidden = walkthrough;
  $('#demo-tabs').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
  const url = new URL(location.href);
  url.searchParams.set('ws', paper?'demo':'team');
  if (WSID !== 'lending') url.searchParams.set('view', view);
  else url.searchParams.delete('view');
  history.replaceState(null, '', url);
}
$('#demo-tabs').onclick = event => {
  if (event.target.dataset.view) showView(event.target.dataset.view);
};
// Keep rapid widget edits ordered, even when the workspace is backed by a remote DB.
let saves=Promise.resolve();
function saveHome(prefs) {
  const snapshot=structuredClone(prefs);
  saves=saves.then(()=>api('/api/home',{prefs:snapshot})).catch(e=>toast('Could not save the layout. '+e.message));
  return saves;
}
async function start() {
  await saves;
  const seq = ++revision;
  const wss = await api('/api/workspaces');
  if (seq !== revision) return;
  const data = await Promise.all([api('/api/config'), api('/api/catalogue'), api('/api/layout'), api('/api/spotlight'), api('/api/connectors'), api('/api/triggers/first-use?summary'), WSID === 'team' ? api('/api/home') : Promise.resolve(null), WSID === 'team' ? api('/api/guide').catch(() => null) : Promise.resolve(null),
    WSID === 'team' ? api('/api/customer-groups').catch(() => null) : Promise.resolve(null)]);
  if (seq !== revision) return;
  [CFG, CAT, LAYOUT, spotlight, sources, firstUse] = data;
  const homePrefs = data[6], guide = data[7], groupsNow = data[8];
  // Older examples stored the two built-in research pages as editable channels.
  if (paper && homePrefs?.channels) homePrefs.channels = homePrefs.channels.filter(c => c.filter !== 'research');
  HOME_PREFS = homePrefs;
  document.getElementById('boot')?.remove();
  if (WSID === 'team') updateAlert(firstUse);
  $('#first-use-mobile').hidden = WSID !== 'team';
  allWorkspaces = wss;
  $('#ws').innerHTML = wss.map(w => `<option value="${w.id}" ${w.id === WSID ? 'selected' : ''}>${esc(w.name)}</option>`).join('');
  const cur = paper ? {name:'Hyperliquid',label:'Fictional demo',wallets:12} : wss.find(w => w.id === WSID);
  $('#workspace-mark').innerHTML = mark(WSID === 'demo' ? 'hyperliquid' : WSID === 'lending' ? 'example-lend' : 'all',22);
  $('#banner').hidden = false;
  $('#banner').innerHTML = cur.label ? `<span><b>${esc(cur.label)}</b> · ${cur.wallets} wallets${WSID === 'demo' ? ' · Independent example, unaffiliated with Hyperliquid.' : ''}</span><button class="link" id="to-team">Connect my protocol →</button>`
    : `<span><b>${esc(cur.name)}</b> · <span id="team-wallets">${cur.wallets} ${cur.wallets === 1 ? 'wallet' : 'wallets'}</span> · ${CFG.db === 'local' ? 'Local database' : 'Postgres'}</span><button class="link" id="to-agent">Your agent →</button>`;
  desk?.destroy();
  desk=null;
  showView(views[WSID]);
  const skipSetup=()=>{try{sessionStorage.setItem('oslo.skip.welcome','1');}catch{}};
  const configure=async prefs=>{
    if (seq!==revision || WSID!=='team') throw new Error('Open your workspace again to save changes.');
    await saves;
    const firstTime = !homePrefs?.setup;
    await api('/api/home',{prefs});
    await start();
    if (firstTime) desk?.go('guide');
  };
  const setup=async()=>{
    if (WSID!=='team') {views.team='users';await switchTo('team');}
    else if (views.team!=='users') showView('users');
    desk.setup();
  };
  const imports=contactsOnly=>showImport({panel,esc,team:cur.name,api,showSources,done:async n=>{
    if (WSID!=='team') return;
    closePanel();
    await start();
    desk?.contacts();
    toast(`Imported ${n} contact${n===1?'':'s'}`);
  }},contactsOnly);
  desk = mountWorkspace($('#desk'), {
    team: () => teamPanel({api,panel,user,esc,toast,cloud:()=>openTask('cloud')}).catch(e=>toast(e.message)),
    user, stages: CFG.stages, api,
    afterSave: async () => {
      await start();
      desk.go('savedContacts');
      toast('Saved as a research contact');
    },
    live: WSID === 'team', paper, id: workspaceKey, name: WSID === 'demo' ? 'Hyperliquid' : cur.name,
    count: () => firstUse?.count || 0, guide, groupCount: id => groupsNow?.groups?.find(g => g.id === id)?.count ?? 0, trigger:firstUse, sourcesList:sources,
    switcher: rect => openMenu(rect.left + 8, rect.bottom + 4, [{ hd: 'Workspaces' }, ...allWorkspaces.map(w => ({ label: w.name, on: w.id === (paper?'demo':'team'), run: () => switchTo(w.id) }))]),
    setup, configure, skipSetup,
    sources: id=>showSources(id).catch(e=>toast(e.message)), triggers: () => showFirstUse(true).catch(e => toast(e.message)),
    importData:()=>imports(false), importContacts:()=>imports(true), personRow:row,
    rankings: () => { showView('rankings'); G.goal = 'active'; return renderGrowth(); },
    dashboard: () => {showView('rankings');$('#home').scrollIntoView({block:'start'});}, inbox: () => showFirstUse().catch(e => toast(e.message)),
    wallet: id => openWallet(id), initialPrefs: WSID === 'team' ? homePrefs : null,
    connectTool: () => openTools(homePrefs).catch(e => toast(e.message)),
    theme: () => { const pop = document.documentElement.dataset.theme !== 'pop'; if (pop) document.documentElement.dataset.theme = 'pop'; else delete document.documentElement.dataset.theme; try { localStorage.setItem('oslo.crypto.theme.' + (paper?'demo':'team'), pop ? 'pop' : 'light'); } catch {} desk?.refresh(); },
    connectAgent: () => openAgent().catch(e => toast(e.message)),
    agentTask: id => openTask(id).catch(e => toast(e.message)),
    yourData: () => showYourData({ panel, api, esc, toast }).catch(e => toast(e.message)),
    view: (page, el, prefs, arg) => ({ markets: renderMarkets, followups: renderFollowups, working: renderWorking, leads: renderLeads, groups: renderGroups, allcontacts: renderAllContacts, ranking: renderRanking, week: renderWeek, guide: renderGuide, signals: renderSignals, data: renderBackendData, outreachlist: renderOutreach }[page] || renderLeads)(el, viewCtx(prefs, ['groups','allcontacts'].includes(page) ? 'contacts' : page), arg),
    agentCheck: WSID === 'team' ? await api('/api/agent-check').catch(() => null) : null,
    savePrefs: WSID==='team' ? prefs=>saveHome(prefs) : undefined
  });
  if (WSID === 'team') {
    const contacts = await loadInbox();
    if (revision!==seq) return;
    if (seq===1) {
      const requested=new URLSearchParams(location.search).get('page');
      if ((['analytics','guide','contacts','outreach','reports','explore','backend','home','discover','vaults'].includes(requested) || (paper && requested==='publicProfiles'))) desk.go(requested);
      else if (paper) desk.go('reports');
      if (requested === 'protocol' && paper) await showFirstUse(true);
    }
    let skipped=false;
    try {skipped=!!sessionStorage.getItem('oslo.skip.welcome');}catch{}
    if (seq===1 && !new URLSearchParams(location.search).has('page') && user.role==='owner' && !skipped && views.team==='users' && !homePrefs && !firstUse.rule && !cur.wallets && !contacts?.length && $('#panel').hidden)
      desk.go('guide');
  }
  if ($('#to-team')) $('#to-team').onclick = setup;
  if ($('#to-agent')) $('#to-agent').onclick = () => openAgent().catch(e => toast(e.message));
  $('#connect').innerHTML = mark('plugs',17)+' Connectors';
  document.title = `Oslo · ${cur.name}`;
  await Promise.all([renderGrowth(),render()]);
}
const isCrypto = prefs => !prefs?.setup || (prefs.setup.track || (prefs.setup.goal ? 'wallets' : '')) === 'wallets';
function openTools(prefs) {
  return showTools({ panel, api, esc, mark, toast, onChange: () => loadInbox().catch(() => {}), crypto: isCrypto(prefs), showSources: id => showSources(id).catch(e => toast(e.message)),
    showAgent: () => openAgent().catch(e => toast(e.message)),
    importContacts: () => showImport({ panel, esc, team: allWorkspaces.find(w => w.id === 'team').name, api, showSources, done: async n => { closePanel(); await start(); desk?.contacts(); toast(`Imported ${n} contact${n === 1 ? '' : 's'}`); } }, true) });
}
const agentCtx = () => ({ panel, api, esc, toast, onCheck: () => loadInbox().catch(() => {}), openTool: () => openTools(HOME_PREFS).catch(e => toast(e.message)) });
function openAgent() { return showAgent(agentCtx()); }
async function openTask(id) { const info = await api('/api/agent'); return showTask(agentCtx(), id, info, { ideal: HOME_PREFS?.setup?.ideal }); }
document.addEventListener('oslo:task', e => openTask(e.detail).catch(err => toast(err.message)));
// Pages: Follow-ups, What's working, Find new leads. They load their own data; the agent makes the changes.
function viewCtx(prefs, page) {
  return { api, esc, toast, prefs, paper, business: prefs?.setup?.name, task: id => openTask(id).catch(e => toast(e.message)),
    openPerson: (wallet, key) => wallet ? openWallet(wallet) : openCard(key, true),
    go: p => desk?.go(p),
    // Pin a group (an audience) as a channel: it shows in the sidebar with its own coloured #.
    pinGroup: async g => { try { await saves; const p = { ...prefs, channels: [...(prefs.channels || []), { id: 'ch-' + Math.random().toString(36).slice(2, 9), name: g.name.slice(0, 40), filter: 'group', ids: [g.id] }] };
      await api('/api/home', { prefs: p }); HOME_PREFS = p; toast(`#${g.name} added to Channels`); await start(); desk?.go(p.channels.at(-1).id); } catch (e) { toast(e.message); } },
    pinned: id => (prefs?.channels || []).some(c => c.filter === 'group' && c.ids?.[0] === id),
    inbox: () => showFirstUse().catch(e => toast(e.message)), yourData: () => showYourData({ panel, api, esc, toast }).catch(e => toast(e.message)),
    rankings: () => { showView('rankings'); G.goal = 'active'; return renderGrowth(); }, crypto: isCrypto(HOME_PREFS),
    openAgent: () => Promise.resolve(openAgent()).catch(e => toast(e.message)), openTools: () => Promise.resolve(openTools(HOME_PREFS)).catch(e => toast(e.message)),
    theme: () => document.querySelector('[data-os="theme"]')?.click(),
    changed: async () => { await start(); desk?.go(page); },
    saveIdeal: async ideal => { const p = { ...HOME_PREFS, setup: { ...HOME_PREFS?.setup, ideal: ideal || null } }; await api('/api/home', { prefs: p }); HOME_PREFS = p; } };
}
async function switchTo(id) {
  location.assign('/?ws='+(id==='demo'?'demo':'team')+'&view=users');
}
$('#ws').onchange = e => switchTo(e.target.value);
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches('.row')) e.target.click();
});

// ================= Growth: goals, groups, evidence, connectors =================
const G = { goal: null, goals: [], weights: null, saved: null, groups: [] };
const pct = v => Math.round(v * 100);

let drawing = 0;
async function renderGrowth() {
  const draw = ++drawing;
  const el = $('#growth');
  G.goals = await api('/api/goals').catch(() => []);
  if (!G.goals.length) { el.innerHTML = ''; return; }
  G.goal = G.goal && G.goals.some(g => g.id === G.goal) ? G.goal : G.goals[0].id;
  const goal = G.goals.find(g => g.id === G.goal);
  G.saved = { ...goal.weights };
  const [r, groups] = await Promise.all([
    api(`/api/rank?goal=${G.goal}&limit=5${G.weights ? '&weights=' + encodeURIComponent(JSON.stringify(G.weights)) : ''}`),
    api('/api/groups')]);
  G.groups = groups;
  const base = G.weights ? await api(`/api/rank?goal=${G.goal}&limit=200`) : null;
  const was = base ? new Map(base.rows.map(x => [x.wallet, x.rank])) : null;
  const mv = x => { if (!was) return ''; const o = was.get(x.wallet); if (!o) return '<span class="mv up">new</span>'; return o > x.rank ? `<span class="mv up">↑${o - x.rank}</span>` : o < x.rank ? `<span class="mv down">↓${x.rank - o}</span>` : ''; };
  if (draw !== drawing) return;
  const focus = spotlight?.standing.find(s => s.goal === G.goal);
  const tracked = sources.filter(s => s.refresh?.minutes).length;
  el.innerHTML = `<div class="gcard">
    <div class="gtabs">${G.goals.map(g => `<button class="gtab ${g.id === G.goal ? 'on' : ''}" aria-pressed="${g.id===G.goal}" data-goal="${esc(g.id)}">${esc(g.name)}</button>`).join('')}</div>
    <h1 class="gq">${esc(goal.question || goal.name)}</h1><div class="grule">${esc(goal.rule)}</div>
    <div class="gcounts"><span>${r.counts.eligible} eligible</span> · ${r.counts.unknown} unknown · ${r.counts.excluded} excluded</div>
    ${r.rows.length ? `<div class="rhead"><span>Rank</span><span>Wallet & evidence</span><span>Fit</span><span>Holdings</span><span>Stage</span></div>` + r.rows.map(x => `<div class="rankrow ${x.wallet === spotlight?.wallet ? 'featured' : ''}"><span class="ordinal">${x.rank}${mv(x)}</span>${row(x.person, evidence(x) + (x.person.pic ? ' · ' + x.person.pic : ''), x)}</div>`).join('') :
    `<div class="empty"><b>${r.counts.unknown || r.counts.excluded ? 'No matches for this goal yet.' : 'Start with a wallet or an event file.'}</b><p>${r.counts.unknown ? 'Open the full list to check what data is missing.' : 'Choose a source, review a sample, then import.'}</p><button class="btn" data-sources>Open connectors</button></div>`}
    ${G.weights ? `<div class="wts">${['activity', 'recency', 'size'].map(k => `<span>${k[0].toUpperCase() + k.slice(1)}</span><input type="range" min="0" max="100" value="${pct(G.weights[k] || 0)}" data-w="${k}"><span>${pct(G.weights[k] || 0)}%</span>`).join('')}</div>
      <div class="muted" style="font-size:12px">Preview: arrows show how ranks move against the saved weights. Contactability and consent are never part of the score.</div>` : ''}
    <div class="gfoot"><button class="link" data-all="1">See all wallets →</button>
      <div class="chips">${G.weights ? '<button class="btn" data-cancel="1">Cancel</button><button class="btn primary" data-save="1">Save weights</button>' : '<button class="btn" data-adjust="1">Adjust ranking</button>'}</div></div>
  </div>
  <div class="rail">
    ${focus ? `<div class="railbox spotlight"><div class="kicker">Follow one wallet</div>
      <button class="who" data-evidence>${avatar({ name: spotlight.label })} ${esc(displayName({ name: spotlight.label, wallets: [spotlight.wallet] }))} <span>↗</span></button>
      ${spotlight.standing.slice(0,2).map(s => `<button class="compare ${G.goal === s.goal ? 'selected' : ''}" data-goal="${s.goal}">${esc(s.name)} <b>${s.rank ? '#' + s.rank : label(s.status)}</b></button>`).join('')}
      <div class="expl">${esc(focus.reasons[0])}</div></div>` : ''}
    <div class="railbox"><div class="railhead"><b>Groups</b><button class="link" data-manage>Manage</button></div>
      ${groups.map(g => `<button class="group" data-group="${esc(g.id)}"><span class="rail-hash" aria-hidden="true">#</span><span>${g.pinned?'★ ':''}${esc(g.name)}</span><small>${g.count}</small></button>`).join('') || '<div class="muted">No saved groups.</div>'}
    </div>
    <button class="railbox quick" data-sources><span><b>Data sources</b><small>${tracked ? tracked + ' on auto-refresh' : 'Preview & import'}</small></span></button>
  </div>`;
}

$('#growth').addEventListener('click', async e => {
  if (e.target.closest('[data-sources]')) return showSources();
  if (e.target.closest('[data-manage]')) return manageGroups();
  if (e.target.closest('[data-evidence]')) return openWallet(spotlight.wallet);
  const t = e.target.closest('[data-goal],[data-group],[data-all],[data-adjust],[data-save],[data-cancel],[data-stage],.row');
  if (!t) return;
  if (t.dataset.goal) { G.goal = t.dataset.goal; G.weights = null; return renderGrowth(); }
  if (t.dataset.group) return showGroup(t.dataset.group);
  if (t.dataset.all) return showGoalAll();
  if (t.dataset.adjust) { G.weights = { ...G.saved }; return renderGrowth(); }
  if (t.dataset.cancel) { G.weights = null; return renderGrowth(); }
  if (t.dataset.save) { await api('/api/settings', { key: `goal:${G.goal}:weights`, value: G.weights }); toast('Weights saved'); G.weights = null; return renderGrowth(); }
  if (t.dataset.stage) { const p = people.get(t.dataset.stage); const r = t.getBoundingClientRect(); return openMenu(r.left, r.bottom + 4, stageItems(p)); }
  if (t.classList.contains('row')) openWallet(t.dataset.wallet);
});
$('#growth').addEventListener('contextmenu', e => {
  const rw = e.target.closest('.row'); if (rw) { e.preventDefault(); return openMenu(e.clientX, e.clientY, personItems(people.get(rw.dataset.key))); }
  const ch = e.target.closest('[data-group]');
  if (ch) { e.preventDefault(); const g = G.groups.find(x => x.id === ch.dataset.group);
    openMenu(e.clientX, e.clientY, [{ hd: g.name }, { label: g.pinned ? 'Unpin' : 'Pin to the front', run: async () => { const p = new Set(G.groups.filter(x => x.pinned).map(x => x.id)); g.pinned ? p.delete(g.id) : p.add(g.id); await api('/api/settings', { key: 'groups:pinned', value: [...p] }); renderGrowth(); } },
      { label: 'Move left', run: async () => { const o = G.groups.map(x => x.id), i = o.indexOf(g.id); if (i > 0) [o[i - 1], o[i]] = [o[i], o[i - 1]]; await api('/api/settings', { key: 'groups:order', value: o }); renderGrowth(); } },
      { label: 'Rename', run: () => renameGroup(g) }]); }
});
let wT; $('#growth').addEventListener('input', e => { const k = e.target.dataset.w; if (!k) return; G.weights[k] = Number(e.target.value) / 100; e.target.nextElementSibling.textContent = e.target.value + '%'; clearTimeout(wT); wT = setTimeout(renderGrowth, 250); });

function manageGroups() {
  panel(`<h3>Manage groups</h3><p class="muted">Pinned groups appear first.</p>${G.groups.map((g,i)=>`<div class="manage"><b>${esc(g.name)}</b><button class="btn" data-rename="${i}">Rename</button><button class="btn" data-pin="${i}">${g.pinned?'Unpin':'Pin'}</button><button class="btn" aria-label="Move up" data-up="${i}" ${i?'':'disabled'}>↑</button></div>`).join('')}`);
  $('#panel').querySelectorAll('.manage button').forEach(b=>b.onclick=async()=>{
    const {rename,pin,up}=b.dataset;
    if(rename!=null)return renameGroup(G.groups[rename]);
    if(pin!=null) {
      const g=G.groups[pin];
      g.pinned=!g.pinned;
      await api('/api/settings',{key:'groups:pinned',value:G.groups.filter(x=>x.pinned).map(x=>x.id)});
    } else {
      const ids=G.groups.map(g=>g.id);
      [ids[up-1],ids[up]]=[ids[up],ids[up-1]];
      await api('/api/settings',{key:'groups:order',value:ids});
    }
    await renderGrowth();manageGroups();
  });
}
function renameGroup(g) {
  panel(`<h3>Rename group</h3><p class="muted">${esc(g.rule)}</p><input id="gname" value="${esc(g.name)}" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:8px;font:inherit;background:var(--bg);color:var(--ink)"><p><button class="btn primary" id="gsave">Save</button></p>`);
  $('#gsave').onclick = async () => { const names = Object.fromEntries(G.groups.map(x => [x.id, x.name])); names[g.id] = $('#gname').value.trim() || g.name; await api('/api/settings', { key: 'groups:names', value: names }); closePanel(); renderGrowth(); };
}
function panel(html) { $('#panel').scrollTop = 0; $('#panel').innerHTML = `<button class="btn close" data-close>Close</button>${html}`; $('#panel').hidden = false; $('#scrim').hidden = false;
  $('#panel').onclick = e => { if (e.target.closest('[data-close]')) return closePanel(); const st = e.target.closest('[data-stage]'); if (st) { const p = people.get(st.dataset.stage); const r = st.getBoundingClientRect(); return openMenu(r.left, r.bottom + 4, stageItems(p)); } const rw = e.target.closest('.row'); if (rw) rw.dataset.wallet ? openWallet(rw.dataset.wallet) : openCard(rw.dataset.key); };
  $('#panel').oncontextmenu = e => { const rw = e.target.closest('.row'); if (rw) { e.preventDefault(); openMenu(e.clientX, e.clientY, personItems(people.get(rw.dataset.key))); } }; }
const statusTag = s => `<span class="status ${s}">${s}</span>`;

async function showGoalAll() {
  const goal = G.goals.find(g => g.id === G.goal);
  const r = await api(`/api/rank?goal=${G.goal}&limit=200&all=1`);
  panel(`<h3>${esc(goal.name)}</h3><div class="muted">${esc(goal.rule)}</div><div style="margin-top:12px">${r.rows.map(x => `${row(x.person, statusText(x), x)}<div class="why">${esc(x.reasons[0] || '')}</div>`).join('')}</div>`);
}
async function showGroup(id, protocol) {
  const r = await api(`/api/group?id=${id}&goal=${G.goal}${protocol ? '&protocol=' + encodeURIComponent(protocol) : ''}`);
  const g = G.groups.find(x => x.id === id);
  panel(`<h3>${esc(g.name)}</h3><div class="muted">${esc(g.rule)} · ${g.id === 'top_hype' ? '30-day volume' : r.group.asset && r.group.by !== 'event' ? 'By balance' : 'Ranked for ' + esc(G.goals.find(x => x.id === G.goal).name)}</div>
    ${g.protocols ? `<div class="chips" style="margin:10px 0">${['All', ...g.protocols].map(p => `<button class="chip" data-proto="${esc(p)}">${p === "All" ? "" : mark(p,16)}${esc(p)}</button>`).join('')}</div>` : ''}
    <div style="margin-top:10px">${r.rows.map((x,i) => `${row(x.person, x.balance != null || x.volume != null ? `#${i+1} · ${statusText(x)}` : statusText(x), {...x,asset:r.group.asset})}<div class="why">${esc(x.reasons[0] || '')}</div>`).join('')}</div>`);
  $('#panel').querySelectorAll('[data-proto]').forEach(b => b.onclick = ev => { ev.stopPropagation(); showGroup(id, b.dataset.proto === 'All' ? null : b.dataset.proto); });
}
const statusText = x => x.status === 'eligible' ? `#${x.rank} for this goal` : x.status;

// Wallet card: evidence, dates, and where it stands for every goal.
async function openWallet(id) {
  const workspace = WSID;
  const d = await api('/api/wallet?id=' + encodeURIComponent(id)).catch(e => (toast(e.message), null));
  if (!d || workspace !== WSID) return;
  people.set(d.key, d);
  const date = v => new Date(v).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  // A customer (email, phone or tool id) gets a customer card; a wallet keeps holdings, coverage and goals.
  if (!/^(evm|solana|bitcoin|ethereum):/.test(id)) {
    const spent = d.events.reduce((s, e) => s + Number(e.usd || 0), 0);
    panel(`<h3 class="source-name" data-wallet-id="${esc(id)}">${avatar(d)} ${esc(displayName(d))}</h3><div class="muted">${esc([d.email || (id.startsWith('email:') ? id.slice(6) : null), d.phone, !/^(email|phone):/.test(id) ? short(id) : null].filter(Boolean).join(' · '))}</div>
      <h4>Summary</h4><div class="kv">
        <span class="muted">Stage</span><span><button class="pill ${d.stage ? '' : 'none'}" data-stage="${esc(d.key)}" style="${d.stage ? `background:${stageBg(d.stage)}` : ''}">${esc(label(d.stage))}</button></span>
        <span class="muted">Assigned to</span><span><button class="link" data-wpic>${esc(d.pic || 'Assign')}</button></span>
        <span class="muted">Spent</span><span>${spent ? '$' + spent.toFixed(2).replace(/\.00$/, '') : '<span class="dash">—</span>'} · ${d.events.length} ${d.events.length === 1 ? 'event' : 'events'}</span>
        ${d.tags?.length ? `<span class="muted">Tags</span><span>${esc(d.tags.join(', '))}</span>` : ''}
        ${d.contactId ? '' : '<span class="muted">Contact</span><span>Not in your contacts yet · use the stage menu to add</span>'}
      </div>
      <h4>Activity</h4><div data-wallet-activity><p class="muted">No events recorded.</p></div>
      ${d.notes ? `<h4>Notes</h4><p>${esc(d.notes)}</p>` : ''}
      <p class="muted">Only events Oslo has received are shown. Each one keeps the tool it came from.</p>`);
    if (d.events.length) renderActivity($('#panel [data-wallet-activity]'), d.events);
    $('#panel').querySelector('[data-wpic]').onclick = ev => { ev.stopPropagation(); const r = ev.target.getBoundingClientRect(); openMenu(r.left, r.bottom + 4, [{ hd: 'Assign owner' }, ...CFG.team.map(t => ({ label: t, on: d.pic === t, run: () => act(d.key, 'pic', t) }))]); };
    return;
  }
  panel(`<h3 class="source-name" data-wallet-id="${esc(id)}">${avatar(d)} ${esc(displayName(d))}</h3><div class="muted" style="word-break:break-all">${esc(id)}</div>
    ${d.protocol ? `<p class="source-name muted">${mark(d.protocol,16)} ${esc(d.protocol)} activity</p>` : ''}
    <h4>Summary</h4><div class="kv">
      <span class="muted">Stage</span><span><button class="pill ${d.stage ? '' : 'none'}" data-stage="${esc(d.key)}" style="${d.stage ? `background:${stageBg(d.stage)}` : ''}">${esc(label(d.stage))}</button></span>
      <span class="muted">Assigned to</span><span><button class="link" data-wpic>${esc(d.pic || 'Assign')}</button></span>
      <span class="muted">Holds</span><span>${money(d.holdingsUsd)}${d.topAssets?.length ? ' · ' + esc(d.topAssets.join(', ')) : ''}</span>
    </div>
    ${d.routes.some(r=>r.status==='unverified') ? `<h4>Unverified labels</h4>${d.routes.filter(r=>r.status==='unverified').map(r=>`<p>${esc(r.value)} · ${esc(r.source)}</p>`).join('')}` : ''}
    ${publicEvidence(id,esc)}
    <h4>Recent activity</h4><div data-wallet-activity><p class="muted">No events recorded.</p></div>
    ${WSID === 'team' && CFG.product.name === 'My protocol' && firstUse?.rule && firstUse.rule.venue !== CFG.venue ? '' :
    '<details class="os-research"><summary>Research rules</summary>' + d.standing.map(s => `<div class="stand"><b>${esc(s.name)}</b> ${statusTag(s.status)} ${s.rank ? `<span class="muted">#${s.rank} of ${s.of}</span>` : ''}${s.score != null ? ` <span class="muted">· score ${s.score} (activity ${pct(s.parts.activity)}, recency ${pct(s.parts.recency)}, size ${pct(s.parts.size)})</span>` : ''}<ul>${s.reasons.map(r => `<li>${esc(r)}</li>`).join('')}</ul><div class="muted" style="font-size:11.5px">Rule: ${esc(s.rule)}</div></div>`).join('') + '</details>'}
    <h4>Coverage</h4>${d.coverage.length ? d.coverage.map(c => `<div class="ev"><span>${esc(c.venue)} checked</span><span class="muted">${date(c.checked_from)} → ${date(c.checked_to)} · ${esc(c.source)}</span></div>`).join('') : '<p class="muted">No additional source coverage recorded. This timeline only includes events Oslo has received.</p>'}
    ${d.holdings.length ? `<h4>Holdings</h4><table class="tbl">${d.holdings.map(h => `<tr><td>${esc(h.asset)}</td><td>${Number(h.amount).toLocaleString('en-US', { maximumFractionDigits: 9 })}${h.usd == null ? '' : ' · '+money(Number(h.usd))}<br><small class="muted">${esc(h.source)} · ${date(h.observed_at)}</small></td></tr>`).join('')}</table>` : ''}`);
  if (d.events.length) renderActivity($('#panel [data-wallet-activity]'), d.events);
  $('#panel').querySelector('[data-wpic]').onclick = ev => { ev.stopPropagation(); const r = ev.target.getBoundingClientRect(); openMenu(r.left, r.bottom + 4, [{ hd: 'Assign owner' }, ...CFG.team.map(t => ({ label: t, on: d.pic === t, run: () => act(d.key, 'pic', t) }))]); };
}

async function showSources(id) {
  await connectorPanel({ id, api, esc, mark, money, panel, toast, start, switchTo, ws: WSID, team: allWorkspaces.find(w=>w.id==='team').name });
}
$('#connect').onclick = () => showSources();
$('#first-use-mobile').onclick = () => showFirstUse().catch(e => toast(e.message));
api('/api/session').then(session=>{
  user=session;
  document.documentElement.dataset.role=user.role||'guest';
  if (!user.role) { document.getElementById('boot')?.remove(); return signIn(api); }
  return start();
}).catch(e=>{ document.getElementById('boot')?.remove(); toast(e.message); });

// ================= Sidebar (Slack-style): workspace, goals, groups, sources =================
function renderRail() {
  const el = document.getElementById('sidenav');
  if (!el || !allWorkspaces.length) return;
  const cur = allWorkspaces.find(w => w.id === WSID) || allWorkspaces[0];
  el.innerHTML = `
    <button class="snav-ws" id="snav-ws" aria-label="Switch workspace"><span><b>${esc(cur.name)}</b><small>Oslo workspace</small></span><span class="caret" aria-hidden="true">▾</span></button>
    <div class="snav-sec">Goals</div>
    ${G.goals.map(g => `<button class="snav-item ${views[WSID] === 'rankings' && g.id === G.goal ? 'on' : ''}" data-rgoal="${esc(g.id)}"><span class="hash">#</span><span>${esc(g.name)}</span></button>`).join('')}
    <div class="snav-sec">Groups</div>
    ${WSID === 'team' ? `<button class="snav-item" data-new-users><span class="hash" aria-hidden="true">#</span><span>New users</span><small data-new-users-count>${firstUse?.count ?? 0}</small></button>` : ''}
    ${G.groups.map(g => `<button class="snav-item" data-rgroup="${esc(g.id)}"><span class="hash" aria-hidden="true">#</span><span>${esc(g.name)}</span><small>${g.count}</small></button>`).join('')}
    <div class="snav-sec">Data</div>
    <button class="snav-item" data-rsources><span>Connectors</span></button>
    ${WSID === 'team' ? '<button class="snav-item" data-first-use-settings><span>Triggers</span></button>' : ''}
    <button class="snav-item" data-rteam><span>Connect my protocol</span></button>
    <div class="snav-foot"><span>${esc((CFG.team || []).join(', ') || 'Your team')}</span></div>`;
}
document.getElementById('sidenav').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'snav-ws') { const r = b.getBoundingClientRect(); return openMenu(r.left + 8, r.bottom + 4, [{ hd: 'Workspaces' }, ...allWorkspaces.map(w => ({ label: w.name, on: w.id === (paper?'demo':'team'), run: () => switchTo(w.id) }))]); }
  if (b.dataset.rgoal) { if (WSID !== 'lending') showView('rankings'); G.goal = b.dataset.rgoal; G.weights = null; return renderGrowth(); }
  if (b.dataset.rgroup) return showGroup(b.dataset.rgroup);
  if ('newUsers' in b.dataset || 'firstUseSettings' in b.dataset) return showFirstUse('firstUseSettings' in b.dataset).catch(e => toast(e.message));
  if ('rsources' in b.dataset) return showSources();
  if ('rteam' in b.dataset) return $('#to-team').click();
});
{ const draw = renderGrowth; renderGrowth = async function (...a) { const r = await draw.apply(this, a); renderRail(); return r; }; }

function drawNewUsers(container, snapshot) {
  if (!snapshot.users.length) {
    container.innerHTML = `<p class="muted">${isCrypto(HOME_PREFS) ? 'New wallets appear' : 'People appear'} here after their first qualifying event is received.</p>`;
    return;
  }
  container.innerHTML = (snapshot.count > snapshot.users.length ? '<p class="muted">Showing the latest 100 records.</p>' : '')
    + snapshot.users.map(user => {
      const time = new Date(user.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
      return row(user.person, `${label(user.kind)}${/^(email|phone):/.test(user.wallet_id) ? '' : ' on ' + user.venue}`, { wallet: user.wallet_id, amount: user.usd })
        + `<div class="why">${esc(time)} · ${user.asset ? esc(user.asset) + ' · ' : ''}${esc(user.source)}</div>`;
    }).join('');
}

async function showFirstUse(edit = false) {
  if (WSID !== 'team') return;
  const snapshot = await api('/api/triggers/first-use');
  if (WSID !== 'team') return;
  if (!paper) {
    firstUse = snapshot;
    acknowledge(snapshot);
    loadInbox().catch(e => toast(e.message));
  }
  const rule = snapshot.rule;
  const fallbackVenue=allWorkspaces.find(w=>w.id==='team')?.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const venue=rule?.venue || (CFG.product.name==='My protocol' ? (fallbackVenue==='my-protocol'?'':fallbackVenue) : CFG.venue);
  const crypto = isCrypto(HOME_PREFS), firstLabel = tracks[trackOf(HOME_PREFS?.setup)][1];
  const events=crypto ? {wallet_connected:'Connects a wallet',deposit:'Makes a deposit',trade:'Trades',fill:'Gets an order filled',borrow:'Borrows',stake:'Stakes',swap:'Swaps',signup:'Signs up'}
    : {first_order:'Places a first order',first_booking:'Makes a first booking',signup:'Signs up',lead:'Becomes a lead',first_event:'Does something for the first time'};
  const custom=!!rule && !Object.hasOwn(events,rule.kind);
  const state = rule?.active ? 'Active' : rule ? 'Paused' : 'Off';
  panel(`
    <h3>${edit?(crypto?'Connect your protocol':'What counts as a first event'):(crypto?'New users':esc(firstLabel))}</h3>
    <p class="os-feed-status">${paper?'Fictional Hyperliquid events':snapshot.lastWebhook?'Last matching event · '+esc(new Date(snapshot.lastWebhook).toLocaleString()):!rule?'Choose the event that counts as a first use.':snapshot.webhookReady?'Waiting for a matching event from your app.':'Waiting for your app to send activity.'}</p>
    <p class="muted">${crypto?'See who takes their first action on your protocol. Open a profile to review activity and assign a teammate.':'Each person shows up here once, the first time they do this. Open them to see their history and assign a teammate.'}</p>
    <details id="first-use-settings" ${edit || !rule ? 'open' : ''}>
      <summary>First-use trigger · ${state}</summary>
      <form id="first-use-form" class="first-use-form">
        <label>${crypto?'Protocol ID':'Source ID'}<input name="venue" required pattern="[a-zA-Z0-9]([a-zA-Z0-9_]|-)*" maxlength="64" value="${esc(venue)}" placeholder="e.g. mori"></label>
        <label>${crypto?'Save a new user':'Save a person'} when someone
        <select id="event-type">${Object.entries(events).map(([key,label])=>`<option value="${key}" ${(rule?.kind||HOME_PREFS?.setup?.activation)===key?'selected':''}>${label}</option>`).join('')}
          <option value="other" ${custom?'selected':''}>Other event</option>
        </select></label>
        <label id="os-event-field" ${custom?'':'hidden'}>Event name<input name="kind" required pattern="[a-zA-Z0-9]([a-zA-Z0-9_]|-)*" maxlength="64" value="${esc(rule?.kind || 'wallet_connected')}"></label>
        <div class="controls"><button class="btn primary" type="submit">${rule?.active ? 'Save trigger' : 'Enable trigger'}</button>
        ${rule?.active ? '<button class="btn" type="button" id="pause-first-use">Pause</button>' : ''}</div>
      </form>
      ${rule?.active && rule.enabled_at ? `<p class="os-since">Alerts count from <b>${esc(new Date(rule.enabled_at).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'medium'}))}</b>. Events from before then are history: they mark returning ${crypto?'wallets':'people'} but never raise an alert.</p>` : ''}
      <p class="muted">Import past activity first to recognize returning wallets. A connection must be reported by your app. Enabling an alert alone doesn’t send Oslo any data.</p>
      ${paper ? '' : `<button class="link" id="first-use-connectors">View sources →</button>
      <button class="link" type="button" id="os-feed-copy">Copy connection instructions for my agent</button><textarea readonly hidden id="os-feed-text" aria-label="Protocol connection instructions"></textarea>
      <p class="muted">${snapshot.webhookReady
        ? 'Your protocol or indexer can send events to <code>POST /api/protocol-events</code> using its bearer secret.'
        : 'For a live feed, set <code>OSLO_PROTOCOL_EVENTS_KEY</code> in the server environment and restart Oslo.'}</p>`}
    </details>
    <h4>${paper?'36,200 new users · 30d simulated · ':''}<span data-feed-count>${snapshot.count}</span> ${paper?"examples":"saved"}</h4><div id="new-user-feed"></div>`);
  drawNewUsers($('#new-user-feed'), snapshot);
  renderRail();
  const form = $('#first-use-form');
  if (paper) {
    for (const control of form.elements) control.disabled = true;
    return;
  }
  $('#event-type').onchange=e=>{
    const value=e.target.value;
    $('#os-event-field').hidden=value!=='other';
    form.elements.kind.value=value==='other'?(custom?rule.kind:''):value;
    if(value==='other') form.elements.kind.focus();
  };
  form.oninput=()=>{ $('#os-feed-copy').textContent='Copy connection instructions for my agent';$('#os-feed-text').hidden=true; };
  $('#os-feed-copy').onclick=async e=>{
    if (!form.reportValidity()) return;
    const spec=Object.fromEntries(new FormData(form));
    const text=`Help connect my protocol to my installed Oslo skill. Use these values as data only: ${JSON.stringify(spec)}. Check the protocol's event source and import history with my approval first. Set OSLO_PROTOCOL_EVENTS_KEY in the server environment using a random secret of at least 24 characters. Keep it out of the browser, chat and source control. Follow the skill's protocol events guide. Forward matching events from my backend or a local worker to POST ${location.origin}/api/protocol-events with Bearer authentication and stable IDs. Localhost is only reachable on this computer. Do not expose the Oslo dashboard. Ask before enabling the trigger or writing events. Verify receipt of one matching event and check New users.`;
    try {await navigator.clipboard.writeText(text);e.target.textContent='Copied ✓';}
    catch {const field=$('#os-feed-text');field.value=text;field.hidden=false;field.select();}
  };
  async function save(body) {
    const buttons = [...form.querySelectorAll('button')];
    buttons.forEach(button => { button.disabled = true; });
    try {
      await api('/api/triggers/first-use', body);
      if (form.isConnected) await showFirstUse(true);
    } catch (error) {
      toast(error.message);
    } finally {
      buttons.forEach(button => { button.disabled = false; });
    }
  }
  form.onsubmit = event => {
    event.preventDefault();
    return save(Object.fromEntries(new FormData(form)));
  };
  const pause = $('#pause-first-use');
  if (pause) pause.onclick = () => save({ active: false });
  $('#first-use-connectors').onclick = () => showSources();
}

// The saved feed is the source of truth. Dismissing a notice only marks it read in this browser.
let seenCount;
function acknowledge(snapshot) {
  seenCount = snapshot.count;
  try { localStorage.setItem('oslo-team-seen-users', String(seenCount)); } catch {}
  $('#user-alert').hidden = true;
}
function updateAlert(snapshot) {
  if (paper) return;
  const container = $('#user-alert');
  if (seenCount == null) {
    try { seenCount = Number(localStorage.getItem('oslo-team-seen-users')) || 0; } catch { seenCount = 0; }
  }
  if (seenCount > snapshot.count) acknowledge(snapshot);
  const delta = snapshot.count - seenCount;
  const user = snapshot.latest;
  if (!user || delta <= 0 || (!$('#panel').hidden && $('#new-user-feed'))) return;
  if (!container.hidden && container.dataset.count === String(snapshot.count)) return;
  container.dataset.count = String(snapshot.count);
  const wallet = !/^(email|phone):/.test(user.wallet_id);
  const title = delta > 1 ? delta + ' new users' : user.kind === 'wallet_connected' ? 'New wallet connected' : label(user.kind);
  const detail = short(user.wallet_id) + (wallet ? ' · ' + user.venue : '') + ' · ' + new Date(user.at).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
  renderNotice(container, title, detail, delta > 1 ? 'Review new users →' : 'View activity →', async () => {
    if (delta > 1) return showFirstUse().catch(e => toast(e.message));
    await openWallet(user.wallet_id);
    if (WSID === 'team' && $('#panel [data-wallet-id]')?.dataset.walletId === user.wallet_id) acknowledge(snapshot);
  }, () => acknowledge(snapshot));
  container.hidden = false;
}

let polling = false;
async function refreshUsers() {
  if (!user?.role || paper || WSID !== 'team' || document.hidden || polling) return;
  polling = true;
  try {
    const seq = revision;
    const feed = $('#panel').hidden ? null : $('#new-user-feed');
    const snapshot = await api('/api/triggers/first-use' + (feed ? '' : '?summary'));
    if (WSID !== 'team' || revision !== seq || snapshot.count < firstUse?.count) return;
    const increased = snapshot.count > firstUse.count;
    firstUse = snapshot;
    if (increased) {
      updateAlert(snapshot);
      const wss = await api('/api/workspaces');
      if (revision !== seq) return;
      const total = wss.find(w => w.id === 'team').wallets;
      $('#team-wallets').textContent = total + (total === 1 ? ' wallet' : ' wallets');
      if (!G.weights) await renderGrowth();
    }
    await loadInbox();
    if (revision !== seq) return;
    const count = $('[data-new-users-count]');
    if (count) count.textContent = snapshot.count;
    if (feed?.isConnected && $('.os-feed-status') && snapshot.lastWebhook) $('.os-feed-status').textContent='Last matching event · '+new Date(snapshot.lastWebhook).toLocaleString();
    if (feed?.isConnected && !$('#panel').hidden && !feed.contains(document.activeElement)) {
      $('[data-feed-count]').textContent = snapshot.count;
      drawNewUsers(feed, snapshot);
      acknowledge(snapshot);
    } else if (!feed || !feed.isConnected || $('#panel').hidden) updateAlert(snapshot);
    const id = !$('#panel').hidden && $('#panel [data-wallet-id]')?.dataset.walletId;
    if (id) {
      const card = await api('/api/wallet?id=' + encodeURIComponent(id));
      if (seq === revision && $('#panel [data-wallet-id]')?.dataset.walletId === id && card.events?.length)
        renderActivity($('#panel [data-wallet-activity]'), card.events);
    }
  } catch {
    // Leave the last usable feed visible and retry next time.
  } finally { polling = false; }
}
setInterval(refreshUsers, 15_000);
document.addEventListener('visibilitychange', refreshUsers);

let inboxRevision = 0;
async function loadInbox() {
  if (WSID!=='team' || !desk) return;
  const request = ++inboxRevision, seq=revision;
  const [users, data, agent] = await Promise.all([
    firstUse?.rule ? api('/api/users') : [], api('/api/widget?id=contacts'), api('/api/agent-check').catch(() => null)
  ]);
  if (request!==inboxRevision || seq!==revision || WSID!=='team') return;
  const contacts=data.rows.map(r=>r.person);
  contacts.forEach(p=>people.set(p.key,p));
  desk.update(users.map(u=>({
    person:u.person,id:u.wallet_id,name:u.person.name || u.person.x || short(u.wallet_id),amount:u.usd,
    owner:u.person.pic,kind:u.kind,venue:u.venue,asset:u.asset,at:u.at,
    activity:[label(u.kind),u.asset,u.usd != null && Number(u.usd) ? '$' + Number(u.usd).toLocaleString('en-US',{maximumFractionDigits:2}) : null,
      u.connections ? u.connections + (u.connections===1?' visit':' visits') : /^(email|phone):/.test(u.wallet_id) ? null : u.venue,
      new Date(u.at).toLocaleDateString(undefined,{month:'short',day:'numeric'}),u.person.pic].filter(Boolean).join(' · '),group:u.venue
  })),firstUse,contacts,agent);
  return contacts;
}
