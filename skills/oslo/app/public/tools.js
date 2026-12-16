// "Connect a tool": what's actually connected, what works today (events API, CSV) and what still needs building.
// Labels are honest: a tool without a built integration says so and offers the agent route instead.
const groups = [
  ['Payments and orders', [
    ['square', 'Square', 'Orders and customers from your point of sale'],
    ['stripe', 'Stripe', 'Payments, subscriptions and customer emails'],
    ['shopify', 'Shopify', 'Online orders and customers']]],
  ['Bookings and signups', [
    ['calendly', 'Calendly', 'New bookings and who booked'],
    ['forms', 'Signup forms', 'Typeform, Tally or your own app']]],
  ['Ads, email and social', [
    ['meta-ads', 'Meta Ads', 'Campaign leads from Facebook and Instagram'],
    ['mailchimp', 'Mailchimp', 'Subscribers and campaign clicks'],
    ['instagram', 'Instagram', 'New followers and messages']]]
];

export async function showTools({ panel, api, esc, mark, showSources, showAgent, importContacts, crypto }) {
  const [sources, info] = await Promise.all([api('/api/connectors'), api('/api/agent').catch(() => null)]);
  const first = info?.firstEvent, latest = info?.recentEvents?.[0];
  const imported = sources.filter(c => c.id !== 'example-lend' && c.run?.last_success);
  const tool = (id, name, about) => `<div class="os-tool"><span class="os-mono" aria-hidden="true">${esc(name.slice(0, 2))}</span>
    <span><b>${esc(name)}</b><small>${esc(about)}</small></span><span class="os-tag todo">Not built yet</span></div>`;
  const cryptoList = sources.filter(c => !['events-csv', 'example-lend'].includes(c.id)).map(c => `<button class="os-tool" data-source="${esc(c.id)}">${mark(c.id, 30)}
    <span><b>${esc(c.name)}</b><small>${esc(c.coverage || c.kind || '')}</small></span>
    <span class="os-tag ${c.run?.last_success ? 'ok' : ''}">${!c.available ? 'Key needed' : c.run?.last_success ? 'Imported' : 'Preview'}</span></button>`).join('');
  panel(`<h3>Connect a tool</h3>
    <p class="muted">Bring activity from the tools you get paid, booked or found through. Each event is saved once, with the customer it belongs to.</p>
    <div class="os-tools-group">Works now</div>
    <button class="os-tool" data-go="events"><span class="os-mono" aria-hidden="true">API</span>
      <span><b>Send events</b><small>${first ? `Your app, a payment webhook or your agent posts ${esc(first.event.replaceAll('_', ' '))} events to this workspace` : 'Finish setup to choose what counts as a first event'}</small></span>
      <span class="os-tag ${latest ? 'ok' : ''}">${latest ? 'Receiving' : info?.send?.ready ? 'Ready' : 'Key needed'}</span></button>
    <button class="os-tool" data-go="contacts"><span class="os-mono" aria-hidden="true">CSV</span>
      <span><b>Spreadsheet of contacts</b><small>Names, emails, phones, handles or wallets · preview before saving</small></span><span class="os-tag">Import</span></button>
    <button class="os-tool" data-go="events-csv"><span class="os-mono" aria-hidden="true">CSV</span>
      <span><b>Past activity file</b><small>Earlier orders, signups or trades, so returning people aren't counted as new</small></span><span class="os-tag">Import</span></button>
    ${crypto ? `<div class="os-tools-group">Crypto and wallets</div>${cryptoList}` : ''}
    ${groups.map(([title, list]) => `<div class="os-tools-group">${esc(title)}</div>${list.map(t => tool(...t)).join('')}`).join('')}
    <p class="muted">Tools marked "Not built yet" have no live integration in Oslo. Your agent can build one: it reads the tool's API or webhooks with your approval and forwards each order or signup to <b>Send events</b>.</p>
    ${!crypto ? `<details><summary class="muted">Crypto and wallets</summary>${cryptoList}</details>` : ''}
    ${imported.length ? `<p class="muted">Imported: ${imported.map(c => esc(c.name)).join(', ')}.</p>` : ''}`);
  const root = document.querySelector('#panel');
  root.querySelector('[data-go=events]').onclick = () => showEvents({ panel, esc, info, showAgent });
  root.querySelector('[data-go=contacts]').onclick = () => importContacts();
  root.querySelector('[data-go=events-csv]').onclick = () => showSources('events-csv');
  root.querySelectorAll('[data-source]').forEach(b => b.onclick = () => showSources(b.dataset.source));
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
