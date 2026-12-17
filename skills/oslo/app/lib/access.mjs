// One isolated deployment and database per team. Supabase Auth proves control
// of an email. Roles come exclusively from this server's membership table.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { WS } from './env.mjs';

const fail = (status,message) => Object.assign(new Error(message),{status});
const emailOf = raw => {
  const s=String(raw||'').trim().toLowerCase();
  if (s.length>254 || !/^[^@\s,<>]+@[^@\s,<>]+\.[^@\s,<>]+$/.test(s)) throw fail(400,'Enter a work email address.');
  return s;
};
export function accessConfig(env=process.env) {
  if (env.OSLO_ACCESS && !['team','local'].includes(env.OSLO_ACCESS)) throw Error('Unknown OSLO_ACCESS mode.');
  if (env.OSLO_ACCESS!=='team') {
    if (!['127.0.0.1','::1','localhost'].includes(env.OSLO_HOST||'127.0.0.1') || env.OSLO_PUBLIC_URL || env.OSLO_OWNER_EMAIL)
      throw Error('Use OSLO_ACCESS=team with sign-in for a shared server.');
    return {shared:false};
  }
  const {SUPABASE_URL:auth,SUPABASE_PUBLISHABLE_KEY:key,OSLO_OWNER_EMAIL:owner,OSLO_PUBLIC_URL:origin,OSLO_AGENT_KEY:agentKey}=env;
  const valid = url => /^https:\/\/[a-z0-9.-]+(:[0-9]+)?$/.test(url||'') && new URL(url).origin===url;
  if(!valid(auth)||!valid(origin)||!key||!owner||!env.DATABASE_URL||env.OSLO_DATA_DIR)
    throw Error('Team access needs a dedicated DATABASE_URL, HTTPS OSLO_PUBLIC_URL, OSLO_OWNER_EMAIL and Supabase URL and publishable key.');
  if (agentKey && (agentKey.length<32 || agentKey===env.OSLO_PROTOCOL_EVENTS_KEY)) throw Error('Use a unique 32+ character agent key.');
  return {shared:true,auth,key,owner:emailOf(owner),origin,agentKey};
}

export async function accessService(db, config, fetchImpl=fetch) {
  const sessions = new Map(), attempts = new Map();
  const {owner,auth,key,agentKey,shared}=config;
  if(shared) {
    await db.exec(`create table if not exists oslo.team_access (
      workspace_id text not null, email text not null, role text not null check(role in ('member','viewer')),
      invited_at timestamptz not null default now(), accepted_at timestamptz, subject text,
      primary key(workspace_id,email));
      revoke all on oslo.team_access from public;
      alter table oslo.team_access enable row level security;
      drop policy if exists oslo_team on oslo.team_access;
      create policy oslo_team on oslo.team_access using (workspace_id=current_setting('oslo.workspace',true))
        with check (workspace_id=current_setting('oslo.workspace',true));`);
  }
  const lookup = async email => email===owner ? {role:'owner',email} : (await db.query(
    `select email,role,subject,accepted_at from oslo.team_access where workspace_id=$1 and email=$2
    and (accepted_at is not null or invited_at > now()-interval '7 days')`,[WS,email])).rows[0];
  function throttle(email,action) {
    const now=Date.now();
    for(const [k,v] of attempts) if(v.end<=now) attempts.delete(k);
    const tick=(k,limit,duration)=>{
      const v=attempts.get(k)||{n:0,end:now+duration};
      if (++v.n>limit) throw fail(429,'Please wait before trying again.');
      attempts.set(k,v);
    };
    tick('*',120,60000);
    tick(action+':'+email,action==='verify'?6:1,action==='verify'?300000:60000);
  }
  async function authPost(path,body) {
    let res;
    try {res=await fetchImpl(auth+'/auth/v1/'+path,{method:'POST',headers:{apikey:key,'content-type':'application/json'},
      body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(10000)});}
    catch {throw fail(503,'Email sign-in is temporarily unavailable.');}
    if(!res.ok) throw fail(res.status===429?429:400,path==='otp'?'Could not send a sign-in code. Check email delivery or try later.':'That code is invalid or expired.');
    return res.json();
  }
  const send = async email => authPost('otp',{email,create_user:true});
  const cookie=req=>(req.headers.cookie||'').split(/;\s*/).find(c=>c.startsWith('__Host-oslo='))?.slice('__Host-oslo='.length);
  const setCookie=(res,id,ttl)=>res.setHeader('Set-Cookie',`__Host-oslo=${id}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${ttl}`);
  async function session(req) {
    if(!shared) return {role:'owner',shared:false};
    const raw=req.headers['x-oslo-agent-key'];
    if(agentKey && raw && Buffer.byteLength(raw)===Buffer.byteLength(agentKey) && timingSafeEqual(Buffer.from(raw),Buffer.from(agentKey)))
      return {role:'owner',agent:true,shared:true};
    const id=cookie(req), s=sessions.get(id);
    if(!s || s.until<=Date.now()){sessions.delete(id);return {shared:true};}
    const m=await lookup(s.email);
    if(!m || (m.role!=='owner' && (!m.accepted_at || s.sub!==m.subject))) {sessions.delete(id);return {shared:true};}
    return {shared:true,role:m.role,email:m.email};
  }
  async function login(action,body,req,res) {
    if(!shared) throw fail(400,'Email sign-in is available in team mode.');
    if(action==='logout'){sessions.delete(cookie(req));setCookie(res,'',0);return {ok:true};}
    const email=emailOf(body.email);
    throttle(email,action);
    const m=await lookup(email);
    if(action==='request'){
      if(m) await send(email);
      return {ok:true};
    }
    if(action!=='verify'||!m||!/^\d{6,10}$/.test(body.code||'')) throw fail(403,'Check your invite and email code.');
    const data=await authPost('verify',{type:'email',email,token:String(body.code)});
    const u=data.user;
    if(!u?.id || !data.access_token || !u.email_confirmed_at || emailOf(u.email)!==email) throw fail(403,'Could not verify this email.');
    if(email!==owner){
      const r=await db.query(`update oslo.team_access set subject=$3,accepted_at=coalesce(accepted_at,now())
        where workspace_id=$1 and email=$2 and (subject=$3 or (subject is null and invited_at>now()-interval '7 days')) returning role`,[WS,email,u.id]);
      if(!r.rows.length) throw fail(403,'Ask the owner for an invitation.');
    }
    for(const [k,s] of sessions) if(s.until<=Date.now()) sessions.delete(k);
    const id=randomBytes(32).toString('hex'), ttl=Math.max(1,Math.min(3600,Number(data.expires_in)||900));
    sessions.delete(cookie(req));
    sessions.set(id,{email,sub:u.id,until:Date.now()+ttl*1000});
    setCookie(res,id,ttl);
    return {ok:true};
  }
  async function team(user,body) {
    if(!shared) return {shared:false};
    if(user.role!=='owner'||user.agent) throw fail(403,'Sign in as the owner to manage invitations.');
    if(body){
      const email=emailOf(body.email);
      if(email===owner) throw fail(400,'The owner already has access.');
      if(body.action==='revoke'){
        await db.query('delete from oslo.team_access where workspace_id=$1 and email=$2',[WS,email]);
        for(const [id,s] of sessions) if(s.email===email) sessions.delete(id);
      } else if(body.action==='invite'&&['member','viewer'].includes(body.role)){
        throttle(email,'request');
        if(await lookup(email)) throw fail(409,'Already invited. Revoke the existing invitation to change the role.');
        // Only add membership if delivery was accepted. A failed send never leaves access behind.
        await send(email);
        await db.query(`insert into oslo.team_access(workspace_id,email,role) values ($1,$2,$3)
          on conflict(workspace_id,email) do update set role=excluded.role,invited_at=now()
          where team_access.accepted_at is null and team_access.invited_at<=now()-interval '7 days'`,[WS,email,body.role]);
      } else throw fail(400,'Choose a member or viewer role.');
    }
    const rows=(await db.query(`select email,role,case when accepted_at is not null then 'Joined'
      when invited_at < now()-interval '7 days' then 'Expired' else 'Invited' end as state
      from oslo.team_access where workspace_id=$1 order by invited_at desc`,[WS])).rows;
    return {shared:true,rows};
  }
  async function assignees() {
    if (!shared) return [];
    const members=await db.query(`select email from oslo.team_access
      where workspace_id=$1 and accepted_at is not null and role='member' order by email`,[WS]);
    return [owner,...members.rows.map(m=>m.email)];
  }
  return {login,session,team,assignees};
}

export function permit(user,method,path,body={}) {
  if(!user.role) throw fail(401,'Sign in to open this workspace.');
  if(user.role==='owner') return;
  if(method==='GET' && !['/api/export','/api/team'].includes(path)) return;
  if(user.role==='member' && path==='/api/person' && ['stage','pic','note','add'].includes(body.action)) return;
  throw fail(403,'Ask the workspace owner to make this change.');
}
