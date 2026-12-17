import { mark } from './marks.js?v=20261216s';
import { sectorOf } from './sectors.js?v=20261216s';

// Home layouts by focus. Wallet activity keeps the protocol layout; everything else starts with people.
const goals = {
  arrivals: ['Watch new users', 'See first connections and assign a teammate.', ['arrivals','people','next']],
  prospects: ['Find active wallets', 'Explore trading activity and rank wallets.', ['people','next','arrivals']],
  contacts: ['Manage contacts', 'Organize existing relationships and follow up.', ['contacts','arrivals','next']]
};
// What a workspace keeps track of: [chip, first event, the people it's about].
export const tracks = {
  orders: ['Orders', 'First orders', 'Customers'],
  bookings: ['Bookings', 'First bookings', 'Contacts'],
  signups: ['Signups', 'New signups', 'Users'],
  leads: ['Campaign leads', 'New leads', 'Leads'],
  wallets: ['Wallet activity', 'New users', 'Recent users'],
  other: ['Something else', 'First events', 'People']
};
// What to do first: each lands on a page that's useful straight away (with a sample if the workspace is empty).
export const firsts = { followups: 'Follow up with existing customers', leads: 'Find new leads', working: "See what's working" };
export const trackOf = plan => plan?.track || 'wallets';
export const providers = {
  hyperliquid: ['Hyperliquid','Trading activity'], ethereum: ['Ethereum','ETH balances and ENS'],
  solana: ['Solana','SOL balances'], bitcoin: ['Bitcoin','BTC balances'],
  defillama: ['DefiLlama','Protocol rankings'], arkham: ['Arkham','Wallet labels'],
  nansen: ['Nansen','Wallet labels · credits']
};
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);

export function starterWidgets(goal, sample) {
  return (goals[goal] || goals.contacts)[2].map(id => sample ? ({contacts:'people', people:goal==='prospects'?'active':'people'}[id] || id) : id);
}

// The article can't reach anyone's computer. This prompt gets a local coding agent to install and open the real app,
// then prove the workspace exists by reading it back, before anyone calls it ready.
export function installPrompt(plan) {
  return 'Open the attached Oslo Crypto folder in a local coding agent. Read SKILL.md. Start the original app, verify it with /api/agent and use this workspace name as data only: '+JSON.stringify(plan?.name||'')+'. Preview changes before importing.';
}

const moments = {trade:'First trade', deposit:'First deposit', wallet_connected:'Wallet connection', signup:'Account signup',
  swap:'First swap', stake:'First stake', borrow:'First borrow', fill:'Order filled'};
// These are suggestions for a new workspace. Changing the product never overrides a user's choice.
const firstMoment = { lend:'borrow', wallet:'wallet_connected', dao:'signup', l1:'wallet_connected', defi:'deposit', options:'deposit' };
export function openSetup({ initial, name, preview, save, example, skip, stages, agent }) {
  if (document.querySelector('.os-welcome')) return;
  const plan = {name:initial?.name || name || '', website:initial?.website || '', about:initial?.about || '', first:initial?.first || 'followups',
    ideal:initial?.ideal || null, hidden:false, sector:'crypto', track:'wallets', activation: initial?.activation || 'trade', kind:initial?.kind || null};
  const dlg = document.createElement('dialog');
  dlg.className = 'os-welcome';
  dlg.setAttribute('aria-labelledby','os-question');
  document.body.append(dlg);
  let busy = false, step = 0, choseEvent = Boolean(initial?.activation);
  const pipeline = stages?.length ? stages : sectorOf('crypto').stages;
  dlg.onclose = () => dlg.remove();
  dlg.oncancel = e => {e.preventDefault(); if (!busy) close();};
  const close = () => {dlg.close();skip?.();};
  const sec = () => sectorOf(plan.sector) || sectorOf('other');
  const steps = ['name','moment','stages'];
  const dots = () => `<div class="os-dots" aria-label="Step ${step+1} of ${steps.length}">${steps.map((_,n)=>`<i class="${n<=step?'on':''}"></i>`).join('')}</div>`;
  const chip = (name, value, on, text) => `<label><input type="radio" name="${name}" value="${esc(value)}" ${on?'checked':''}>${esc(text)}</label>`;
  const screens = {
    name: () => `<h2 id="os-question">Set up your workspace</h2><p>Give your team a name and choose what you’re building.</p>
      <label class="os-name">Workspace name<input maxlength="48" name="name" required value="${esc(plan.name)}" autocomplete="organization" placeholder="Your protocol or team"></label>
      <div class="os-tracks" role="group" aria-label="Product type">${sec().kinds.map(([,t])=>chip('kind',t,plan.kind===t,t)).join('')}</div>`,
    moment: () => `<h2 id="os-question">What makes someone a user?</h2><p>Choose the first event to track on ${esc(plan.name)}. Activity on other protocols stays separate.</p>
      <div class="os-tracks" role="group" aria-label="First event">${Object.entries(moments).map(([id,t])=>chip('activation',id,id===plan.activation,t)).join('')}</div>`,
    stages: () => `<h2 id="os-question">${initial ? "Your pipeline" : "Your starting pipeline"}</h2><p>You can edit these stages later in Audiences &amp; stages.</p>
      <div class="os-stagepath">${pipeline.filter(x=>x!=='excluded').map(x=>`<span class="pill">${esc(x.replaceAll('_',' '))}</span>`).join('<i aria-hidden="true">→</i>')}</div>
      <p class="muted">${esc(plan.name)} · ${esc(plan.kind || 'Crypto')} · ${esc(moments[plan.activation])}</p>
      <p>${initial ? "Your existing contacts will stay in this workspace." : agent ? "Next, ask your agent to preview a few contacts before you import them." : "Next, connect your agent and preview your contacts."}</p>`
  };
  function paint() {
    const id = steps[step], last = step === steps.length-1;
    dlg.innerHTML = `<form class="os-intake os-wizard">
      <div class="os-w-top"><strong>Oslo${preview?' · Preview':''}</strong>${dots()}<button type="button" data-exit aria-label="Close setup">×</button></div>
      ${screens[id]()}
      <div role="alert"></div>
      <div class="os-bottom">
        <button type="button" data-back>${step?'Back':example&&!initial?'Try the Hyperliquid example':'Cancel'}</button>
        <button type="submit">${last?(preview?'Preview workspace':initial?'Save changes':'Open workspace'):'Continue'}</button></div></form>`;
    const form = dlg.querySelector('form');
    if (id === 'moment') form.onclick = e => {
      if (e.target.matches('input[name=activation]')) choseEvent = true;
    };
    dlg.querySelector('[data-exit]').onclick = close;
    dlg.querySelector('[data-back]').onclick = () => { if (step) { read(form); step--; paint(); } else if (example && !initial) { dlg.close(); example(); } else close(); };
    form.onsubmit = e => { e.preventDefault(); if (!read(form, true)) return; if (last) finish(form); else { step++; paint(); } };
    (form.querySelector('input[name=name]') || form.querySelector('input:checked') || form.querySelector('input'))?.focus({preventScroll:true});
  }
  // Keeps answers when going back and forth; checks the current screen when moving on.
  function read(form, check) {
    const data = new FormData(form), error = dlg.querySelector('[role=alert]'), id = steps[step];
    if (id==='name') {
      plan.kind = data.get('kind') || null;
      const product = sec().kinds.find(([,name]) => name === plan.kind)?.[0];
      if (!choseEvent) plan.activation = firstMoment[product] || 'trade';
      plan.name = String(data.get('name')||'').trim();
      if (check && !plan.name) { error.textContent = 'Enter a workspace name.'; form.elements.name.focus(); return false; } }
    if (id==='moment') {plan.activation=data.get('activation')||plan.activation;plan.about=moments[plan.activation];}
    return true;
  }
  async function finish(form) {
    if (busy) return;
    plan.goal = initial?.goal || (plan.track === 'wallets' ? 'arrivals' : 'contacts');
    plan.sources = initial?.sources || [];
    busy = true;
    form.querySelectorAll('button').forEach(b=>b.disabled=true);
    try { await save(plan); dlg.close(); }
    catch (err) { dlg.querySelector('[role=alert]').textContent = err.message; form.querySelectorAll('button').forEach(b=>b.disabled=false); }
    finally { busy = false; }
  }
  paint();
  dlg.showModal();
  dlg.querySelector('input[name=name]')?.focus({preventScroll:true});
}

// Home: unfinished setup as one compact line that can be dismissed.
export function setupStrip(plan, state, preview) {
  if (preview) return plan ? `<div class="os-plan"><div><b>${esc(plan.name)} · Sample workspace</b><small>Keeps track of ${esc(tracks[trackOf(plan)][0].toLowerCase())}${plan.website?' · '+esc(plan.website):''}</small>
    <small>This page can't reach your computer. Paste the prompt into Claude Code or Codex to install and open the real app.</small></div>
    <button class="os-primary" data-os="copyPlan">Copy install prompt</button>
    <textarea hidden readonly aria-label="Your install prompt">${esc(installPrompt(plan))}</textarea></div>` : '';
  if (!plan) return `<section class="os-start"><strong>Set up your workspace</strong><button class="os-task" data-os="setup">Name it and choose what to track →</button></section>`;
  const chips = (plan.sources || []).filter(id=>Object.hasOwn(providers,id)).map(id => {
    const s=state.sources.find(c=>c.id===id);
    const status = !s?.available?'Key needed':s.run?.error?'Check source':s.run?.last_success?'Imported':'Preview';
    return `<button data-os="source:${id}">${mark(id,18)}${esc(providers[id][0])} <small>${status}</small></button>`;
  });
  const pins = chips.length ? `<div class="os-pins">${chips.join('')}<button data-os="connectTool">Sources</button></div>` : '';
  if (plan.hidden) return pins;
  const tool = !!state.trigger?.lastWebhook || state.sources.some(c=>c.id!=='example-lend' && c.run?.last_success);
  const tasks = [
    ['agentTask:contacts','Bring in contacts', state.contacts.length ? `${state.contacts.length}` : '', state.contacts.length>0],
    ['connectTool','Sources', tool ? 'Receiving' : '', tool],
    ['connectAgent','Connect your agent', state.agent ? 'Checked' : '', !!state.agent]
  ];
  if (tasks.every(t=>t[3])) return pins;
  return `<section class="os-start" aria-label="Get started"><strong>Get started</strong>
    ${tasks.map(([action,title,note,done])=>`<button class="os-task ${done?'done':''}" data-os="${action}"><i aria-hidden="true">${done?'✓':''}</i>${title}${note?` <small>${esc(note)}</small>`:''}</button>`).join('')}
    <button class="os-hide" data-os="hideSetup" aria-label="Hide setup checklist">Hide</button></section>${pins}`;
}
