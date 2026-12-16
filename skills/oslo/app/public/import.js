// A selected CSV stays in memory until the drawer is closed. The public article
// never imports this module. Only send files to the local team workspace.
export function showImport({panel, api, esc, showSources, done, team}, contactsOnly=false) {
  if (!contactsOnly) {
    panel(`<h3>Import data</h3><p class="muted">Choose a spreadsheet to preview in ${esc(team)}.</p>
      <button class="source-item" data-csv="contacts"><span><b>Contacts</b><small>Names, emails, phones, handles, wallets, tags and owners</small></span>›</button>
      <button class="source-item" data-csv="events"><span><b>Protocol activity</b><small>Past orders, signups, deposits, trades or other events</small></span>›</button>
      <p class="muted">Import past activity before enabling alerts so returning wallets are recognized.</p>`);
    document.querySelector('[data-csv=contacts]').onclick=()=>showImport({panel,api,esc,showSources,done,team},true);
    document.querySelector('[data-csv=events]').onclick=()=>showSources('events-csv');
    return;
  }
  const template = 'name,email,phone,x,telegram,wallet,tags,stage,pic,notes\r\n';
  panel(`<h3>Import contacts</h3><p class="muted">Export a spreadsheet as CSV. Include at least one of Name, Email, Phone, X, Telegram or Wallet. Use one row per person. Emails and phones become their ID, so orders and signups find them later.</p>
    <a class="link" href="data:text/csv;charset=utf-8,${encodeURIComponent(template)}" download="oslo-contacts.csv">Download CSV template ↓</a>
    <form id="os-upload"><label>Choose a CSV for ${esc(team)}<input type="file" accept=".csv,text/csv" required></label>
    <button class="btn primary" type="submit">Preview contacts</button>
    <div aria-live="polite" data-report></div></form>`);
  const form=document.querySelector('#os-upload'), input=form.querySelector('input'), out=form.querySelector('[data-report]');
  const lock=v=>form.querySelectorAll('input,button').forEach(b=>b.disabled=v);
  const error=e=>{ out.innerHTML=`<p class="bad">${esc(e.message)}</p>`; };
  input.onchange=()=>out.replaceChildren();
  form.onsubmit=async event=>{
    event.preventDefault();
    lock(true);
    out.textContent='Checking columns…';
    try {
      const file=input.files[0];
      if (file.size>1500000) throw new Error('Split this CSV into files below 1.5 MB.');
      const csv=await file.text();
      if (!form.isConnected) return;
      const r=await api('/api/contacts/import',{action:'preview',csv});
      if (!form.isConnected) return;
      out.innerHTML=`<h4>${r.count} new · ${r.duplicates} duplicates · ${r.invalid} skipped</h4>
        <p class="muted">${r.matched.length?'Matched '+esc(r.matched.join(', ')):''}
        ${r.unused.length?'<br>Ignored '+esc(r.unused.join(', ')):''}</p>
        ${r.problems.map(p=>`<p class="bad">${esc(p)}</p>`).join('')}
        ${r.count?`<b>Preview · ${r.preview.length} of ${r.count}</b>
          ${r.preview.map(p=>`<div class="os-example"><strong>${esc(p.name||p.email||p.telegram||p.x||p.wallets[0])}</strong>
            <small>${esc([p.email,p.phone,p.x&&'@'+p.x,p.telegram,...p.wallets.filter(w=>!/^(email|phone):/.test(w)),p.stage||'prospect',p.pic,...p.tags].filter(Boolean).join(' · '))}</small></div>`).join('')}
          <p class="muted">Existing contacts stay unchanged. Nothing has been saved yet.</p>
          <button class="btn primary" type="button" data-commit>Import ${r.count} contact${r.count===1?'':'s'}</button>`:'No new contacts to import.'}`;
      const commit=out.querySelector('[data-commit]');
      if (commit) commit.onclick=async()=>{
        lock(true);
        try {
          const result=await api('/api/contacts/import',{action:'import',csv});
          if (form.isConnected) await done(result.written);
        } catch (e) { error(e); }
        finally { lock(false); }
      };
    } catch(e) {error(e);}
    finally { lock(false); }
  };
}
