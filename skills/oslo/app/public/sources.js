// Render the same operations exposed to the agent. No credentials or background provider requests in the browser.
const labels = {
  hyperliquid: ['Hyperliquid', 'Fills and trading volume'],
  ethereum: ['Ethereum', 'ETH balances, ENS and account discovery'],
  solana: ['Solana', 'SOL balances and account ownership'],
  bitcoin: ['Bitcoin', 'Native BTC and transaction counts'],
  defillama: ['DefiLlama', 'Top protocols by TVL'],
  arkham: ['Arkham', 'Entity labels for review'],
  nansen: ['Nansen', 'Wallet labels for review (uses credits)'],
  'events-csv': ['Event CSV', 'Activity from your own protocol'],
  'example-lend': ['Lending template', 'Three synthetic events']
};
const freq = {0:'Paused', 15:'Every 15 minutes', 60:'Hourly', 360:'Every 6 hours', 1440:'Daily'};
const date = d => d ? new Date(d).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}) : 'Never';
export async function connectorPanel({id,api,esc,mark,money,panel,toast,start,switchTo,ws,team}) {
  const root = document.querySelector('#panel');
  const $ = selector => root.querySelector(selector);
  const title = c => esc(labels[c.id]?.[0] || c.name);
  const draw = async id => {
    const all = await api('/api/connectors');
    const c = all.find(x=>x.id===id);
    if (!c) {
      panel(`<h3>Connectors</h3><p class="muted">Choose a source to preview. Imports go into <b>${esc(team)}</b>. Refresh is off until you choose a schedule.</p>
        ${[...all].sort((a,b)=>Number(a.id==='example-lend')-Number(b.id==='example-lend')).map(x=>{
          const state = x.busy ? 'Syncing' : !x.available ? 'Key needed' : x.run?.error ? 'Needs review' : x.refresh?.minutes ? freq[x.refresh.minutes] : x.refresh ? 'Paused' : x.id==='example-lend' ? 'Sample' : x.run ? 'Imported' : 'Preview';
          return `<button class="source-item" data-id="${esc(x.id)}">${mark(x.id,34)}
          <span><b>${title(x)}</b><small>${esc(labels[x.id]?.[1] || x.kind)}</small></span>
          <span class="state ${x.run?.error?'bad':x.refresh?.minutes?'ok':''}">${state} ›</span></button>`;
        }).join('')}`);
      root.querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>draw(b.dataset.id).catch(e=>toast(e.message)));
      return;
    }
    const saved = c.refresh, file = id === 'events-csv', sample = id === 'example-lend', catalogue = id==='defillama';
    const teamOnly = !sample && ws !== 'team';
    const old = saved?.query.input || '';
    const snap = catalogue ? await api('/api/protocols') : null;
    const action = (action, input, days) => api('/api/connector',{id, action, input, days});
    const status = `<div class="syncbox"><div>Last success <b>${date(c.run?.last_success)}</b></div>
      ${c.run?.error ? `<p class="bad">${date(c.run.last_error)} · ${esc(c.run.error)}. Check the last saved data before using it.</p>` : ''}
      ${saved ? `<div>Next refresh <b>${saved.next ? date(saved.next) : 'Paused'}</b></div>
        <small>${old==='__discover__'?esc(c.discoverLabel || 'Largest accounts'):catalogue?esc(old || 'All categories'):old.split('\n').length+' address(es)'}${saved.query.days?' · '+saved.query.days+' days':''} · Requires the Oslo server</small>
        <div class="controls"><select class="ws" id="period" aria-label="Refresh frequency">${c.periods.filter(Boolean).map(n=>`<option value="${n}" ${(saved.minutes||60)===n?'selected':''}>${freq[n]}</option>`).join('')}</select>
        <button class="btn" id="enable" ${!c.available?'disabled':''}>${saved.minutes?'Update':'Enable'}</button>
        ${saved.minutes?'<button class="btn" id="pause">Pause</button>':''}</div>
        <button class="link" id="sync" ${!c.available?'disabled':''}>Sync saved query now</button>` : '<small>Automatic refresh is off.</small>'}
    </div>`;
    panel(`<button class="link" id="back">← Connectors</button>
      <h3 class="source-name source-title">${mark(id,35)}${title(c)}</h3>
      <p>${sample?'Fictional deposits and borrows from sample.json. You can explore the separate lending demo in the workspace menu.':esc(c.coverage)}</p>
      ${!sample?`<div class="muted fine">${esc(c.access)} · ${esc(c.cost)}</div>`:''}
      ${teamOnly?`<div class="syncbox">The examples use synthetic data. Switch to <b>${esc(team)}</b> to preview and import real data.<p><button class="btn primary" id="switch">Open ${esc(team)} →</button></p></div>`:''}
      ${!c.available?`<p class="bad">Access needed. Set ${esc(c.missing.join(', '))} in app/.env and restart Oslo. Keep your key out of chat.</p>`:''}
      ${!teamOnly&&!sample&&!file?status:''}
      ${!teamOnly&&c.available?`<form id="query">
        ${sample?'':catalogue?`<label>Category (optional)<input id="input" placeholder="Lending, Dexs, Derivatives…" value="${esc(old)}"></label>`:
        `<label>${file?'Paste events or choose a CSV file':'Public addresses · up to 20'}<textarea class="code" id="input" spellcheck="false" placeholder="${file?'wallet,venue,kind,asset,usd,at':esc(c.input || '0x addresses, one per line')}">${esc(old==='__discover__'?'':old)}</textarea></label>`}
        ${file?'<input type="file" accept=".csv,text/csv" aria-label="Choose events CSV" id="file">':''}
        ${id==='hyperliquid'?`<label class="window">Days to check <input type="number" min="1" max="3650" value="${saved?.query.days || 180}" id="days"></label>`:''}
        <div class="controls"><button class="btn primary" type="submit">Preview</button>
        ${c.discover&&!catalogue?`<button class="btn" id="discover" type="button">${esc(c.discoverLabel || 'Discover largest accounts')}</button>`:''}</div>
        ${id==='solana'?'<p class="muted fine">Discovery depends on your RPC provider. You can always paste addresses.</p>':''}
        ${id==='arkham'?'<p class="muted fine">Discovery checks up to five fills per request using your Arkham credits. Import saves wallet candidates and labels for review. Use Hyperliquid fills to check each wallet’s trading history.</p>':''}
        ${catalogue?'<p class="muted fine">A catalogue ranks protocols. Connect their events to find active wallets.</p>':''}
      </form>`:''}
      <div id="result" aria-live="polite"></div>
      ${snap ? `<details class="saved"><summary>Saved snapshot · ${esc(snap.scope)}</summary>${snap.items.map(x=>`<div class="ev source-name">${mark(x.name)}<b>${esc(x.name)}</b><span>${money(x.tvl)}</span></div>`).join('')}</details>`:''}`);
    $('#back').onclick=()=>draw().catch(e=>toast(e.message));
    if ($('#switch')) $('#switch').onclick=async()=>{await switchTo('team');await connectorPanel({id,api,esc,mark,money,panel,toast,start,switchTo,ws:'team',team});};
    const output = $('#result');
    const warnings = list => (list||[]).map(x=>`<p class="bad">${esc(x)}</p>`).join('');
    let version=0;
    function invalidate() { version++; output.replaceChildren(); }
    const run = async (fn, progress) => {
      const current=++version;
      const buttons=[...root.querySelectorAll('#query button,.syncbox button:not(#switch),#import')].filter(b=>!b.disabled);
      buttons.forEach(b=>b.disabled=true);
      output.innerHTML=`<p class="muted">${progress}…</p>`;
      try { await fn(()=>current===version&&output.isConnected); }
      catch(e) { if(current===version) output.innerHTML=`<p class="bad">${esc(e.message)}</p>`; }
      finally { buttons.forEach(b=>b.disabled=false); }
    };
    const refresh=async (current,message,issues=[])=>{
      await start();
      if(!current())return;
      await draw(id);
      $('#result').innerHTML=`<p class="ok">${esc(message)}</p>${warnings(issues)}`;
      toast(message);
    };
    const schedule=minutes=>run(async current=>{
      await api('/api/connector',{id,action:'schedule',minutes});
      await refresh(current,minutes?'Refresh enabled · '+freq[minutes]:'Refresh paused');
    },'Saving schedule');
    if($('#enable')) $('#enable').onclick=()=>schedule(Number($('#period').value));
    if($('#pause')) $('#pause').onclick=()=>schedule(0);
    const save = (operation,input,days)=>run(async current=>{
      const r=await action(operation,input,days);
      const message=r.success===false?'No updates. Check the source.':`${r.written} ${catalogue?'protocols saved':file||id==='hyperliquid'?'new events':'wallets updated'}${r.skipped?' · '+r.skipped+' already imported':''}`;
      await refresh(current,message,r.warnings||r.problems);
    },'Syncing');
    if($('#sync')) $('#sync').onclick=()=>save('sync');
    if(!$('#query'))return;
    $('#query').oninput=invalidate;
    if(file) $('#file').onchange=async e=>{const f=e.target.files[0];if(f){invalidate();$('#input').value=await f.text();}};
    const preview=discover=>run(async current=>{
      const input=discover?'__discover__':$('#input')?.value||'',days=Number($('#days')?.value)||undefined;
      const r=await action(discover?'discover':'preview',input,days);
      if(!current())return;
      const items=file?r.sample.map(x=>({title:x.kind+' on '+x.venue,lines:[x.wallet_id,date(x.at)+' · '+money(x.usd)]})):r.items;
      const count=r.count??items.length;
      output.innerHTML=`<h4>Preview · ${count} ${file?'events':'results'}</h4>
        <div class="muted fine">${esc(r.scope)}${count>5?' · Showing first 5':''}</div>
        ${items.slice(0,5).map(x=>`<div class="stand"><b class="source-name">${catalogue?mark(x.name,20):''}${esc(x.title)}</b>
          ${x.address&&x.address!==x.title?`<small>${esc(x.address)}</small>`:''}
          ${x.lines.map(t=>`<div class="fine">${esc(t)}</div>`).join('')}
          ${(x.flags||[]).map(f=>`<span class="state bad">${esc(f)}</span>`).join(' ')}
          ${x.link&&/^https:\/\//.test(x.link)?`<a href="${esc(x.link)}" rel="noopener noreferrer" target="_blank">Source ↗</a>`:''}</div>`).join('')}
        ${warnings(r.warnings||r.problems)}
        ${!count?'<p>No results to import.</p>':sample?'':`<p class="fine muted">${file?'Only valid rows will be imported.':'Import checks the source again. Changing the saved query pauses its schedule.'}</p><button class="btn primary" id="import">Import ${count} ${catalogue?'protocols':file?'events':'accounts'}</button>`}`;
      const submit=output.querySelector('#import');
      if(submit)submit.onclick=()=>save('import',input,days);
    },'Loading preview');
    $('#query').onsubmit=e=>{e.preventDefault();preview(false);};
    if($('#discover'))$('#discover').onclick=()=>preview(true);
  };
  await draw(id);
}
