// Oslo home screen. Widgets you can add, remove, resize and reorder; one contact row everywhere.
const $ = s => document.querySelector(s);
const api = (path, body) => fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {})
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
    await render();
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
[CFG, CAT, LAYOUT] = await Promise.all([api('/api/config'), api('/api/catalogue'), api('/api/layout')]);
$('#product').textContent = '· ' + (CFG.product?.name || '');
document.title = `Oslo · ${CFG.product?.name || ''}`;
render();
