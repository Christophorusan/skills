// Browser only receives an HTTP-only session cookie after server-side verification.
export async function signIn(api) {
  const dlg=document.createElement('dialog');
  dlg.className='os-welcome os-login';
  dlg.setAttribute('aria-labelledby','signin-title');
  document.body.append(dlg);
  dlg.oncancel=e=>e.preventDefault();
  dlg.showModal();
  function paint(code=false,email='') {
    dlg.innerHTML=`<form class="os-intake os-wizard">
      <div class="os-w-top"><strong>Oslo</strong><span class="os-label">Team workspace</span></div>
      <h2 id="signin-title">${code?'Check your email':'Sign in to Oslo'}</h2>
      <p>${code?'If you have access, enter the code sent to your work email.':'Use the email your team invited. We’ll send a one-time code to sign in or create your account.'}</p>
      <label class="os-name">Work email<input type="email" name="email" autocomplete="email" required placeholder="you@company.com"></label>
      ${code?'<label class="os-name">Email code<input name="code" inputmode="numeric" pattern="[0-9]{6,10}" autocomplete="one-time-code" required></label>':''}
      <div role="alert"></div>
      <div class="os-bottom"><button type="button" data-toggle>${code?'Change email':'Already have a code?'}</button>
      <button type="submit">${code?'Sign in':'Send a code'}</button></div></form>`;
    const f=dlg.querySelector('form');
    f.elements.email.value=email;
    const submit=f.querySelector('[type=submit]'), toggle=f.querySelector('[data-toggle]');
    toggle.onclick=()=>paint(!code,f.elements.email.value);
    (code&&email?f.elements.code:f.elements.email).focus();
    f.onsubmit=async e=>{
      e.preventDefault();submit.disabled=toggle.disabled=true;
      try {
        await api('/api/login',{action:code?'verify':'request',email:f.elements.email.value,code:f.elements.code?.value});
        if(code) location.reload(); else paint(true,f.elements.email.value);
      }catch(error){f.querySelector('[role=alert]').textContent=error.message;submit.disabled=toggle.disabled=false;}
    };
  }
  paint();
}

export async function teamPanel({api,panel,user,esc,toast,cloud}) {
  if(!user.shared) {
    panel(`<h3>Invite teammates</h3>
      <p>You're using a private workspace on this computer. To invite teammates, your owner needs to set up a shared server.</p>
      <div class="os-tile"><b>1. Choose storage</b><p>Use a dedicated Postgres database on Supabase or AWS RDS. Keep a backup of the local workspace.</p>
      <b>2. Enable email sign-in</b><p>Configure Supabase Auth, email delivery and a private HTTPS address. Test with a second account.</p>
      <b>3. Invite your team</b><p>Members can manage contacts. Viewers can read. Only the owner manages access and data sources.</p></div>
      <button class="btn primary" data-cloud>Get setup instructions for my agent</button>`);
    document.querySelector('[data-cloud]').onclick=cloud;
    return;
  }
  const owner=user.role==='owner', list=owner?await api('/api/team'):null;
  panel(`<h3>Team & access</h3><p>${esc(user.email)} · ${esc(user.role)}</p>
    ${owner?`<form class="os-invite"><label>Work email<input required name="email" type="email" placeholder="teammate@company.com"></label>
      <label>Access<select name="access"><option value="viewer">Viewer · read only</option><option value="member">Member · manage contacts</option></select></label>
      <p>Invitations expire in 7 days. Your teammate can request a fresh code at this workspace address.</p>
      <button type="submit" class="btn primary">Send email invitation</button></form>
      ${list.rows.map(r=>`<div class="os-teammate"><span>${esc(r.email)}<small>${esc(r.role)} · ${esc(r.state)}</small></span><button class="btn" data-revoke="${esc(r.email)}">Revoke</button></div>`).join('')}`:'<p>Ask your workspace owner to manage invitations.</p>'}
    <p><button class="btn" data-logout>Sign out</button></p>`);
  const change=async(body,node)=>{
    node.disabled=true;
    try{
      await api('/api/team',body);
      await teamPanel({api,panel,user,esc,toast,cloud});
      toast(body.action==='invite'?'Invitation requested':'Access revoked');
    }catch(error){node.disabled=false;toast(error.message);}
  };
  const f=document.querySelector('.os-invite');
  if(f) f.onsubmit=e=>{e.preventDefault();change({action:'invite',email:f.elements.email.value,role:f.elements.access.value},e.submitter);};
  document.querySelectorAll('[data-revoke]').forEach(b=>b.onclick=()=>{
    if(confirm('Remove workspace access for '+b.dataset.revoke+'?')) change({action:'revoke',email:b.dataset.revoke},b);
  });
  document.querySelector('[data-logout]').onclick=async()=>{await api('/api/login',{action:'logout'});location.reload();};
}
