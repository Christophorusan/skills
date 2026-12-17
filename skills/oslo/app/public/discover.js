// Public profiles stay outside the CRM until the workspace owner confirms one row.
import snapshot from './hl-snapshot.js';
const hl = 'https://app.hyperliquid.xyz';
const utc = (time, clock=false) => new Date(time).toLocaleString('en-GB', {timeZone:'UTC',
  day:'numeric',month:'short',year:'numeric',...(clock?{hour:'2-digit',minute:'2-digit'}:{})});
const day = utc(snapshot.checkedAt);
const short = address => address.slice(0,6)+'…'+address.slice(-4);
const usd = (v, compact=false) => v.toLocaleString('en-US',{style:'currency',currency:'USD',
  ...(compact?{notation:'compact',maximumFractionDigits:2,minimumFractionDigits:0}:{maximumFractionDigits:2})});
const market = t => t.fill.coin.replace(/^xyz:/,'');
const display = r => r.fill ? r.name : r.name+' · leader';
const contact = r => r.leader || r.address;
const account = a => hl+'/explorer/address/'+a;
const proof = r => r.fill ? hl+'/explorer/tx/'+r.fill.hash : hl+'/vaults/'+r.address;
const source = r => r.fill ? 'Hyperliquid leaderboard' : 'Hyperliquid vaults';
const caption = r => r.fill ? 'Selected '+r.fill.coin+' fill · '+usd(r.fill.sz*r.fill.px)+' · '+utc(r.fill.time,true)+' UTC'
  : 'Vault TVL · '+usd(r.tvl)+' · '+day;
const csvCell = value => '"'+String(value).replace(/"/g,'""')+'"';
export function prospectCsv(r,stage) {
  const note=source(r)+' · '+day+' · '+(r.label || r.alias)+' · '+caption(r)+' · '+proof(r)+
    ' · Wallet attribution only. Identity and contact permission are unverified.';
  return 'name,wallet,stage,source,tags,notes\n'+[display(r),contact(r),stage,source(r),
    'research;Hyperliquid;'+(r.fill?'Trader':'Vault leader'),note].map(csvCell).join(',');
}
const colors = ['#bcb0ff','#82baff','#ffd255','#ffbfa4','#9fe3cf','#ffc9e5'];
const avatars = new Map([['NMTD','nmtd.jpg'],['Kirby','kirby.webp']]);
const link = (href, title) => `<a href="${href}" rel="noreferrer" target="_blank">${title} ↗</a>`;
function sourceLinks(r) {
  return link(proof(r),r.fill?'View fill':'View vault')+' '+link(account(contact(r)),r.fill?'Wallet':'Leader wallet')+
    (r.name==='Kirby' ? ' '+link('https://app.ens.domains/kirbyongeo.eth','ENS record') : '');
}

export function publicEvidence(id,esc) {
  const r=[...snapshot.traders,...snapshot.vaults].find(x=>'evm:'+contact(x)===id);
  if(!r) return '';
  return `<h4>Public research · ${day}</h4><p>${esc(display(r))} · ${esc(caption(r))}</p>
    <p class="hl-links">${sourceLinks(r)}</p><p class="muted">External evidence only. Your own protocol activity appears separately.</p>`;
}

export function discover(el,{esc,api,paper,user,stages,team,afterSave},initial='traders') {
  let kind=initial, descending=true;
  const stage=['prospect','lead'].find(s=>stages.includes(s));
  const canImport=!paper && user?.role==='owner' && stage;
  el.innerHTML=`<section class="hl-dir" aria-label="Hyperliquid directory">
    <div class="hl-title"><img src="logos/hyperliquid.webp" alt="" width="30" height="30"><b>Hyperliquid</b><small>Public snapshot · ${day}</small></div>
    <div class="hl-tools"><div role="group" aria-label="Profile type">
      <button data-kind="traders">Traders <span>${snapshot.traders.length}</span></button>
      <button data-kind="vaults">Vaults <span>${snapshot.vaults.length}</span></button></div>
      <input type="search" aria-label="Search public profiles" placeholder="Search name, market or wallet"></div>
    <div class="hl-board"></div><p class="hl-hint"></p></section>`;
  const board=el.querySelector('.hl-board'), search=el.querySelector('input[type=search]');
  const selected=el.querySelectorAll('[data-kind]');
  function draw() {
    const traders=kind==='traders', key=traders?'volume':'tvl';
    const query=search.value.trim().toLowerCase();
    const rows=snapshot[kind].filter(r=>[r.name,r.alias,r.address,r.leader,r.label,r.fill?.coin]
      .some(s=>s?.toLowerCase().includes(query))).sort((a,b)=>(b[key]-a[key])*(descending?1:-1));
    const top=Math.max(...snapshot[kind].map(r=>r[key]));
    selected.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.kind===kind)));
    search.placeholder=traders?'Search name, market or wallet':'Search vault or leader wallet';
    board.innerHTML=`<div class="hl-grid hl-labels"><span>${traders?'Trader':'Vault'}</span>
      <span>${traders?'Selected fill':'Leader wallet'}</span><button data-order>${traders?'Monthly volume':'Vault TVL'} ${descending?'↓':'↑'}</button><i></i></div>`;
    if(!rows.length) board.insertAdjacentHTML('beforeend','<p class="hl-empty">No matches in this selection. <button class="os-link" data-reset>Clear search</button></p>');
    for(const r of rows) {
      const row=document.createElement('details');
      row.name='hl-directory';
      const avatar=avatars.get(r.name);
      const initials=r.name.split(' ').map(s=>s[0]).join('').slice(0,2).toUpperCase();
      const color=colors[snapshot[kind].indexOf(r)%colors.length];
      const identity = !traders ? 'This is the leader wallet listed for the vault. TVL belongs to the vault.'
        : r.name==='Kirby' ? 'kirbyongeo.eth resolves to this address. The leaderboard alias is “'+r.alias+'”.'
        : 'Leaderboard alias “'+r.alias+'”.'+(r.name==='NMTD'?' The avatar is from a same-name profile. Its link to this wallet is unverified.':'');
      row.innerHTML=`<summary class="hl-grid">
        <span class="hl-person">${avatar?`<img src="profiles/${avatar}" width="36" height="36" alt="">`:`<span class="hl-initial" style="background:${color}">${esc(initials)}</span>`}
          <span><b>${esc(r.name)}</b><small>${short(r.address)}</small></span></span>
        <span class="hl-event">${traders?`<b>${esc(market(r))} <span>· ${usd(r.fill.sz*r.fill.px,true)}</span></b><small>${esc(r.fill.dir)} · ${utc(r.fill.time).slice(0,-5)}</small>`:
          `<b>${short(r.leader)}</b><small>Created ${utc(r.created)}</small>`}</span>
        <span class="hl-number"><b>${usd(r[key],true)}</b><i><i style="width:${r[key]/top*100}%"></i></i></span>
        <span class="hl-arrow" aria-hidden="true">›</span></summary>
        <div class="hl-detail">
          <b>${esc(caption(r))}</b>
          <div>${traders?esc(r.fill.dir+' · '+r.fill.sz+' × $'+r.fill.px+' · Fill '+r.fill.tid):esc(r.label)}</div>
          <div>${esc(identity)}</div>
          <div class="hl-address">${contact(r)}</div>
          <div class="hl-links">${sourceLinks(r)} <button data-copy>Copy address</button></div>
          ${canImport?`<button class="os-primary" data-review>Review ${traders?'trader':'leader'} for import</button><div class="hl-review" role="status"></div>`:''}
        </div>`;
      row.querySelector('[data-copy]').onclick=async e=>{
        const button=e.currentTarget;
        try {await navigator.clipboard.writeText(contact(r));button.textContent='Copied ✓';}
        catch {const range=document.createRange();range.selectNodeContents(row.querySelector('.hl-address'));getSelection().removeAllRanges();getSelection().addRange(range);button.textContent='Selected · copy manually';}
      };
      if(canImport) bindReview(row,r);
      board.append(row);
    }
    board.querySelector('[data-order]').onclick=()=>{descending=!descending;draw();board.querySelector('[data-order]').focus({preventScroll:true});};
    board.querySelector('[data-reset]')?.addEventListener('click',()=>{search.value='';draw();search.focus();});
    el.querySelector('.hl-hint').innerHTML=traders ?
      `Selected ${link(hl+'/leaderboard','leaderboard accounts')} ranked by monthly volume across all markets. Each row shows one fill. Aliases are unverified.` :
      `Selected ${link(hl+'/vaults','vaults')} sorted by total value locked. The leader and vault have separate addresses.`;
    if(!paper && !canImport) el.querySelector('.hl-hint').insertAdjacentText('beforeend',user?.role==='owner'?' Add a prospect or lead stage to enable imports.':' Ask a workspace owner to review an import.');
    if(paper) el.querySelector('.hl-hint').innerHTML+=' Open Contacts → Discover in your workspace to review an import.';
  }
  function bindReview(row,r) {
    const btn=row.querySelector('[data-review]'), out=row.querySelector('.hl-review');
    const csv=prospectCsv(r,stage);
    const send=action=>api('/api/contacts/import',{action,csv});
    function fail(e){out.textContent=e.message;btn.disabled=false;}
    btn.onclick=async()=>{
      btn.disabled=true;
      out.textContent='Checking this workspace…';
      try {
        const result=await send('preview');
        if(result.duplicates){out.textContent='This wallet is already in your contacts. No changes made.';return;}
        if(result.count!==1||result.invalid||result.problems.length||result.blocking.length)throw Error('Cannot import this record. Check your workspace stages.');
        out.innerHTML=`<p>Add <b>${esc(display(r))}</b> to <b>${esc(team)}</b> as <b>${esc(stage.replaceAll('_',' '))}</b>? Oslo saves the wallet, source and research note. No activity or outreach is added.</p>
          <button class="os-primary" data-confirm>Save contact</button> <button class="os-link" data-cancel-import>Cancel</button>`;
        out.querySelector('[data-cancel-import]').onclick=()=>{out.replaceChildren();btn.disabled=false;};
        out.querySelector('[data-confirm]').onclick=async()=>{
          out.textContent='Saving…';
          try{
            const result=await send('import');
            out.textContent=result.written?'Saved in Contacts.':'Already saved.';
            if(result.written)await afterSave();
          }catch(e){fail(e);}
        };
      }catch(e){fail(e);}
    };
  }
  selected.forEach(b=>b.onclick=()=>{if(kind!==b.dataset.kind){kind=b.dataset.kind;search.value='';descending=true;draw();}});
  search.oninput=draw;
  draw();
}
