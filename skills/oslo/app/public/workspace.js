import { metrics, navigationItem, pageHeader, workspaceBrand, workspaceFrame } from './kit/index.js';
import {discover} from './discover.js';
import { openSetup, starterWidgets, setupStrip, installPrompt, tracks, trackOf } from './setup.js?v=20261216s';
import { sectorOf } from './sectors.js?v=20261216s';
import { mountExample, profiles } from './profiles.js?v=profiles3';
import { mark } from './marks.js?v=20261216s';

const escape = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c]);
const zones = ['UTC', 'America/Los_Angeles', 'America/New_York', 'Europe/London', 'Europe/Paris', 'Asia/Dubai', 'Asia/Singapore', 'Asia/Tokyo'];
const city = z => z.split('/').at(-1).replaceAll('_',' ');
const sampleChannels = [
  ['active', 'Active traders'], ['exposure', 'HYPE exposure'], ['crossover', 'Solana research']
];
// Channel names follow the product: a wallet watches swaps and stakes, a lending market borrows.
const kindChannels = { wallet:[['trades','Swaps'],['stakes','Stakes']], lend:[['borrows','Borrows'],['deposits','Deposits']] };
const liveChannelsFor = kind => [['unassigned', 'Needs an owner'], ...(kindChannels[kind] || [['trades', 'Trades'], ['deposits', 'Deposits']])];
const widgetNames = { contacts:'Contacts', next:'Next steps', people:'Profiles', arrivals:'New users', clock:'World clock' };
const widgetHelp = { contacts:'See your imported contacts and their stage.', next:'Review one suggestion at a time.', people:'Open profiles and check their activity.', arrivals:'See wallets as they arrive.', clock:'Check local time for your team.' };
const choose = (value, title, current) => `<option value="${escape(value)}" ${value === current ? 'selected' : ''}>${escape(title)}</option>`;

// Only dashboard choices live in browser storage. Wallet activity and assignments
// always come from the active Oslo workspace, or the separate public example.
// Which Contacts tab is open survives a refresh of the workspace (after a delete, for example).
let contactsTab;
const sectionTab = {};
export function mountWorkspace(root, actions = {}) {
  const sample = !actions.live;
  contactsTab ??= actions.paper ? 'discover' : 'groups';
  const preview = !actions.id;
  const state = { sources:actions.sourcesList || [], contacts:actions.contacts || [], trigger:actions.trigger, agent:actions.agentCheck || null };
  const contactList = () => state.contacts.map(person=>({person}));
  // Words follow what the workspace keeps track of: customers and first orders for a coffee shop,
  // wallets and trades for a protocol. Crypto channels only appear for wallet activity.
  const track = sample ? 'wallets' : trackOf(actions.initialPrefs?.setup || (actions.initialPrefs ? null : {goal:'arrivals'}));
  const sector = sample ? null : sectorOf(actions.initialPrefs?.setup?.sector);
  const [, firstLabel, trackPeople] = tracks[track];
  const peopleLabel = sector ? (track === 'wallets' ? 'Recent wallets' : sector.people) : trackPeople;
  const person = sector ? sector.person : track === 'wallets' ? 'wallet' : 'customer';
  // Laid out like Oslo Mori: Explore up top, Audiences (Contacts, Outreach, Reports), and a Backend page for the
  // plumbing (what's working, data, agent, activity). Sections with tabs keep each page short.
  const SECTIONS = { outreach:[['outreachlist',actions.paper?'Team shortlist':'People'],['followups','Follow-ups'],['leads','Find new leads']], reports:[['week','This week']],
    backend:[['working',"What's working"],['data','Data & agent']], explore:[['signals','Feed']], guide:[['guide','Setup']] };
  const PAGES = Object.keys(SECTIONS);
  const sectionOf = id => PAGES.find(k => SECTIONS[k].some(([t]) => t === id));
  const guide = actions.guide, guiding = !!guide && guide.done < guide.total && !guide.chapters?.find(c=>c.id==='yours')?.done;
  const titles = {guide:'Setup guide',explore:'Explore',outreach:'Outreach',reports:'Reports',backend:'Backend'};
  const crypto = sample || track === 'wallets';
  if (!crypto && contactsTab==='discover') contactsTab='groups';
  const builtins = sample ? sampleChannels : crypto ? liveChannelsFor((sector?.kinds || []).find(([,t]) => t === actions.initialPrefs?.setup?.kind)?.[0]) : [['unassigned', 'Needs an owner']];
  const key = 'oslo.desk.v1.' + (actions.id || 'article');
  const defaults = { widgets:['next','people','arrivals'], channels:[], zone:'UTC' };
  let prefs;
  try { prefs = actions.initialPrefs || (sample && JSON.parse(localStorage.getItem(key))); } catch {}
  if (!Array.isArray(prefs?.channels) || !Array.isArray(prefs?.widgets)) prefs = { ...defaults, channels:[], widgets:[...defaults.widgets] };
  if (!zones.includes(prefs.zone)) prefs.zone = defaults.zone;
  const save = () => {
    if (sample) try { localStorage.setItem(key, JSON.stringify(prefs)); } catch { storageWarning = true; }
    if (actions.savePrefs) Promise.resolve(actions.savePrefs(prefs)).catch(() => { storageWarning = true; });
  };
  let rows = sample ? profiles : [], rule, page = 'home', editor, connection, clock, previous, last;
  let loaded = sample, storageWarning = false;
  const reviewed = new Set();
  const reports = actions.paper ? [
    {id:'competitor-fees',name:'Competitor fees',filter:'research'},
    {id:'perp-dex-comparison',name:'Perp DEX comparison',filter:'research'}
  ] : [];
  const channels = () => [...builtins.map(([id,name]) => ({id,name,filter:id})), ...reports, ...prefs.channels];
  const channel = id => channels().find(c => c.id === id);
  const widgetTitle = id => id === 'arrivals' && !sample ? firstLabel : id === 'people' && !sample ? peopleLabel : Object.hasOwn(widgetNames,id) ? widgetNames[id] : '# ' + (channel(id)?.name || '');
  const match = (p, filter) => {
    if (filter === 'all') return true;
    if (filter === 'first') return !!rule && p.kind === rule.kind;
    if (filter === 'unassigned') return !p.owner;
    if (filter === 'assigned') return !!p.owner;
    if (filter === 'trades') return ['trade','fill','swap'].includes(p.kind);
    if (filter === 'deposits') return p.kind === 'deposit';
    if (filter === 'stakes') return p.kind === 'stake';
    if (filter === 'borrows') return p.kind === 'borrow';
    return ['Matches','Review'].includes(p.results?.[filter]?.[0]);
  };
  const members = c => c.filter === 'group' ? { length: actions.groupCount?.(c.ids[0]) ?? 0 } : rows.filter(p => c.filter === 'manual' ? c.ids.includes(p.id) : match(p,c.filter));
  const jump = (id, text, cls = '', attr = '') => `<button type="button" class="${cls}" data-os="${escape(id)}" ${attr}>${text}</button>`;
  // Protocol-scale totals are illustrative. Interactive rows are the team's shortlist.
  const demoBadges = { contacts:'2.05M', arrivals:'36.2k', trades:'183k', deposits:'57.8k', unassigned:'1.2k', 'competitor-fees':null, 'perp-dex-comparison':null };
  const badge = (id,n) => actions.paper && (isDirectory() || page==='publicProfiles') ? null :
    actions.paper && Object.hasOwn(demoBadges,id) ? demoBadges[id] : n;
  const nav = (id, title, count, channel = false) =>
    navigationItem(id, title, badge(id, count), page, channel);
  const plus = () => jump('create','+','os-plus','aria-label="Create channel" title="Create channel"');
  let name = prefs.setup?.name || actions.name || 'Hyperliquid';
  const open = () => root.querySelector('.os-main');
  root.classList.add('os-desk');
  root.innerHTML = workspaceFrame(name);
  const rail = root.querySelector('.os-rail');
  const menu = root.querySelector('[data-os="toggle"]');
  function toggle(show) {
    menu.setAttribute('aria-expanded',String(show));
    rail.classList.toggle('os-expanded',show);
  }
  const isDirectory=()=>page==='contacts' && contactsTab==='discover';
  function sidebar() {
    root.querySelector('.os-mobile b').textContent=name;
    const subtitle = actions.paper ? (page === 'publicProfiles' || isDirectory() ? 'Public records' : 'Simulated audience') : sample ? 'Example workspace' : 'Oslo workspace';
    rail.innerHTML = `${workspaceBrand(name, subtitle, !!actions.switcher)}
      ${nav('home','Home')}
      ${!sample && guiding ? nav('guide',`Set up Oslo`,`${guide.done}/${guide.total}`) : ''}
      ${actions.paper ? nav('publicProfiles','Public profiles') : ''}
      ${!sample ? nav('explore','Explore') + (crypto ? nav('arrivals','New users',state.trigger?.count) : '') : ''}
      ${sample ? nav('people','Profiles',rows.length)+nav('arrivals','New users',Number(!!connection)) : ''}
      ${actions.rankings && crypto && sample ? nav('rankings','Wallet rankings ↗') : ''}
      <div class="os-section">Channels ${plus()}</div>
      <div class="os-channels">${!sample && crypto ? nav('analytics', 'Analytics', null, true) : ''}${channels().map(c => nav(c.id, c.name, members(c).length, true)).join('')}</div>
      ${jump('create','＋ Add channel','os-add')}
      ${!sample ? `<div class="os-section">Audiences</div>${nav('contacts','Contacts',isDirectory()?null:state.contacts.length>=200?'200+':state.contacts.length)}${nav('outreach','Outreach')}${nav('reports','Reports')}` : ''}
      <div class="os-end">
      ${!sample && !actions.user?.shared && actions.user?.role==='owner' ? jump('follow',sessionStorage.getItem('oslo.paused')?'Resume agent navigation':'Pause agent navigation','os-navitem') : ''}
      ${!sample ? jump('connectAgent','<span>Your agent</span>','os-navitem os-agent-nav') : ''}
      ${actions.team && (!actions.paper || actions.user?.shared) ? jump('team',actions.user?.shared?'Team & access':'Invite teammates','os-navitem') : ''}
      ${sample ? nav('sources','Connectors') : nav('backend','Backend')}
      ${!sample && !guiding && guide ? nav('guide','Setup guide') : ''}
      ${jump('setup',actions.paper ? 'Open my workspace →' : sample ? 'Set up my protocol →' : 'Workspace setup','os-link')}
      <a href="/kit/playground.html" target="_blank" rel="noopener" class="os-link">UI kit ↗</a>
      ${actions.theme ? jump('theme',document.documentElement.dataset.theme==='pop' ? 'Light theme' : 'Dark theme','os-navitem') : ''}</div>`;
  }
  const header = (title, controls = '') => pageHeader(title,
    (actions.paper && !isDirectory() ? '<span class="os-demo-label">Fictional data</span>' : '') + controls);
  const empty = text => `<p class="os-empty">${escape(text)}</p>`;
  const photo = p => p.avatar ? `<img loading="eager" width="30" height="30" src="profiles/${escape(p.avatar)}" alt="">` :
    `<span class="os-face">${escape(p.initials || p.name.slice(0,2).toUpperCase())}</span>`;
  function list(records, group, compact = false) {
    if (group==='contacts' && !records.length)
      return `<p>Your agent brings your contacts in from a spreadsheet, a CRM or your phone, and shows you the first rows before saving.</p>${jump('agentTask:contacts','Bring in contacts with my agent →','os-link')}`;
    if (!sample && loaded && !records.length && !group && crypto && !rule)
      return `<p>Import past deposits, trades or connections to see returning wallets.</p>${jump('source:events-csv','Preview activity CSV →','os-link')}`;
    if (!sample && loaded && !records.length && !group && !crypto)
      return `<p>${escape(peopleLabel)} appear here when your agent connects a source that sends ${escape(firstLabel.toLowerCase())}.</p>${jump('connectTool','Have my agent connect it →','os-link')}`;
    if (!records.length) return empty(!loaded ? 'Loading recent activity…' : !sample && !rule ? 'Set up alerts to start seeing users here.' : 'Nothing here yet.');
    return `<div class="os-list">${records.map(p => {
      if (!sample) return actions.personRow(p.person,p.activity,group==='contacts' ? null : {wallet:p.id,amount:p.amount});
      const meta = compact ? p.group : p.activity;
      return jump('person:'+p.id,`${photo(p)}<span><b>${escape(p.name)}</b><small>${escape(meta)}</small></span>
      <span class="os-arrow" aria-hidden="true">›</span>`,'os-person',`data-goal="${escape(group || '')}"`);
    }).join('')}</div>`;
  }
  function next() {
    if (!loaded) return empty('Loading your workspace…');
    if (!sample && !state.contacts.length && !rule && prefs.setup?.goal!=='prospects')
      return `<h3>Start with the people you know</h3><p>Your agent walks you through bringing contacts in from wherever they are now.</p>${jump('agentTask:contacts','Bring in contacts with my agent →','os-link')}`;
    if (!sample && prefs.setup?.goal==='contacts' && state.contacts.length && !rows.some(p=>!p.owner))
      return `<h3>Review your contacts</h3><p>Check stages and assign the right teammate.</p>${jump('contacts','Open contacts →','os-link')}`;
    if (!sample && prefs.setup?.goal==='prospects' && !rows.length)
      return `<h3>Find active wallets</h3><p>Rank wallets from the activity you’ve imported.</p>${jump('rankings','Open wallet rankings →','os-link')}`;
    if (!sample && !rule) return `<h3>Review your contacts</h3><p>Choose a stage and an owner for each contact.</p>${jump('contacts','Open contacts →','os-link')}`;
    if (!sample && !rows.length && !state.trigger?.lastWebhook && rule?.active)
      return crypto ? `<h3>Waiting for your first event</h3><p>Give your agent the connection instructions for ${escape(rule.venue)}. We’ll show the first matching wallet here.${rule.enabled_at ? ` Only events after ${escape(new Date(rule.enabled_at).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}))} raise alerts; earlier ones count as history.` : ''}</p>${jump('triggers','View connection instructions →','os-link')}`
        : `<h3>Waiting for your first ${escape(firstLabel.toLowerCase().replace(/^(first|new) /,'').replace(/s$/,''))}</h3><p>Ask your agent to connect where you get paid or booked (your API, checkout or tool), or send a test event. It shows up here with the customer it belongs to.</p>${jump('connectTool','Have my agent connect it →','os-link')}`;
    if (sample && connection && !reviewed.has('connection'))
      return `<h3>Review a new wallet</h3><p>0x71c4…a93e connected in the simulation. Check its activity and assign a teammate.</p>${jump('arrivals','Open wallet →','os-link')} ${jump('done:connection','Done','os-sub')}`;
    const candidates = sample ? ['kirby','nmtd','bizyugo'].map(id=>rows.find(p=>p.id===id)) : rows.filter(p=>!p.owner);
    const p = candidates.find(p=>p && !reviewed.has(p.id));
    if (!p) return `<h3>You're caught up</h3><p>${sample ? 'Try a new wallet connection to see what changes.' : 'No more unassigned users to review right now.'}</p>${reviewed.size ? jump('again','Review again','os-link') : ''}`;
    return `<h3>${sample ? 'Review ' : 'Assign an owner to '}${escape(p.name)}</h3><p>${escape(p.activity)}</p>
      <div class="os-actions">${jump('person:'+p.id,'View activity →','os-link',p.id==='nmtd'?'data-goal="active"':'')}${jump('done:'+p.id,'Done','os-sub')}</div>`;
  }
  function arrivals() {
    if (sample) return connection ? `<h3>0x71c4…a93e</h3><p>One wallet saved in this simulation.</p>${jump('arrivals','View wallet →','os-link')}` :
      `<p>See what happens when someone connects for the first time.</p>${jump('arrivals','Try a wallet connection →','os-primary')}`;
    if (rule && state.trigger?.latest) return `<h3>${actions.paper ? '36,200 new traders' : escape(actions.count())+' saved'}</h3>${actions.paper ? '<small>Simulated · 30 days · '+escape(actions.count())+' on the shortlist</small>' : ''}<p>Latest · ${escape(state.trigger.latest.kind.replaceAll('_',' '))}${crypto?' on '+escape(state.trigger.latest.venue):''} · ${escape(new Date(state.trigger.latest.at).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}))}</p>${jump('arrivals','Review '+escape(firstLabel.toLowerCase())+' →','os-link')}`;
    return `<p>${rule ? (crypto ? escape(rule.venue) : 'Watching for '+escape(rule.kind.replaceAll('_',' ')+'s')) + (rule.active ? ' · On' : ' · Paused') : crypto ? 'Choose which event should add a wallet.' : 'Choose what counts as a first event.'}</p>
      ${jump(rule ? (crypto ? 'arrivals' : 'connectTool') : 'triggers',rule ? (crypto ? 'Open new users →' : 'Have my agent connect it →') : 'Set up alerts →','os-primary')}`;
  }
  function widget(id) {
    const c = channel(id);
    let body;
    if (id === 'next') body = next();
    else if (id === 'arrivals') body = arrivals();
    else if (id === 'contacts') body = list(contactList().slice(0,6),'contacts',true);
    else if (id === 'clock') body = `<time class="os-time"></time><select aria-label="Time zone" data-zone>${zones.map(z=>choose(z,city(z),prefs.zone)).join('')}</select>`;
    else if (c?.filter === 'group') body = jump(id,'Open group →','os-link');
    else body = list((c ? members(c) : rows).slice(0,6),c?.filter,true);
    const count = id==='contacts' ? state.contacts.length : id==='people' ? rows.length : c ? members(c).length : null;
    const title = !sample && id === 'people' ? (actions.paper ? 'Active shortlist' : 'Wallet activity') : widgetTitle(id);
    return `<section class="os-tile os-${id==='people' ? 'tall' : id==='next' ? 'next' : 'normal'}">
      <div class="os-tit">${count!=null ? jump(id,escape(title)+' <span>'+badge(id,count)+'</span>','os-title-link') : escape(title)}
      ${id==='next' ? '<span class="os-logic" title="Based on matching activity and unassigned users">Rule-based</span>' : ''}
      ${jump('edit:'+id,'···','os-more',`aria-label="Manage ${escape(title)}"`)}</div>
      ${body}${count>6 && c?.filter!=='group' ? jump(id,'View all →','os-link') : ''}</section>`;
  }
  function home() {
    return header('Home',(sample ? jump('setup',preview?(prefs.setup?'Edit setup':'Set up Oslo'):'My protocol','os-primary') : '') + jump('library','＋ Add widget','os-secondary'))+
      `<div class="os-content">${!sample || preview ? setupStrip(prefs.setup,state,preview) : ''}<div class="os-grid">${prefs.widgets.map(widget).join('')}</div>
      ${!prefs.widgets.length ? empty('Add a widget to get started.') : ''}
      <div class="os-caption">${sample ? 'Public profiles · Dec 15, 2026 · Simulated connections' : actions.paper ? 'The shortlist contains fictional contacts. Audience totals are simulated.' : rule ? 'Home shows up to 50 wallets with activity. Your data stays in this workspace.':'Your data stays in this workspace.'} </div></div>`;
  }


  const back = () => jump('home','← Home','os-link');
  const pin = id => jump('pin:'+id,prefs.widgets.includes(id) ? 'Remove from Home' : '+ Add to Home','os-secondary');
  function library() {
    const all = [...Object.keys(widgetNames).filter(x=>!sample||x!=='contacts'), ...channels().filter(c=>c.filter!=='research').map(c=>c.id)];
    const ordered = [...prefs.widgets,...all.filter(id=>!prefs.widgets.includes(id))];
    return header('Widgets',back())+`<div class="os-content"><p class="os-hint">Add a widget or channel to Home. Use the arrows to change the order.</p>
      <div class="os-options">${ordered.map(id=>{
        const pos = prefs.widgets.indexOf(id);
        const title = escape(widgetTitle(id));
        return `<div class="os-option"><span><b>${title}</b><small>${widgetHelp[id] || 'Saved channel'}</small></span>
          ${pos === -1 ? '' : jump('up:'+id,'↑','os-move',`aria-label="Move ${title} up" ${pos===0?'disabled':''}`)+jump('down:'+id,'↓','os-move',`aria-label="Move ${title} down" ${pos===prefs.widgets.length-1?'disabled':''}`)}
          ${jump('pin:'+id,pos===-1?'＋ Add':'Remove','os-secondary',`aria-label="${pos===-1?'Add':'Remove'} ${title}"`)}</div>`;
      }).join('')}</div><div class="os-caption">Your layout and channels are saved in ${sample?'this browser':'this workspace'}.</div></div>`;
  }
  function channelEditor(c) {
    const filters = [...(c?.filter==='group'?[['group','The group in Contacts it was pinned from']]:[]),['all',sample?'All profiles':'Everyone with recent activity'],...(sample?[]:[['first',firstLabel]]),...builtins,...(sample?[]:[['assigned','Has an owner']]),['manual','Choose people myself']];
    const manual = c?.filter === 'manual';
    return header(c ? 'Edit channel' : 'Create channel',jump('cancel','Cancel','os-link'))+`<div class="os-content">
      <form class="os-form">
        <label>Channel name<input name="title" autocomplete="off" maxlength="40" placeholder="${sample?'HYPE watchlist':'Follow up'}" required value="${escape(c?.name)}"></label>
        <label>Who belongs here?<select name="filter">${filters.map(([id,text])=>choose(id,text,c?.filter)).join('')}</select></label>
        <div class="os-checks" ${manual?'':'hidden'}>${rows.map(p=>`<label><input name="ids" type="checkbox" value="${escape(p.id)}" ${c?.ids?.includes(p.id)?'checked':''}>${photo(p)}${escape(p.name)}</label>`).join('') || empty('No recent profiles yet.')}</div>
        <p class="os-hint" data-size></p>
        <label class="os-inline"><input type="checkbox" name="pin" ${!c || prefs.widgets.includes(c.id)?'checked':''}> Show this channel on Home</label>
        <p role="alert" class="os-err"></p>
        <div class="os-actions"><button type="submit" class="os-primary">${c?'Save changes':'Create channel'}</button>
        ${c ? jump('delete','Remove channel','os-sub') : ''}</div>
      </form></div>`;
  }
  function bindForm() {
    const form = root.querySelector('.os-form');
    const hiddenIds = (editor?.ids || []).filter(id=>!rows.some(p=>p.id === id));
    function draft() {
      const values = new FormData(form);
      const filter = values.get('filter');
      return { name:String(values.get('title')).trim().replace(/^#+\s*/,''),filter,
        ids:filter==='manual' ? [...hiddenIds,...values.getAll('ids')] : filter==='group' ? (editor?.ids || []) : [] };
    }
    const preview = () => {
      const c = draft();
      form.querySelector('.os-checks').hidden = c.filter!=='manual';
      const size = members(c).length;
      form.querySelector('[data-size]').textContent = size+' '+(sample?(size===1?'profile':'profiles')+' in this example.':(size===1?'person':'people')+' right now.')+
        (c.filter === 'manual' ? '' : ' Oslo updates this list as activity changes.');
    };
    preview();
    form.onchange = preview;
    form.onsubmit = e => {
      e.preventDefault();
      const c = draft();
      const err = form.querySelector('.os-err');
      if (!c.name) return err.textContent = 'Give your channel a name.';
      if (channels().some(x=>x.id!==editor?.id && x.name.toLowerCase()===c.name.toLowerCase()))
        return err.textContent = 'That channel already exists. Choose another name.';
      c.id = editor?.id || 'ch-'+Date.now().toString(36);
      if (editor) prefs.channels = prefs.channels.map(t=>t.id===c.id ? c : t);
      else prefs.channels.push(c);
      if (form.elements.pin.checked !== prefs.widgets.includes(c.id)) changePin(c.id);
      save();
      go(c.id);
    };
    form.elements.title.focus({preventScroll:true});
  }
  function sources() {
    const available = [['hyperliquid','Hyperliquid','Spot and perpetual fills'],['eth','Ethereum','Balances and ENS'],['sol','Solana','Balances and program accounts'],['btc','Bitcoin','Wallet balances'],['defillama','DefiLlama','Protocol TVL'],['arkham','Arkham','Wallet labels · API key'],['nansen','Nansen','Wallet labels · API key']];
    return header('Connectors',back())+`<div class="os-content"><p class="os-hint">Connect data in your own workspace. This example uses a fixed snapshot.</p>
      <div class="os-options">${available.map(([id,title,detail])=>`<div class="os-option">${mark(id,28)}<span><b>${title}</b><small>${detail}</small></span></div>`).join('')}</div>
      ${jump('setup','Set up my protocol →','os-primary')}</div>`;
  }
  function tick() {
    const t = root.querySelector('[data-zone]')?.previousElementSibling;
    if (t) t.textContent = new Intl.DateTimeFormat('en-GB',{timeZone:prefs.zone,hour:'2-digit',minute:'2-digit'}).format(new Date());
  }
  let period=30;
  async function analytics(el){
    try{
      const {total,active,wallets}=await actions.api('/api/analytics?days='+period);
      const money=x=>x==null?'—':Number(x).toLocaleString('en-US',{style:'currency',currency:'USD'});
      el.innerHTML=`<p class="muted">Selected protocol · Last ${period} days · Imported events only</p>`+
        (active?`${metrics([['Active accounts',active],['Trades and fills',total.trades],['Recorded trade volume',money(total.volume)]])}
        <p class="muted">Last event ${new Date(total.latest).toLocaleString()} · ${total.missing} trades missing USD amounts. Volume excludes deposits and does not measure revenue.</p>
        <h3>Top accounts by recorded volume</h3>
        ${wallets.map((r,i)=>`<button data-account="${i}" class="os-navitem" style="width:100%;flex-wrap:wrap;justify-content:space-between"><span>${escape(r.wallet_id.slice(0,10))}…${escape(r.wallet_id.slice(-5))}</span><span>${r.events} events · ${money(r.volume)} ›</span></button>`).join('')}`:
        `<div class="os-tile"><h3>No activity for this period</h3>Connect your protocol and check the first event in the setup guide. ${jump('guide','Open guide →','os-link')}</div>`);
      el.querySelectorAll('[data-account]').forEach(b=>b.onclick=()=>actions.wallet(wallets[b.dataset.account].wallet_id));
    }catch(e){el.textContent=e.message;}
  }
  function paint() {
    sidebar();
    const main = open();
    clearInterval(clock);
    const c = channel(page);
    if(page==='analytics' && !sample){
      main.innerHTML=header('# Analytics',[7,30].map(n=>jump('period:'+n,n+' days',period===n?'os-primary':'os-secondary')).join(''))+'<div class="os-content" data-metrics>Loading…</div>';
      analytics(main.querySelector('[data-metrics]'));
    } else if (actions.paper && page === 'publicProfiles') {
      main.innerHTML = header('Public profiles') + '<div class="os-content"><div class="profile-tour"></div></div>';
      main.querySelector('.os-demo-label')?.remove();
      mountExample(main.querySelector('.profile-tour'), { hyperliquidOnly:true, profile:'nmtd', initialGoal:'active' });
    } else if (page === 'contacts' && !sample) {
      const sections = [['groups','Groups'],['all',actions.paper?'Team shortlist':'All contacts']];
      if (crypto) sections[actions.paper?'unshift':'push'](['discover','Discover']);
      const tabs = `<div class="os-tabs">${sections.map(([id,t])=>jump('ctab:'+id,t,'os-tab'+(contactsTab===id?' on':''),contactsTab===id?'aria-current="true"':'')).join('')}</div>`;
      const controls = isDirectory() ? '' : jump('agentTask:contacts','Bring in contacts with my agent','os-primary')+pin('contacts');
      main.innerHTML = header('Contacts',controls)+
        `<div class="os-content">${tabs}<div data-view>${empty('Loading…')}</div>${back()}</div>`;
      const content = main.querySelector('[data-view]');
      if (isDirectory()) {
        discover(content,{...actions,team:name,esc:escape},directoryKind);
      } else {
        Promise.resolve(actions.view?.(contactsTab==='groups' ? 'groups' : 'allcontacts', content, prefs)).catch(e => { content.innerHTML = empty(e.message); });
      }
    } else if (page === 'arrivals' || page === 'profile') {
      const detail = page==='arrivals' ? connection : previous.detail;
      main.replaceChildren(detail);
    } else if (page === 'form') {
      main.innerHTML = channelEditor(editor);
      bindForm();
    } else if (page === 'library') main.innerHTML = library();
    else if (page === 'sources') main.innerHTML = sources();
    else if (!sample && PAGES.includes(page)) {
      const tabsOf = SECTIONS[page], cur = tabsOf.some(([t]) => t === sectionTab[page]) ? sectionTab[page] : tabsOf[0][0];
      const bar = tabsOf.length > 1 ? `<div class="os-tabs">${tabsOf.map(([id,t])=>jump('stab:'+page+'/'+id,escape(t),'os-tab'+(cur===id?' on':''),cur===id?'aria-current="true"':'')).join('')}</div>` : '';
      main.innerHTML = header(titles[page])+`<div class="os-content">${bar}<div data-view>${empty('Loading…')}</div></div>`;
      const content = main.querySelector('[data-view]');
      Promise.resolve(actions.view?.(cur, content, prefs)).catch(e => { content.innerHTML = empty(e.message); });
    }
    else if (actions.paper && c?.filter === 'research') {
      main.innerHTML = header('# '+c.name)+'<div class="os-content" data-view></div>';
      const content = main.querySelector('[data-view]');
      Promise.resolve(actions.view('markets',content,prefs,c.id)).catch(e => { content.innerHTML = empty(e.message); });
    }
    else if (c && c.filter === 'group') {
      // A pinned audience: the group's contacts, always up to date, in a channel.
      main.innerHTML = header('# '+c.name, jump('rename','Rename or remove','os-secondary'))+`<div class="os-content"><div data-view>${empty('Loading…')}</div></div>`;
      const content = main.querySelector('[data-view]');
      Promise.resolve(actions.view?.('groups', content, prefs, {only: c.ids[0]})).catch(e => { content.innerHTML = empty(e.message); });
    }
    else if (c || page === 'people') {
      const set = c ? members(c) : rows;
      const custom = prefs.channels.includes(c);
      const title = c ? '# '+c.name : sample ? 'Profiles' : peopleLabel;
      const ruleName = c && (builtins.find(([id])=>id===c.filter)?.[1] || ({manual:'Selected people',assigned:'Has an owner',all:'Everyone',first:firstLabel})[c.filter]);
      main.innerHTML = header(title,(custom ? jump('rename','Edit','os-link') : '')+pin(page))+
        `<div class="os-content"><p class="os-hint">${ruleName && ruleName!==title ? escape(ruleName)+' · ' : ''}${actions.paper?'Team shortlist · ':''}${set.length} ${sample?(set.length===1?'profile':'profiles')+' · Dec 15, 2026':(set.length===1?'person':'people')+(actions.paper?' · Simulated audience totals in sidebar':' · latest 50 with activity')}</p>
        <div class="os-options">${list(set,c?.filter)}</div>${back()}</div>`;
    } else {
      main.innerHTML = home();
      if (prefs.widgets.includes('clock')) {
        tick();
        clock = setInterval(tick,10000);
        root.querySelector('[data-zone]').onchange = e => { prefs.zone=e.target.value; save(); tick(); };
      }
    }
    if (storageWarning) main.insertAdjacentHTML('beforeend',empty('Browser storage unavailable. Changes will last until you reload.'));
  }
  function changePin(id) {
    if (prefs.widgets.includes(id)) prefs.widgets = prefs.widgets.filter(v=>v!==id);
    else prefs.widgets.push(id);
  }
  let directoryKind='traders';
  function go(to) {
    if (to==='savedContacts') { contactsTab='all'; to='contacts'; }
    if (!sample && crypto && ['discover','vaults'].includes(to)) {
      contactsTab='discover';
      directoryKind=to==='vaults'?'vaults':'traders';
      to='contacts';
    }
    toggle(false);
    // Old page names (followups, working, signals…) open their section on the right tab.
    if (to === 'ranking') to = 'outreachlist';
    const sec = !PAGES.includes(to) && sectionOf(to);
    if (sec) { sectionTab[sec] = to; to = sec; }
    page = to;
    paint();
    if (page !== 'form') open().focus({preventScroll:true});
    if (root.getBoundingClientRect().top < -60) root.scrollIntoView({block:'start'});
  }
  function detailPage(id,goal) {
    const origin = page;
    const detail = document.createElement('div');
    detail.className = 'profile-tour';
    const onBack = () => go(origin);
    mountExample(detail,{profile:id,initialGoal:sampleChannels.some(([k])=>k===goal) ? goal : 'exposure',connection:!id,onBack});
    if (id) previous = {detail};
    else connection = detail;
    go(id ? 'profile' : 'arrivals');
  }
  function setup(step=0) {
    if (sample && !preview) return actions.setup();
    openSetup({
      initial:prefs.setup, preview, sources:state.sources, step, stages:actions.stages, agent:state.agent,
      name:preview ? 'Hyperliquid' : name==='My protocol' || name==='My workspace' ? '' : name,
      example:!prefs.setup && actions.example, skip:actions.skipSetup,
      save:async plan => {
        const widgets = starterWidgets(plan.goal,sample);
        const standard = !prefs.setup ? defaults.widgets : starterWidgets(prefs.setup.goal,sample);
        const untouched = !prefs.channels.length && JSON.stringify(prefs.widgets)===JSON.stringify(standard);
        const next = {...prefs,setup:plan,widgets:untouched ? widgets :
          (prefs.setup?.goal===plan.goal ? prefs.widgets : [...new Set([...widgets,...prefs.widgets])].slice(0,24))};
        if (!preview) await actions.configure(next);
        else {
          prefs=next;
          name=plan.name;
          save();
          go('home');
          root.scrollIntoView({block:'start'});
        }
      }
    });
  }
  root.onclick = e => {
    const button = e.target.closest('[data-os]');
    if (!button) return;
    const [action,...rest] = button.dataset.os.split(':');
    const id = rest.join(':');
    if(action==='period'){period=Number(id);return paint();}
    if(action==='follow'){
      if(sessionStorage.getItem('oslo.paused')) sessionStorage.removeItem('oslo.paused');
      else sessionStorage.setItem('oslo.paused','1');
      return sidebar();
    }
    if (action==='toggle') return toggle(menu.getAttribute('aria-expanded')!=='true');
    if (action==='switch') return actions.switcher(button.getBoundingClientRect());
    toggle(false);
    if (action==='setup') return actions.paper?location.assign('/?ws=team'):setup();
    if (action==='picks') return actions.connectTool ? actions.connectTool() : setup();
    if (action==='hideSetup') { prefs.setup.hidden=true; save(); return go('home'); }
    if (action==='copyPlan') {
      const prompt=installPrompt(prefs.setup);
      const fallback = () => {const field=root.querySelector('.os-plan textarea');field.hidden=false;field.select();button.textContent='Prompt selected · Copy text';};
      if (!navigator.clipboard) return fallback();
      return navigator.clipboard.writeText(prompt).then(()=>{button.textContent='Copied ✓'; setTimeout(()=>button.textContent='Copy setup prompt',2100);},fallback);
    }
    if (action==='import') return actions.importData();
    if (action==='connectTool') return actions.connectTool();
    if (action==='team') return actions.team();
    if (action==='theme') return actions.theme();
    if (action==='connectAgent') return actions.connectAgent();
    if (action==='agentTask') return actions.agentTask(id);
    if (action==='yourData') return actions.yourData();
    if (action==='contactsImport') return actions.importContacts();
    if (action==='source') return actions.sources(id);
    if (action==='sources' && actions.sources) return actions.sources();
    if (action==='triggers') return actions.triggers();
    if (action==='rankings') return actions.rankings();
    if (action==='ctab') { contactsTab = id; directoryKind='traders'; return paint(); }
    if (action==='stab') { const [sec, tab] = id.split('/'); sectionTab[sec] = tab; return paint(); }
    if (action==='tools') return actions.dashboard();
    if (action==='arrivals') {
      if (!sample) return actions.inbox();
      if (!connection) return detailPage();
      connection.querySelector('[data-try]').onclick = () => go('home');
    }
    if (action==='person') return sample ? detailPage(id,button.dataset.goal) : actions.wallet(id);
    if (action==='done' || action==='again') {
      if (action==='again') reviewed.clear(); else reviewed.add(id);
      return paint();
    }
    if (action==='create' || action==='rename') {
      editor = action==='rename' ? channel(page) : undefined;
      previous = {page:page==='form'||page==='profile'?'home':page};
      return go('form');
    }
    if (action==='cancel') return go(previous.page);
    if (action==='delete') {
      if (!button.dataset.sure) {
        button.dataset.sure = 'yes'; button.textContent = 'Confirm removal';
        return;
      }
      prefs.channels = prefs.channels.filter(c=>c.id!==editor.id);
      prefs.widgets = prefs.widgets.filter(w=>w!==editor.id);
      save();
      return go('home');
    }
    if (action==='up' || action==='down') {
      const i = prefs.widgets.indexOf(id), j = i+(action==='up' ? -1 : 1);
      if (i<0 || j<0 || j>=prefs.widgets.length) return;
      [prefs.widgets[i],prefs.widgets[j]] = [prefs.widgets[j],prefs.widgets[i]];
      save();
      paint();
      root.querySelector(`[data-os="${action}:${id}"]`)?.focus({preventScroll:true});
      return;
    }
    if (action==='pin') {
      changePin(id); save();
      if (page==='library') {
        paint(); root.querySelector(`[data-os="pin:${id}"]`)?.focus({preventScroll:true});
        return;
      }
      return go('home');
    }
    if (action==='edit') {
      go('library');
      root.querySelector(`[data-os="pin:${id}"]`)?.focus({preventScroll:true});
      return;
    }
    go(action);
  };
  root.onkeydown = e => {
    if (e.key!=='Escape') return;
    if (menu.getAttribute('aria-expanded')==='true') { toggle(false); menu.focus(); }
    else if (page==='form') go(previous.page);
    else if (page!=='home') go('home');
  };
  paint();
  return {
    setup, contacts:()=>go("contacts"), refresh:()=>paint(), go,
    update(items, trigger, contacts, agent) {
      if (sample) return;
      state.trigger=trigger;
      if (contacts) state.contacts=contacts;
      if (agent !== undefined) state.agent=agent;
      const changed = !loaded || JSON.stringify([items,trigger,state.contacts,state.agent,actions.count()]) !== last;
      if (!changed) return;
      loaded = true;
      last = JSON.stringify([items,trigger,state.contacts,state.agent,actions.count()]);
      rows = items;
      rule = trigger?.rule;
      // Never interrupt channel editing, keyboard navigation or a clock selection.
      if (page==='form' || page==='library' || PAGES.includes(page) || (page==='contacts' && state.contacts.length) || open().querySelector('select:focus')) sidebar();
      else paint();
    },
    destroy() { clearInterval(clock); root.replaceChildren(); root.onkeydown = root.onclick = null; }
  };
}
