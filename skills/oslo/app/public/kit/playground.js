import { avatar, contactTable, defaultStages, metrics, navigationItem, pageHeader, renderActivity, setupSteps, signalFeed, stageFilters, stagePill, text, workspaceBrand, workspaceFrame } from './index.js';
import { examples, peopleFor, sampleEvents } from './examples.js';

const root = document.querySelector('#example');
const profile = document.querySelector('#profile');
const picker = document.querySelector('#product');
const hero = window.name === 'oslo-hero';
const guide = window.name === 'oslo-guide';
const embedded = window.self !== window.top;
document.body.classList.toggle('embedded', embedded);
document.body.classList.toggle('hero', hero);
document.body.classList.toggle('guide', guide);
document.querySelector('#tools').hidden = hero || guide;
for (const [key, item] of Object.entries(examples)) {
  picker.add(new Option(item.name + ' · ' + item.product, key));
}

let product = examples.hyperliquid;
let roster = peopleFor(product);
let events = sampleEvents(product);
let mode = 'workspace';
let view = hero ? 'feed' : guide ? 'setup' : 'analytics';
let period = 7;
let stage = null;
let chapter = product.setupDone === 4 ? 'alerts' : 'source';
const dollars = value => value.toLocaleString('en-US', {style:'currency', currency:'USD', maximumFractionDigits:0});
const actionName = () => product.action.replace(/^./, letter => letter.toUpperCase());

function feed(count) {
  // The hero leads with the first-trade alert; elsewhere the feed is newest first.
  const first = events.find(event => event.first);
  const list = hero && first ? [first, ...events.filter(event => event !== first)] : events;
  const posts = list.slice(0, count).map(event => ({
    ...event.person, group: event.first ? 'alerts' : 'activity',
    tag: event.first ? 'First ' + product.action : actionName(),
    message: dollars(event.usd) + ' · ' + event.asset, time: event.relativeTime
  }));
  return signalFeed(posts);
}

function analytics() {
  const windowEvents = product.team ? events.filter(event => event.day < period) : events.slice(0, period);
  const total = windowEvents.reduce((sum, event) => sum + event.usd, 0);
  const unique = new Set(windowEvents.map(event => event.person.key));
  const max = Math.max(...windowEvents.map(event => event.usd));
  const bars = windowEvents.slice().reverse().map(event =>
    `<button class="bar" data-open="${event.person.key}" style="--height:${event.usd / max * 100}%"
      aria-label="${text(event.person.name)}, ${event.relativeTime}, ${dollars(event.usd)}"
      title="${text(event.person.name)} · ${event.relativeTime} · ${dollars(event.usd)}"></button>`
  ).join('');
  if (product.snapshot) return metrics(product.snapshot.metrics) +
    `<p class="os-empty">Market numbers: Hyperliquid public snapshot, ${text(product.snapshot.at)}. Audience totals and the team shortlist are simulated.</p>
    <section class="chart"><strong>Team shortlist trades · ${dollars(total)}</strong>
      <div class="bars">${bars}</div><div class="axis"><span>${period} days ago</span><span>Now</span></div></section>
    <h3>Latest activity</h3>${feed(2)}`;
  return metrics([[product.metric, dollars(total)], ['Active accounts', unique.size], [product.channel, windowEvents.length]]) +
    `<section class="chart"><strong>${text(product.metric)} by day</strong>
      <div class="bars">${bars}</div><div class="axis"><span>${period - 1} days ago</span><span>Today</span></div></section>
    <h3>Latest activity</h3>${feed(2)}`;
}

function contacts(filterable) {
  const counts = Object.fromEntries(defaultStages.map(id => [id, roster.filter(person => person.stage === id).length]));
  const rows = roster.filter(person => !filterable || !stage || person.stage === stage).map(person => {
    const latest = events.find(event => event.person === person);
    return {...person, detail: latest ? latest.asset + ' · ' + dollars(latest.usd) : 'No trades yet'};
  });
  return (filterable ? stageFilters(defaultStages, counts, stage) : '') + contactTable(rows);
}

function setup() {
  const steps = [
    ['backend', 'Storage & AI agent', 'Local workspace', 'Verify the workspace name and storage location with your agent.'],
    ['contacts', 'Bring in contacts', (product.badges?.contacts ?? roster.length) + ' contacts', 'Preview the ' + roster.length + ' contacts on the team shortlist, then check duplicates and opt-outs.'],
    ['audience', 'Audiences & stages', product.group, product.goal],
    ['source', 'Connect your product', product.channel, 'For ' + product.name + ', count the first ' + product.action + ' as activation. Check the original event time and replay its ID to test deduplication.'],
    ['alerts', 'Triggers & signals', 'Choose a rule', 'Choose who reviews a first ' + product.action + ' and which channel receives the alert.'],
    ['layout', 'Make it yours', 'Review layout', 'Decide which channels and metrics your team needs each morning.']
  ];
  const chapters = steps.map(([id, title, detail], index) => ({id, title, detail, done:index < (product.setupDone ?? 3)}));
  return setupSteps(chapters, chapter, text(steps.find(step => step[0] === chapter)?.[3]));
}

function components() {
  const block = (name, content) => `<section class="specimen"><code>${name}</code>${content}</section>`;
  return block('stagePill', `<div class="samples">${defaultStages.map(id => stagePill(id)).join('')}</div>`) +
    block('avatar', `<div class="samples">${roster.map(avatar).join('')}</div>`) +
    block('metrics', metrics([[product.metric, dollars(events[0].usd)], ['Active accounts', 1]])) +
    block('signalFeed', feed(1)) + block('contactTable', contacts(false)) +
    block('setupSteps', setup());
}

function rules() {
  return `<section class="principles">
    <h2>Build a workspace for ${text(product.name)}</h2>
    <p>${text(product.goal)}</p>
    <h3>Example request</h3><blockquote>${text(product.prompt)}</blockquote>
    <h3>Define the event</h3><p>Start with the first ${text(product.action)}. Verify the venue, unit and reporting window with your team.</p>
    <h3>Reuse the closest example</h3><p>Open <code>examples.js</code> in the kit. Use <code>signalFeed</code> for individual events and <code>metrics</code> for totals. Keep relationship stage and product activity independent.</p>
    <h3>Check the result</h3><p>Open an account from its chart bar. Compare amounts with its activity. Test empty data, repeat events, both themes and a phone viewport.</p>
    <p class="muted">${product.snapshot ? 'Market numbers are Hyperliquid’s public snapshot from ' + text(product.snapshot.at) + '. The audience and team shortlist are simulated.' : 'Every record in this example is fictional.'}</p>
  </section>`;
}

function workspace() {
  const titles = {analytics:'# Analytics', feed:'# ' + product.channel, contacts:'Contacts', outreach:'Outreach', setup:'Setup guide'};
  root.innerHTML = workspaceFrame(product.name);
  const nav = (id, title, count, channel) => navigationItem(id, title, count, view, channel);
  root.style.setProperty('--os-label', JSON.stringify(product.label || 'Fictional data'));
  root.querySelector('.os-rail').innerHTML = workspaceBrand(product.name, product.label || 'Fictional data') +
    nav('setup','Set up Oslo',(product.setupDone ?? 3) + '/6') +
    `<div class="os-section">Channels</div><div class="os-channels">
    ${nav('feed',product.channel,product.badges?.feed ?? events.length,true)}${nav('analytics','Analytics',null,true)}</div>
    <div class="os-section">Audiences</div>${nav('contacts','Contacts',product.badges?.contacts ?? roster.length)}${nav('outreach','Outreach')}`;
  const controls = view === 'analytics' ? [7,30].map(days =>
    `<button class="${period === days ? 'os-primary' : 'os-secondary'}" data-period="${days}" aria-pressed="${period === days}">${days} days</button>`
  ).join('') : '';
  const render = {analytics, feed:()=>feed(hero ? 2 : events.length), contacts:()=>contacts(false), outreach:()=>contacts(true), setup};
  const main = root.querySelector('.os-main');
  main.innerHTML = pageHeader(titles[view], controls) +
    `<div class="os-content">${hero ? '<p class="status">✓ First trade rule saved</p>' : ''}${render[view]()}</div>`;
  if (hero) {
    root.inert = true;
    root.querySelector('.os-rail').querySelector('[data-os=setup]').remove();
  }
}

function paint() {
  if (mode === 'workspace') workspace();
  else root.innerHTML = mode === 'components' ? components() : rules();
}

function openProfile(key) {
  const person = roster.find(item => item.key === key);
  if (!person) return;
  profile.innerHTML = `<form method="dialog"><button class="os-secondary">Close</button></form>
    ${avatar(person)}<h2 id="profileName">${text(person.name)}</h2>
    <p>${text(person.wallet)} · ${text(person.owner || 'Unassigned')}</p>
    ${stagePill(person.stage)}<h3>${text(product.product)} activity · 30 days</h3>
    <div class="timeline"></div>`;
  renderActivity(profile.querySelector('.timeline'), events.filter(event => event.person === person));
  profile.showModal();
  profile.scrollTop = 0;
}

document.querySelector('#theme').onclick = event => {
  const dark = document.documentElement.dataset.theme === 'pop';
  document.documentElement.dataset.theme = dark ? 'light' : 'pop';
  event.target.textContent = dark ? 'Dark theme' : 'Light theme';
};
picker.onchange = () => {
  product = examples[picker.value];
  roster = peopleFor(product);
  events = sampleEvents(product);
  stage = null;
  paint();
};
const modes = document.querySelectorAll('[data-mode]');
for (const button of modes) button.onclick = () => {
  mode = button.dataset.mode;
  for (const item of modes) item.setAttribute('aria-pressed', item === button);
  paint();
};
root.onkeydown = event => {
  if (event.target.matches('article[data-open]') && ['Enter',' '].includes(event.key)) {
    event.preventDefault();
    event.target.click();
  }
};
root.onclick = event => {
  const control = event.target.closest('button, [data-open]');
  if (!control) return;
  const data = control.dataset;
  if (data.open) return openProfile(data.open);
  if (data.os === 'toggle') {
    const expanded = root.querySelector('.os-rail').classList.toggle('os-expanded');
    control.setAttribute('aria-expanded', expanded);
    return;
  }
  if (data.os) view = data.os;
  else if (data.period) period = Number(data.period);
  else if (data.stage !== undefined) stage = stage === data.stage ? null : data.stage || null;
  else if (data.ch) chapter = chapter === data.ch ? null : data.ch;
  else return;
  paint();
  const attr = ['period','stage','ch'].find(key => key in data);
  const focus = attr ? root.querySelector(`[data-${attr}="${data[attr]}"]`) : root.querySelector('.os-main');
  focus?.focus({preventScroll:true});
};
paint();

// In the guide, shrink the full example a little and tell the page its height,
// so it shows without an inner scrollbar.
if (window.parent !== window) {
  if (window.name === 'oslo-playground') document.documentElement.style.zoom = '0.8';
  const fit = document.createElement('style');
  fit.textContent = '.os-measure #example,.os-measure #example *{min-height:0!important}';
  document.head.append(fit);
  let last = 0;
  const report = () => {
    document.documentElement.classList.add('os-measure');
    const height = Math.ceil(root.getBoundingClientRect().bottom + scrollY) + 14;
    document.documentElement.classList.remove('os-measure');
    if (Math.abs(height - last) < 2) return;
    last = height;
    parent.postMessage({oslo: 'height', name: window.name, height}, '*');
  };
  new MutationObserver(() => setTimeout(report)).observe(root, {childList: true, subtree: true});
  addEventListener('resize', report);
  report();
}
