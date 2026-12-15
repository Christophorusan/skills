// Oslo home screen. Widgets you can add, remove, resize and reorder; one contact row everywhere.
const $ = s => document.querySelector(s);
// The workspace this tab is in (Slack-style): 'demo' (Hyperliquid example) or 'team' (your own data).
let WSID = (() => { try { return localStorage.getItem('oslo-ws') || 'demo'; } catch { return 'demo'; } })();
const api = (path, body) => fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json', 'x-oslo-workspace': WSID }, body: JSON.stringify(body) } : { headers: { 'x-oslo-workspace': WSID } })
  .then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error || r.statusText); return j; });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ROWS = { s: 4, m: 6, l: 12 };

let CFG, CAT, LAYOUT = [];
const people = new Map();              // key -> person, so menus and the card can find them

// ---------- the one contact row: name · value · fit · stage ----------
const money = v => v == null ? '<span class="dash">—</span>' : v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `$${Math.round(v / 1e3)}k` : `$${Math.round(v)}`;
const label = s => s ? s.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()) : 'Add';
function displayName(p) { return p.name || (p.x ? '@' + p.x : p.wallets[0] ? short(p.wallets[0]) : 'Unknown'); }
function short(w) { const a = w.split(':').pop(); return a.slice(0, 4) + '…' + a.slice(-4); }
function sub(p, meta) { return meta || (p.x && p.name ? '@' + p.x : p.wallets.length ? short(p.wallets[0]) : ''); }

function row(p, meta) {
  people.set(p.key, p);
  const fit = p.fit == null ? '<span class="dash">—</span>' : p.fit;
  return `<div class="row" data-key="${esc(p.key)}" title="${esc(p.fitWhy || '')}">
    <div class="av">${esc(displayName(p).replace('@', '').slice(0, 1).toUpperCase())}</div>
    <div class="nm"><b>${esc(displayName(p))}</b><small>${esc(sub(p, meta))}</small></div>
    <div class="val">${money(p.holdingsUsd)}</div>
    <div class="fit ${p.fit >= 70 ? 'hi' : ''}">${fit}</div>
    <button class="pill ${p.stage ? '' : 'none'}" data-stage="${esc(p.key)}" style="${p.stage ? `background:var(--s-${p.stage})` : ''}">${esc(label(p.stage))}</button>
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
      html = d.health.map(h => `<div class="hl"><span>${esc(h.source)}</span><span class="${h.ok ? 'ok' : 'bad'}">${h.ok ? 'fresh' : h.error ? 'failing' : 'stale'}${h.hours != null ? ` · ${h.hours}h ago` : ''}</span></div>`).join('') || '<p class="empty">No sources have run yet.</p>';
    } else {
      html = d.rows.slice(0, n).map(r => row(r.person, r.meta)).join('');
    }
    if (!html) html = `<p class="empty">${meta.missing?.length ? 'Needs ' + esc(meta.missing.join(', ')) : 'Nothing here yet.'}</p>`;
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
document.addEventListener('click', e => { if (!e.target.closest('#menu') && !e.target.closest('[data-stage],[data-wmenu]')) $('#menu').hidden = true; });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { $('#menu').hidden = true; closePanel(); $('#gallery').hidden = true; } });

function stageItems(p) {
  return [{ hd: 'Stage' }, ...CFG.stages.map(s => ({ label: label(s), on: p.stage === s, run: () => act(p.key, 'stage', s) }))];
}
function personItems(p) {
  const items = [{ label: 'Open card', run: () => openCard(p.key) }, ...stageItems(p),
    { hd: 'PIC' }, ...CFG.team.map(t => ({ label: t, on: p.pic === t, run: () => act(p.key, 'pic', t) })),
    ...(p.pic ? [{ label: 'No PIC', run: () => act(p.key, 'pic', null) }] : [])];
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
    toast(action === 'stage' ? `${displayName(card)}: ${label(value)}` : action === 'pic' ? (value ? `PIC: ${value}` : 'PIC removed') : action === 'archive' ? 'Archived' : 'Added as contact');
    await Promise.all([render(), renderGrowth()]);
    if (!$('#panel').hidden) openCard(card.key);
  } catch (e) { toast(e.message); }
}

// ---------- events on the home screen ----------
$('#home').addEventListener('click', e => {
  const st = e.target.closest('[data-stage]');
  if (st) { const p = people.get(st.dataset.stage); const r = st.getBoundingClientRect(); return openMenu(r.left, r.bottom + 4, p.stage ? stageItems(p) : [{ label: 'Add as contact', run: () => act(p.key, 'add') }, ...stageItems(p)]); }
  const wm = e.target.closest('[data-wmenu]');
  if (wm) { const r = wm.getBoundingClientRect(); return openMenu(r.left - 150, r.bottom + 4, widgetItems(+wm.dataset.wmenu)); }
  const all = e.target.closest('[data-all]');
  if (all) return showAll(all.dataset.all);
  const rw = e.target.closest('.row');
  if (rw && !e.target.closest('a')) openCard(rw.dataset.key);
});
$('#home').addEventListener('contextmenu', e => {
  const rw = e.target.closest('.row');
  if (rw) { e.preventDefault(); return openMenu(e.clientX, e.clientY, personItems(people.get(rw.dataset.key))); }
  const w = e.target.closest('.w');
  if (w) { e.preventDefault(); openMenu(e.clientX, e.clientY, widgetItems(+w.dataset.i)); }
});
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
function closePanel() { $('#panel').hidden = true; $('#scrim').hidden = $('#gallery').hidden; }
async function openCard(key) {
  if (key.startsWith('w:')) return openWallet(key.slice(2));
  const p = await api('/api/person?key=' + encodeURIComponent(key)).catch(e => (toast(e.message), null));
  if (!p) return;
  people.set(p.key, p);
  const st = s => s.replace(/_/g, ' ');
  $('#panel').innerHTML = `<button class="btn close" data-close>Close</button>
    <h3>${esc(displayName(p))}</h3><div class="muted">${[p.x && '@' + p.x, p.telegram && 'Telegram ' + p.telegram].filter(Boolean).map(esc).join(' · ') || '&nbsp;'}</div>
    <h4>Summary</h4><div class="kv">
      <span class="muted">Stage</span><span><button class="pill ${p.stage ? '' : 'none'}" data-cstage style="${p.stage ? `background:var(--s-${p.stage})` : ''}">${esc(label(p.stage))}</button></span>
      <span class="muted">Value</span><span>${money(p.holdingsUsd)}${p.topAssets?.length ? ' · ' + esc(p.topAssets.join(', ')) : ''}</span>
      <span class="muted">Fit</span><span><b>${p.fit ?? '—'}</b>${p.fitWhy ? ' · ' + esc(p.fitWhy) : ''}</span>
      <span class="muted">PIC</span><span><button class="link" data-cpic>${esc(p.pic || 'Assign')}</button></span>
      ${p.follower ? `<span class="muted">Follows you</span><span>${p.follower.gone_at ? 'left ' + new Date(p.follower.gone_at).toLocaleDateString() : 'since ' + new Date(p.follower.first_seen).toLocaleDateString()}</span>` : ''}
    </div>
    ${p.fitRows.length ? `<h4>Why this fit</h4><table class="tbl">${p.fitRows.slice(0, 1).map(f => `<tr><td>Match</td><td>${Math.round(f.match * 100)}%</td></tr><tr><td>Readiness</td><td>${Math.round(f.readiness * 100)}%</td></tr><tr><td>Reach</td><td>${Math.round(f.reach * 100)}%</td></tr>`).join('')}</table>` : ''}
    ${p.holdings.length ? `<h4>Holdings</h4><table class="tbl">${p.holdings.slice(0, 12).map(h => `<tr><td>${esc(h.asset)} <span class="muted">${esc(short(h.wallet_id))}</span></td><td>${money(Number(h.usd))}</td></tr>`).join('')}</table>` : ''}
    ${p.positions.length ? `<h4>Ending soon</h4><table class="tbl">${p.positions.map(x => `<tr><td>${esc(x.asset)} ${esc(x.kind)} · ${esc(x.venue)}</td><td>${new Date(x.ends_at).toLocaleDateString()} · ${money(Number(x.notional_usd))}</td></tr>`).join('')}</table>` : ''}
    ${p.routes.length ? `<h4>How to reach them</h4><table class="tbl">${p.routes.map(r => `<tr><td>${esc(r.kind)} ${esc(r.value)}</td><td class="muted">${esc(r.status)}</td></tr>`).join('')}</table>` : ''}
    ${p.wallets.length ? `<h4>Wallets</h4><table class="tbl">${p.wallets.map(w => `<tr><td>${esc(w.split(':')[0])}</td><td><code>${esc(short(w))}</code></td></tr>`).join('')}</table>` : ''}
    ${p.contactId ? `<h4>Notes</h4><textarea id="notes" placeholder="Context for the team">${esc(p.notes || '')}</textarea>` : ''}
    ${p.history.length ? `<h4>Stage history</h4><table class="tbl">${p.history.map(h => `<tr><td>${esc(st(h.from_stage || 'new'))} → ${esc(st(h.to_stage))} <span class="muted">${esc(h.by || '')}</span></td><td class="muted">${new Date(h.at).toLocaleDateString()}</td></tr>`).join('')}</table>` : ''}`;
  $('#panel').hidden = false; $('#scrim').hidden = false;
  $('#panel').onclick = e => {
    if (e.target.closest('[data-close]')) return closePanel();
    const r = e.target.getBoundingClientRect();
    if (e.target.closest('[data-cstage]')) return openMenu(r.left, r.bottom + 4, stageItems(p));
    if (e.target.closest('[data-cpic]')) return openMenu(r.left, r.bottom + 4, [{ hd: 'PIC' }, ...CFG.team.map(t => ({ label: t, on: p.pic === t, run: () => act(p.key, 'pic', t) }))]);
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
async function start() {
  const wss = await api('/api/workspaces');
  if (!wss.some(w => w.id === WSID)) WSID = 'demo';
  $('#ws').innerHTML = wss.map(w => `<option value="${w.id}" ${w.id === WSID ? 'selected' : ''}>${esc(w.name)}${w.id === 'team' && !w.wallets ? ' (empty)' : ''}</option>`).join('');
  [CFG, CAT, LAYOUT] = await Promise.all([api('/api/config'), api('/api/catalogue'), api('/api/layout')]);
  const cur = wss.find(w => w.id === WSID);
  $('#banner').hidden = !cur.label;
  $('#banner').innerHTML = cur.label ? `<b>${esc(cur.label)}</b> · 70 made-up wallets so you can see how Oslo works. Hyperliquid does not use, sponsor or endorse Oslo. Switch to <b>My protocol</b> at the top for your own data.` : '';
  document.title = `Oslo · ${cur.name}`;
  await renderGrowth();
  render();
}
$('#ws').onchange = e => { WSID = e.target.value; try { localStorage.setItem('oslo-ws', WSID); } catch {} G.goal = null; G.weights = null; start(); };
start();


// ================= Growth: goals, groups, evidence, connectors =================
const G = { goal: null, goals: [], weights: null, saved: null, groups: [] };
const pct = v => Math.round(v * 100);

async function renderGrowth() {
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
  el.innerHTML = `<div class="gcard">
    <div class="gtabs">${G.goals.map(g => `<button class="gtab ${g.id === G.goal ? 'on' : ''}" data-goal="${g.id}">${esc(g.name)}</button>`).join('')}</div>
    <div class="gq">${esc(goal.question || goal.name)}</div><div class="grule">Rule: ${esc(goal.rule)} · <span class="gcounts">${r.counts.eligible} eligible · ${r.counts.unknown} unknown (not checked) · ${r.counts.excluded} excluded</span></div>
    ${r.rows.length ? r.rows.map(x => `${row(x.person, `#${x.rank} · ${x.chain}`)}<div class="why">${esc(x.reasons.slice(0, 2).join(' · '))} ${mv(x)}</div>`).join('') : '<p class="empty">Nobody matches this goal yet. Connect a source or import events.</p>'}
    ${G.weights ? `<div class="wts">${['activity', 'recency', 'size'].map(k => `<span>${k[0].toUpperCase() + k.slice(1)}</span><input type="range" min="0" max="100" value="${pct(G.weights[k] || 0)}" data-w="${k}"><span>${pct(G.weights[k] || 0)}%</span>`).join('')}</div>
      <div class="muted" style="font-size:12px">Preview: arrows show how ranks move against the saved weights. Contactability and consent are never part of the score.</div>` : ''}
    <div class="gfoot"><div class="chips">${groups.map(g => `<button class="chip ${g.pinned ? 'pin' : ''}" data-group="${g.id}">${esc(g.name)}<small>${g.count}</small></button>`).join('')}</div>
      <div class="chips"><button class="btn" data-all="1">See all</button>${G.weights ? '<button class="btn" data-cancel="1">Cancel</button><button class="btn primary" data-save="1">Save weights</button>' : '<button class="btn" data-adjust="1">Adjust ranking</button>'}</div></div>
  </div>`;
}

$('#growth').addEventListener('click', async e => {
  const t = e.target.closest('[data-goal],[data-group],[data-all],[data-adjust],[data-save],[data-cancel],[data-stage],.row');
  if (!t) return;
  if (t.dataset.goal) { G.goal = t.dataset.goal; G.weights = null; return renderGrowth(); }
  if (t.dataset.group) return showGroup(t.dataset.group);
  if (t.dataset.all) return showGoalAll();
  if (t.dataset.adjust) { G.weights = { ...G.saved }; return renderGrowth(); }
  if (t.dataset.cancel) { G.weights = null; return renderGrowth(); }
  if (t.dataset.save) { await api('/api/settings', { key: `goal:${G.goal}:weights`, value: G.weights }); toast('Weights saved'); G.weights = null; return renderGrowth(); }
  if (t.dataset.stage) { const p = people.get(t.dataset.stage); const r = t.getBoundingClientRect(); return openMenu(r.left, r.bottom + 4, stageItems(p)); }
  if (t.classList.contains('row')) openCard(t.dataset.key);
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

function renameGroup(g) {
  panel(`<h3>Rename group</h3><p class="muted">${esc(g.rule)}</p><input id="gname" value="${esc(g.name)}" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:8px;font:inherit;background:var(--bg);color:var(--ink)"><p><button class="btn primary" id="gsave">Save</button></p>`);
  $('#gsave').onclick = async () => { const names = Object.fromEntries(G.groups.map(x => [x.id, x.name])); names[g.id] = $('#gname').value.trim() || g.name; await api('/api/settings', { key: 'groups:names', value: names }); closePanel(); renderGrowth(); };
}
function panel(html) { $('#panel').innerHTML = `<button class="btn close" data-close>Close</button>${html}`; $('#panel').hidden = false; $('#scrim').hidden = false;
  $('#panel').onclick = e => { if (e.target.closest('[data-close]')) return closePanel(); const st = e.target.closest('[data-stage]'); if (st) { const p = people.get(st.dataset.stage); const r = st.getBoundingClientRect(); return openMenu(r.left, r.bottom + 4, stageItems(p)); } const rw = e.target.closest('.row'); if (rw) openCard(rw.dataset.key); };
  $('#panel').oncontextmenu = e => { const rw = e.target.closest('.row'); if (rw) { e.preventDefault(); openMenu(e.clientX, e.clientY, personItems(people.get(rw.dataset.key))); } }; }
const statusTag = s => `<span class="status ${s}">${s}</span>`;

async function showGoalAll() {
  const goal = G.goals.find(g => g.id === G.goal);
  const r = await api(`/api/rank?goal=${G.goal}&limit=200&all=1`);
  panel(`<h3>${esc(goal.name)}</h3><div class="muted">${esc(goal.rule)}</div><div style="margin-top:12px">${r.rows.map(x => `${row(x.person, `${x.rank ? '#' + x.rank + ' · ' : ''}${x.status}`)}<div class="why">${esc(x.reasons[0] || '')}</div>`).join('')}</div>`);
}
async function showGroup(id, protocol) {
  const r = await api(`/api/group?id=${id}&goal=${G.goal}${protocol ? '&protocol=' + encodeURIComponent(protocol) : ''}`);
  const g = G.groups.find(x => x.id === id);
  panel(`<h3>${esc(g.name)}</h3><div class="muted">${esc(g.rule)} · ranked for “${esc(G.goals.find(x => x.id === G.goal).name)}”</div>
    ${g.protocols ? `<div class="chips" style="margin:10px 0">${['All', ...g.protocols].map(p => `<button class="chip" data-proto="${p}">${p}</button>`).join('')}</div>` : ''}
    <div style="margin-top:10px">${r.rows.map(x => `${row(x.person, `${statusText(x)}`)}<div class="why">${esc(x.reasons[0] || '')}</div>`).join('')}</div>`);
  $('#panel').querySelectorAll('[data-proto]').forEach(b => b.onclick = ev => { ev.stopPropagation(); showGroup(id, b.dataset.proto === 'All' ? null : b.dataset.proto); });
}
const statusText = x => x.status === 'eligible' ? `#${x.rank} for this goal` : x.status;

// Wallet card: evidence, dates, and where it stands for every goal.
async function openWallet(id) {
  const d = await api('/api/wallet?id=' + encodeURIComponent(id)).catch(e => (toast(e.message), null));
  if (!d) return;
  people.set(d.key, d);
  const date = v => new Date(v).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  panel(`<h3>${esc(displayName(d))}</h3><div class="muted" style="word-break:break-all">${esc(id)}${d.protocol ? ' · ' + esc(d.protocol) : ''}</div>
    <h4>Summary</h4><div class="kv">
      <span class="muted">Stage</span><span><button class="pill ${d.stage ? '' : 'none'}" data-stage="${esc(d.key)}" style="${d.stage ? `background:var(--s-${d.stage})` : ''}">${esc(label(d.stage))}</button></span>
      <span class="muted">PIC</span><span><button class="link" data-wpic>${esc(d.pic || 'Assign')}</button></span>
      <span class="muted">Holds</span><span>${money(d.holdingsUsd)}${d.topAssets?.length ? ' · ' + esc(d.topAssets.join(', ')) : ''}</span>
    </div>
    <h4>Where they stand</h4>${d.standing.map(s => `<div class="stand"><b>${esc(s.name)}</b> ${statusTag(s.status)} ${s.rank ? `<span class="muted">#${s.rank} of ${s.of}</span>` : ''}${s.score != null ? ` <span class="muted">· score ${s.score} (activity ${pct(s.parts.activity)}, recency ${pct(s.parts.recency)}, size ${pct(s.parts.size)})</span>` : ''}<ul>${s.reasons.map(r => `<li>${esc(r)}</li>`).join('')}</ul><div class="muted" style="font-size:11.5px">Rule: ${esc(s.rule)}</div></div>`).join('')}
    <h4>Activity</h4>${d.events.length ? d.events.map(e => `<div class="ev"><span>${esc(e.kind)} on ${esc(e.venue)} · ${esc(e.asset || '')} ${money(e.usd)}</span><span class="muted">${date(e.at)} · ${esc(e.source)}</span></div>`).join('') : '<p class="muted">No events recorded.</p>'}
    <h4>Coverage</h4>${d.coverage.length ? d.coverage.map(c => `<div class="ev"><span>${esc(c.venue)} checked</span><span class="muted">${date(c.checked_from)} → ${date(c.checked_to)} · ${esc(c.source)}</span></div>`).join('') : '<p class="muted">No source has checked this wallet on the venue yet, so “no fill” would be a guess. Status shows as Unknown.</p>'}
    ${d.holdings.length ? `<h4>Holdings</h4><table class="tbl">${d.holdings.map(h => `<tr><td>${esc(h.asset)}</td><td>${Number(h.amount).toLocaleString('en-US', { maximumFractionDigits: 2 })} · ${money(Number(h.usd))}</td></tr>`).join('')}</table>` : ''}`);
  $('#panel').querySelector('[data-wpic]').onclick = ev => { ev.stopPropagation(); const r = ev.target.getBoundingClientRect(); openMenu(r.left, r.bottom + 4, [{ hd: 'PIC' }, ...CFG.team.map(t => ({ label: t, on: d.pic === t, run: () => act(d.key, 'pic', t).then(() => openWallet(id)) }))]); };
}

// Connect my protocol: Hyperliquid read-only lookup, or an event file. Preview first, then import.
$('#connect').onclick = async () => {
  const cons = await api('/api/connectors');
  const last = c => c.run ? `last run ${new Date(c.run.last_success || c.run.last_error).toLocaleString()}${c.run.error ? ' · ' + c.run.error : ''}` : 'never run';
  panel(`<h3>Connect my protocol</h3><p class="muted">Data goes into the <b>${esc($('#ws').selectedOptions[0].text)}</b> workspace. Preview first; nothing is written until you import. Ask your agent to do this for you: “connect my protocol”.</p>
    ${cons.map(c => `<div class="stand"><b>${esc(c.name)}</b> <span class="muted">· access: ${esc(c.access)} · cost: ${esc(c.cost)} · ${last(c)}</span><div class="muted" style="font-size:12px">${esc(c.coverage)}</div></div>`).join('')}
    <h4>Hyperliquid fills (read-only, public API)</h4>
    <textarea id="hl-in" class="code" placeholder="0x addresses, one per line"></textarea>
    <p><button class="btn" id="hl-prev">Preview</button> <button class="btn primary" id="hl-imp" disabled>Import</button></p><div id="hl-out"></div>
    <h4>Import events (CSV)</h4>
    <textarea id="ev-in" class="code" placeholder="wallet,venue,kind,asset,usd,at&#10;0xabc…,hyperliquid,fill,HYPE,25000,2026-12-14"></textarea>
    <p><button class="btn" id="ev-prev">Preview</button> <button class="btn primary" id="ev-imp" disabled>Import</button></p><div id="ev-out"></div>`);
  const before = async () => new Map((await api(`/api/rank?goal=${G.goal || (G.goals[0] || {}).id}&limit=200&all=1`)).rows.map(x => [x.wallet, x.status]));
  const changed = async (b) => { const a = await before(); const n = [...a].filter(([k, v]) => b.get(k) && b.get(k) !== v).length; return n ? ` ${n} wallet${n > 1 ? 's' : ''} changed status for “${G.goals.find(g => g.id === G.goal)?.name}”.` : ''; };
  $('#hl-prev').onclick = async () => {
    $('#hl-out').innerHTML = '<p class="muted">Asking Hyperliquid…</p>';
    const r = await api('/api/connect/hyperliquid', { action: 'preview', addresses: $('#hl-in').value }).catch(e => [{ error: e.message }]);
    $('#hl-out').innerHTML = r.map(x => x.error ? `<p class="bad">${esc(x.address || '')} ${esc(x.error)}</p>` : `<div class="stand"><b style="word-break:break-all">${esc(x.address)}</b><div class="muted" style="font-size:12px">${x.fills} fills ${new Date(x.window.from).toLocaleDateString()} → ${new Date(x.window.to).toLocaleDateString()}${x.complete ? '' : ' · more than 2,000: only the most recent shown'} · last ${x.last ? new Date(x.last).toLocaleDateString() : '–'} · 30-day volume ${money(x.volume30)}</div>${x.sample.map(e => `<div class="ev"><span>${esc(e.detail)}</span><span class="muted">${new Date(e.at).toLocaleString()}</span></div>`).join('')}</div>`).join('');
    $('#hl-imp').disabled = !r.some(x => !x.error);
  };
  $('#hl-imp').onclick = async () => { const b = await before(); const r = await api('/api/connect/hyperliquid', { action: 'import', addresses: $('#hl-in').value }).catch(e => ({ error: e.message }));
    if (r.error) return toast(r.error); toast(`${r.written} fills imported${r.failed ? `, ${r.failed} failed` : ''}.${await changed(b)}`); renderGrowth(); render(); start(); };
  $('#ev-prev').onclick = async () => { const r = await api('/api/events', { action: 'preview', csv: $('#ev-in').value });
    $('#ev-out').innerHTML = `<p class="muted">${r.count} events read.</p>${r.sample.map(e => `<div class="ev"><span style="word-break:break-all">${esc(e.kind)} on ${esc(e.venue)} · ${esc(e.wallet_id)}</span><span class="muted">${new Date(e.at).toLocaleDateString()} · ${money(e.usd)}</span></div>`).join('')}${r.problems.map(p => `<p class="bad">${esc(p)}</p>`).join('')}`;
    $('#ev-imp').disabled = !r.count; };
  $('#ev-imp').onclick = async () => { const b = await before(); const r = await api('/api/events', { action: 'import', csv: $('#ev-in').value });
    toast(`${r.written} events imported${r.skipped ? `, ${r.skipped} already there` : ''}.${await changed(b)}`); closePanel(); start(); };
};
