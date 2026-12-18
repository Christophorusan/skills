// Data is plain text. Slots named *Html accept trusted output from other components.
export function text(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

export const defaultStages = ['prospect', 'contacted', 'replied', 'in_talks', 'converted'];
const colors = ['#a99eea', '#ffd23f', '#7fb0ff', '#ff7344', '#2ec28b', '#fddde0', '#fffbc4'];

export function stageColor(stage, order = defaultStages) {
  const id = String(stage ?? '');
  const index = order.indexOf(id);
  if (index >= 0 && /^[a-z][a-z_0-9]*$/.test(id)) {
    return `var(--s-${id}, ${colors[index % colors.length]})`;
  }
  let hash = 0;
  for (const character of id) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return colors[hash % colors.length];
}

export function stagePill(stage, order) {
  return `<span class="pill" style="background:${stageColor(stage, order)}">${text(stage).replaceAll('_', ' ')}</span>`;
}

export function avatar(person) {
  const initials = String(person.name || '?').replace(/^Sample /, '').trim()
    .split(/\s+/).map(word => word[0]).join('').slice(0, 2).toUpperCase();
  return `<span class="os-face" style="background:${stageColor(person.key, [])}" title="${text(person.name)}">${text(initials)}</span>`;
}

export function workspaceFrame(name) {
  return `<div class="os-frame">
    <div class="os-mobile"><button type="button" data-os="toggle" class="os-link" aria-expanded="false">☰ &nbsp; Channels</button><b>${text(name)}</b></div>
    <nav class="os-rail" aria-label="Channels"></nav>
    <div class="os-main" tabindex="-1"></div>
  </div>`;
}

export function navigationItem(id, title, count, current, channel = false) {
  const badge = count == null ? '' : `<small>${text(count)}</small>`;
  return `<button type="button" data-os="${text(id)}" class="os-navitem" ${current === id ? 'aria-current="page"' : ''}>
    <span>${channel ? '<i>#</i> ' : ''}${text(title)}</span>${badge}</button>`;
}

export function workspaceBrand(name, description, switchable = false) {
  const heading = `<span><strong>${text(name)}</strong><small>${text(description)}</small></span>`;
  return switchable
    ? `<button type="button" class="os-brand" data-os="switch" aria-label="Switch workspace">${heading}<span>⌄</span></button>`
    : `<div class="os-brand">${heading}</div>`;
}

export function pageHeader(title, controlsHtml = '') {
  return `<div class="os-head"><h2>${text(title)}</h2><div>${controlsHtml}</div></div>`;
}

export function metrics(items) {
  return `<div class="os-metrics">${items.map(([name, value]) =>
    `<div class="os-stat"><span>${text(name)}</span><strong>${text(value ?? '—')}</strong></div>`
  ).join('')}</div>`;
}

export function stageFilters(order, counts, selected) {
  const buttons = order.map(stage => `<button type="button" class="pill ${selected === stage ? 'on' : ''}"
    style="--stage:${stageColor(stage, order)}" aria-pressed="${selected === stage}" data-stage="${text(stage)}">
    ${text(stage).replaceAll('_', ' ')} <b>${text(counts[stage] ?? 0)}</b></button>`);
  if (selected) buttons.push('<button type="button" class="os-link" data-stage="">All stages</button>');
  return `<div class="os-stagestrip">${buttons.join('')}</div>`;
}

export function contactTable(rows, {order, selectable = false} = {}) {
  const controls = selectable ? `<div class="os-cbar" hidden><span data-n></span>
    <button class="btn" data-del>Delete</button><button class="os-link" data-clear>Clear</button></div>` : '';
  const all = selectable ? '<th class="os-cb"><input type="checkbox" data-all aria-label="Select all"></th>' : '';
  return `<div class="os-tile os-ctable">${controls}
    <table class="os-table"><thead><tr>${all}<th>Name</th><th>Details</th><th>Stage</th><th>Owner</th></tr></thead><tbody>
    ${rows.map(person => `<tr>
      ${selectable ? `<td class="os-cb"><input type="checkbox" data-pick="${text(person.key)}" aria-label="Select ${text(person.name)}"></td>` : ''}
      <td><button type="button" class="os-cname" data-open="${text(person.key)}" data-wallet="${text(person.wallet)}">${avatar(person)}<b>${text(person.name)}</b></button></td>
      <td class="muted">${text(person.detail)}</td><td>${stagePill(person.stage, order)}</td>
      <td>${person.owner ? text(person.owner) : '<span class="muted">–</span>'}</td></tr>`).join('')}
    </tbody></table></div>`;
}

export function signalFeed(posts, order) {
  return `<div class="os-feed">${posts.map(post => `<article class="os-post" data-open="${text(post.key)}" data-wallet="${text(post.wallet)}" role="button" tabindex="0">
      ${avatar(post)}<div><div class="os-post-head"><b>${text(post.name)}</b>
      ${post.handle && post.name !== '@' + post.handle ? `<span class="muted">@${text(post.handle)}</span>` : ''}
      <span class="muted">· ${text(post.time)}</span>
      <span class="os-post-tag ${post.group === 'alerts' ? 'alert' : ''}">${text(post.tag)}</span></div>
      <p>${text(post.message)}${post.source && post.group !== 'alerts' ? ` <span class="muted">on ${text(post.source).replaceAll('_',' ')}</span>` : ''}</p></div>
      ${stagePill(post.stage, order)}</article>`).join('')}</div>`;
}

export function setupSteps(chapters, current, bodyHtml = '') {
  const done = chapters.filter(item => item.done).length;
  const percent = chapters.length ? Math.round(100 * done / chapters.length) : 0;
  return `<p class="os-hint">${done} of ${chapters.length} steps complete. Pick up where you left off.</p>
    <div class="os-guidebar"><span style="width:${percent}%"></span></div>
    <ol class="os-guide">${chapters.map((step, index) => `<li class="os-tile ${step.done ? 'done' : ''} ${step.id === current ? 'open' : ''}">
      <button type="button" class="os-ghead" aria-expanded="${step.id === current}" data-ch="${text(step.id)}">
      <i aria-hidden="true">${step.done ? '✓' : index + 1}</i><span><b>${text(step.title)}</b><small>${text(step.about)}</small></span>
      <small class="muted">${text(step.detail)}</small></button>
      ${step.id === current ? `<div class="os-gbody">${bodyHtml}</div>` : ''}</li>`).join('')}</ol>`;
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

// Incoming values include user-defined event types and venues. Render as plain text.
export function renderActivity(container, events) {
  const list = element('ol', '', 'oslo-activity');
  for (const e of events) {
    const item = element('li', '');
    const kind = e.kind.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());
    const value = e.usd == null || e.kind === 'wallet_connected' ? '' :
      Number(e.usd).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2, minimumFractionDigits: 0 });
    const date = e.relativeTime || new Date(e.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
    item.append(element('b', [kind, e.asset, value].filter(Boolean).join(' · ')),
      element('span', [e.venue, date, e.source].filter(Boolean).join(' · ')));
    list.append(item);
  }
  container.replaceChildren(list);
}

