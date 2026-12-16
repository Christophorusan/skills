// "Connect a tool": what's actually connected, what works today (events API, CSV) and what still needs building.
// Labels are honest: a tool without a built integration says so and offers the agent route instead.
// Tools people ask about. None has a built-in integration: the agent builds one from the tool template.
const groups = [
  ['Payments and orders', [
    ['square', 'Square', 'Orders and customers from your point of sale', 'orders and the customer on each one'],
    ['stripe', 'Stripe', 'Payments, subscriptions and customer emails', 'successful payments and customer emails, with a restricted read-only key'],
    ['shopify', 'Shopify', 'Online orders and customers', 'orders and customer emails']]],
  ['Bookings, signups and email', [
    ['calendly', 'Calendly', 'New bookings and who booked', 'new bookings and the invitee email'],
    ['forms', 'Signup forms', 'Typeform, Tally or your own app', 'new submissions with an email'],
    ['gmail', 'Gmail', 'Inquiries sent to your business address', 'messages under one label I choose, read-only, sender and date only']]],
  ['Ads and social', [
    ['meta-ads', 'Meta Ads', 'Campaign leads from Facebook and Instagram', 'lead form submissions and the campaign they came from'],
    ['mailchimp', 'Mailchimp', 'Subscribers and campaign clicks', 'new subscribers and which signup form'],
    ['instagram', 'Instagram', 'New followers and messages', 'new messages to a business account (the API only allows business accounts)']]]
];
const allTools = groups.flatMap(([, list]) => list);
const when = d => d ? new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';

export async function showTools(ctx) {
  const { panel, api, esc, mark, showSources, showAgent, importContacts, crypto } = ctx;
  const [sources, info] = await Promise.all([api('/api/connectors'), api('/api/agent').catch(() => null)]);
  const first = info?.firstEvent, latest = info?.recentEvents?.[0];
  const built = sources.filter(c => c.custom);
  const imported = sources.filter(c => c.id !== 'example-lend' && !c.custom && c.run?.last_success);
  const status = c => c.broken ? ['Needs a fix', 'todo'] : c.off ? ['Disconnected', ''] : c.verified ? ['Connected', 'ok'] : ['Not verified yet', 'todo'];
  const builtRow = c => { const [label, cls] = status(c); return `<button class="os-tool" data-built="${esc(c.id)}"><span class="os-mono" aria-hidden="true">${esc((c.name || c.id).slice(0, 2))}</span>
    <span><b>${esc(c.name || c.id)}</b><small>${esc(c.broken ? c.broken : c.verified ? `${c.events} ${c.events === 1 ? 'event' : 'events'} · latest ${when(c.latest)}` : c.about || c.coverage || '')}</small></span>
    <span class="os-tag ${cls}">${label}</span></button>`; };
  const tool = ([id, name, about]) => { const done = built.find(c => c.id === id);
    return done ? '' : `<button class="os-tool" data-tool="${esc(id)}"><span class="os-mono" aria-hidden="true">${esc(name.slice(0, 2))}</span>
    <span><b>${esc(name)}</b><small>${esc(about)}</small></span><span class="os-tag todo">Set up with your agent</span></button>`; };
  const cryptoList = sources.filter(c => !['events-csv', 'example-lend'].includes(c.id) && !c.custom).map(c => `<button class="os-tool" data-source="${esc(c.id)}">${mark(c.id, 30)}
    <span><b>${esc(c.name)}</b><small>${esc(c.coverage || c.kind || '')}</small></span>
    <span class="os-tag ${c.run?.last_success ? 'ok' : ''}">${!c.available ? 'Key needed' : c.run?.last_success ? 'Imported' : 'Preview'}</span></button>`).join('');
  panel(`<h3>Where's your data?</h3>
    <p class="muted">Pick where your customers and activity live. Your agent sets up the connection with you: it asks what to bring in, builds it, and tests it with one real record before it counts as connected.</p>
    ${built.length ? `<div class="os-tools-group">Built by your agent</div>${built.map(builtRow).join('')}` : ''}
    ${groups.map(([title, list]) => { const rows = list.map(tool).join(''); return rows ? `<div class="os-tools-group">${esc(title)}</div>${rows}` : ''; }).join('')}
    <button class="os-tool" data-tool="other"><span class="os-mono" aria-hidden="true">+</span>
      <span><b>Somewhere else</b><small>Describe the tool or file and your agent works out how to connect it</small></span><span class="os-tag">Describe</span></button>
    <div class="os-tools-group">Works now, no agent needed</div>
    <button class="os-tool" data-go="contacts"><span class="os-mono" aria-hidden="true">CSV</span>
      <span><b>Spreadsheet of contacts</b><small>Names, emails, phones, handles or wallets · preview before saving</small></span><span class="os-tag">Import</span></button>
    <button class="os-tool" data-go="events-csv"><span class="os-mono" aria-hidden="true">CSV</span>
      <span><b>Past activity file</b><small>Earlier orders, signups or trades, so returning people aren't counted as new</small></span><span class="os-tag">Import</span></button>
    <button class="os-tool" data-go="events"><span class="os-mono" aria-hidden="true">API</span>
      <span><b>Send events</b><small>${first ? `Your app or a webhook posts ${esc(first.event.replaceAll('_', ' '))} events here` : 'Finish setup to choose what counts as a first event'}</small></span>
      <span class="os-tag ${latest ? 'ok' : ''}">${latest ? 'Receiving' : info?.send?.ready ? 'Ready' : 'Key needed'}</span></button>
    ${crypto ? `<div class="os-tools-group">Crypto and wallets</div>${cryptoList}` : `<details><summary class="muted">Crypto and wallets</summary>${cryptoList}</details>`}
    ${imported.length ? `<p class="muted">Imported: ${imported.map(c => esc(c.name)).join(', ')}.</p>` : ''}`);
  const root = document.querySelector('#panel');
  root.querySelector('[data-go=events]').onclick = () => showEvents({ panel, esc, info, showAgent });
  root.querySelector('[data-go=contacts]').onclick = () => importContacts();
  root.querySelector('[data-go=events-csv]').onclick = () => showSources('events-csv');
  root.querySelectorAll('[data-source]').forEach(b => b.onclick = () => showSources(b.dataset.source));
  root.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => showAgentTask({ ...ctx, info }, b.dataset.tool));
  root.querySelectorAll('[data-built]').forEach(b => b.onclick = () => showBuilt({ ...ctx, info }, built.find(c => c.id === b.dataset.built)));
}

// The task for a coding agent on this computer: build the connection from the template, with the user, and prove it.
export function agentTask(info, id, described = '') {
  const t = allTools.find(x => x[0] === id) || [id === 'other' ? 'my-tool' : id, described || 'my tool', '', 'the records that matter for my customers'];
  const [tid, name, , what] = t;
  const origin = location.origin;
  const dir = info?.workspace?.storage?.dir ? info.workspace.storage.dir.replace(/\/app\/\.oslo-data$/, '') : '<the Oslo folder>';
  const first = info?.firstEvent ? info.firstEvent.event.replaceAll('_', ' ') : 'first event';
  return `Help me connect ${name} to my Oslo workspace "${info?.workspace?.name || 'Oslo'}", running on this computer at ${origin}.
Goal: each ${first} (and other activity) from ${name} lands on the right customer in Oslo.
1. Check Oslo: curl -s ${origin}/api/agent -H "x-oslo-workspace: team" -H "x-oslo-agent: <your name>". Read the workspace name back to me.
2. Ask me how I use ${name}${id === 'other' ? ' (what it is, and whether it has an API, webhooks or an export)' : ''} and what to bring in. Suggested: ${what}. Tell me exactly what you will read and wait for my OK.
3. Copy ${dir}/app/lib/connectors/_tool-template to ${dir}/app/lib/connectors/custom/${id === 'other' ? '<tool-id>' : tid}/ and follow its README: manifest, a sample.json from one real record with personal details replaced, fetchRaw and mapEvent. Identify people by email, phone or "<tool-id>:<their id>".
4. Tell me the exact key name and where to create it in ${name} (read-only or restricted if possible). I'll add it to ${dir}/app/.env myself. Never ask me to paste a key in chat, and never print it.
5. Restart with: node scripts/launch.mjs --restart (from ${dir}). In Oslo, Connect a tool shows it under "Built by your agent". Preview first, then import only with my OK.
6. Only call it connected when GET ${origin}/api/connectors (header x-oslo-workspace: team) shows "verified": true for it and you can name one real customer it landed on. Importing again must add 0 events.
Don't use paid APIs, read a mailbox beyond what I agreed to, or contact anyone. ${origin} only works on this computer: if you can't run commands here, tell me to open Claude Code or Codex on this computer.`;
}

function showAgentTask(ctx, id) {
  const { panel, esc, info, toast } = ctx;
  const t = allTools.find(x => x[0] === id);
  const name = t ? t[1] : 'another tool';
  panel(`<h3>Connect ${esc(name)} with your agent</h3>
    <p class="muted">Oslo has no ready-made ${esc(name)} integration. Your coding agent builds one for this workspace, with you, from Oslo's tool template. Nothing is read until you say so.</p>
    ${id === 'other' ? `<label class="os-field">What is it?<input data-desc placeholder="e.g. Toast POS, a Google Sheet of bookings, Eventbrite"></label>` : ''}
    <ol class="os-steps muted"><li>Copy this task into Claude Code or Codex on this computer.</li><li>Answer its questions and add the key to <code>app/.env</code> yourself.</li><li>It shows up here as <b>Built by your agent</b>, and counts as connected after one real event lands on a customer.</li></ol>
    <textarea class="os-prompt" readonly aria-label="Task for your agent">${esc(agentTask(info, id))}</textarea>
    <p><button class="btn primary" data-copy>Copy task for my agent</button></p>`);
  const root = document.querySelector('#panel'), box = root.querySelector('.os-prompt');
  root.querySelector('[data-desc]')?.addEventListener('input', e => { box.value = agentTask(info, id, e.target.value.trim()); });
  root.querySelector('[data-copy]').onclick = async e => {
    try { await navigator.clipboard.writeText(box.value); e.target.textContent = 'Copied'; }
    catch { box.focus(); box.select(); toast('Selected. Press Cmd+C to copy.'); }
  };
}

// One connector the agent built: what it reads, whether it's proven, and the controls.
function showBuilt(ctx, c) {
  const { panel, api, esc, toast, onChange } = ctx;
  const run = c.run || {};
  panel(`<h3>${esc(c.name || c.id)}</h3>
    <p class="muted">${esc(c.about || c.coverage || '')}</p>
    <div class="os-check ${c.verified ? 'ok' : ''}">${c.broken ? `<b>Couldn't load.</b> ${esc(c.broken)} Ask your agent to fix lib/connectors/custom/${esc(c.name)}/.`
      : c.verified ? `<b>Connected.</b> ${c.events} ${c.events === 1 ? 'event' : 'events'} saved on customers · latest ${esc(when(c.latest))}`
      : '<b>Not verified yet.</b> It counts as connected once one real event from it lands on a customer.'}</div>
    ${c.broken ? '' : `<div class="os-kv"><span>Built by</span><span>Your agent · lib/connectors/custom/${esc(c.id)}</span>
      <span>Reads</span><span>${esc(c.coverage || '')}</span>
      <span>Access</span><span>${esc(c.access || (c.needs?.length ? c.needs.join(', ') : 'None'))}${c.missing?.length ? ` · missing ${esc(c.missing.join(', '))}` : ''}</span>
      <span>Last sync</span><span>${run.last_success ? esc(when(run.last_success)) + ` · ${run.rows ?? 0} new` : 'Never'}</span>
      ${run.error ? `<span>Last error</span><span>${esc(run.error)} · ${esc(when(run.last_error))}</span>` : ''}
      <span>Status</span><span>${c.off ? 'Disconnected: nothing syncs. Saved events stay.' : c.refresh?.minutes ? `Syncs every ${c.refresh.minutes} min` : 'Manual'}</span></div>
    <div class="os-preview"></div>
    <p>${c.off ? '<button class="btn primary" data-act="reconnect">Reconnect</button>'
      : `<button class="btn" data-act="preview">Preview</button> <button class="btn primary" data-act="import">Import now</button> <button class="btn" data-act="disconnect">Disconnect</button>`}</p>`}`);
  const root = document.querySelector('#panel');
  root.querySelectorAll('[data-act]').forEach(b => b.onclick = async () => {
    const action = b.dataset.act; b.disabled = true;
    try {
      const r = await api('/api/connector', { id: c.id, action });
      if (action === 'preview') {
        root.querySelector('.os-preview').innerHTML = `<p class="muted">${esc(r.scope || '')}</p>${(r.items || []).map(i => `<div class="os-tool"><span><b>${esc(i.title)}</b><small>${esc((i.lines || []).join(' · '))}</small></span></div>`).join('')}${(r.warnings || []).map(w => `<p class="muted">${esc(w)}</p>`).join('')}`;
        b.disabled = false; return;
      }
      if (action === 'import') toast(`${r.written} new ${r.written === 1 ? 'event' : 'events'}${r.matched ? ` · ${r.matched} new ${r.matched === 1 ? 'customer' : 'customers'}` : ''}`);
      const fresh = (await api('/api/connectors')).find(x => x.id === c.id);
      showBuilt(ctx, fresh || c); onChange?.();
    } catch (e) { toast(e.message); b.disabled = false; }
  });
}

function showEvents({ panel, esc, info, showAgent }) {
  const first = info?.firstEvent;
  const sample = info?.send?.example ? JSON.stringify(info.send.example, null, 2) : '';
  panel(`<h3>Send events</h3>
    <p class="muted">Any tool that can call a webhook, or a small script your agent writes, can add activity here.</p>
    <div class="os-kv"><span>Address</span><span><code>${esc(info?.send?.endpoint || '')}</code></span>
      <span>Key</span><span>${info?.send?.ready ? '<code>OSLO_PROTOCOL_EVENTS_KEY</code> in app/.env' : 'Restart Oslo with the launcher to create one'}</span>
      <span>Watching for</span><span>${first ? esc(first.event.replaceAll('_', ' ')) : 'Nothing yet'}</span>
      <span>Who</span><span><code>email</code>, <code>phone</code>, <code>customer</code> (tool:id) or <code>wallet</code></span></div>
    ${sample ? `<h4>Example</h4><textarea class="os-prompt" readonly style="min-height:150px">${esc(sample)}</textarea>` : ''}
    <p class="muted">Each event needs a stable <code>id</code>. Sending the same id again adds nothing, so retries are safe. This address only works on this computer. To receive events from the internet, host Oslo or relay them through a worker. Never put the key in a web page.</p>
    <p><button class="btn primary" data-agent>Have my agent connect a tool →</button></p>`);
  document.querySelector('#panel [data-agent]').onclick = showAgent;
}
