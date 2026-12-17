// Local-only product and membership checks. All identities and delivery responses are synthetic.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openDb } from '../lib/db.mjs';
import { accessConfig, accessService, permit } from '../lib/access.mjs';
import { seedPaper } from '../fixtures/paper.mjs';
import { followUps, outreach, exportWorkspace, restoreWorkspace } from '../lib/workspace-views.mjs';
import { alertsFeed, signalsFeed } from '../lib/guide.mjs';
import { ingestProtocolEvents } from '../lib/first-use.mjs';
import { WS } from '../lib/env.mjs';
const db=await openDb({dir:'memory://'}), fresh=await openDb({dir:'memory://'});
const schema=readFileSync(new URL('../../references/schema.sql',import.meta.url),'utf8');
try {
  for (const d of [db,fresh]) await d.exec(schema);
  const config={}; await seedPaper({db,config});
  // Built-in report pages must stay separate from custom channels that a user can save.
  const {rows:[home]} = await db.query("select value from oslo.settings where workspace_id=$1 and key='home:layout'",[WS]);
  assert.deepEqual(home.value.channels,[], 'fresh demo has no invalid custom channels');
  const all=await outreach(db,{}), users=all.rows.filter(r=>r.user);
  assert.equal(all.total,12);assert.equal(users.length,6);
  const lyra=all.rows.find(r=>r.name==='Lyra Delta');
  assert.match(lyra.wallet,/^evm:/,'outreach opens the trading wallet even when an email exists');
  assert.equal((await followUps(db)).items.find(r=>r.name==='Lyra Delta').activityWallet, lyra.wallet);
  assert.equal((await outreach(fresh,{})).total,0);
  assert.equal(all.rows.find(x=>x.name==='Echo Bay').user,false,'external trade is not a conversion');
  assert.equal(all.rows.find(x=>x.name==='June Tide').value,0,'deposit at home is not external trading volume');
  assert.equal((await signalsFeed(db)).total,4);
  assert.equal((await alertsFeed(db,['first'])).items.length,5);
  const raw={events:[{kind:'trade',customer:'exchange:acct-101',id:'abc01',asset:'ETH',usd:700,at:new Date().toISOString()}]};
  assert.equal((await ingestProtocolEvents(db,raw)).matchedUsers,1);
  assert.equal((await ingestProtocolEvents(db,raw)).written,0);
  const next=await outreach(db,{});
  assert.equal(next.total,13);
  assert.equal(next.rows.filter(x=>x.user).length,7);
  const backup=await exportWorkspace(db,'Test');
  await restoreWorkspace(fresh,JSON.parse(JSON.stringify(backup)));
  assert.equal((await outreach(fresh,{})).total,13);
  assert.deepEqual((await fresh.query("select value from oslo.settings where workspace_id=$1 and key='guide:alerts'",[WS])).rows[0].value,['first','big','quiet','signal']);
  console.log('Passed fictional workspace, activation, duplicate, venue, signal, backup and restore checks.');

  assert.throws(()=>accessConfig({OSLO_HOST:'0.0.0.0'}));
  assert.throws(()=>accessConfig({OSLO_ACCESS:'team'}));
  const configTeam=accessConfig({OSLO_ACCESS:'team',OSLO_PUBLIC_URL:'https://app.example.invalid',
    OSLO_OWNER_EMAIL:'owner@example.invalid',SUPABASE_URL:'https://auth.example.invalid',SUPABASE_PUBLISHABLE_KEY:'mock',
    DATABASE_URL:'postgres://placeholder'});
  const codes=[];
  const a=await accessService(db,configTeam,async(url,opts)=>{
    const {email,token,type}=JSON.parse(opts.body);
    assert.equal(opts.headers.apikey,'mock');
    if(url.endsWith('/otp')){codes.push(email);return Response.json({},{status:email.startsWith('failed')?429:200});}
    assert.equal(type,'email');
    return Response.json({access_token:'mocked',expires_in:3600,user:{id:'sub-'+email,email,email_confirmed_at:new Date().toISOString()}},{status:token==='101010'?200:400});
  });
  const guest={headers:{}};
  const login=async email=>{
    let cookie;
    await a.login('verify',{email,code:'101010'},guest,{setHeader:(k,v)=>{assert.match(v,/HttpOnly; Secure; SameSite=Lax/);cookie=v.split(';')[0];}});
    const req={headers:{cookie}};return {req,user:await a.session(req)};
  };
  await a.login('request',{email:'outsider@example.invalid'},guest,{});
  assert.equal(codes.length,0);
  await assert.rejects(login('outsider@example.invalid'));
  await assert.rejects(a.login('verify',{email:configTeam.owner,code:'999999'},guest,{}));
  const {user:owner}=await login(configTeam.owner);
  assert.equal(owner.role,'owner');
  const invite=(email,role='viewer')=>a.team(owner,{action:'invite',email,role});
  await assert.rejects(invite('failed@example.invalid'));
  assert.equal((await a.team(owner)).rows.length,0,'delivery error grants no membership');
  await invite('reader@example.invalid');
  const viewer=await login('reader@example.invalid');
  assert.equal(viewer.user.role,'viewer');
  assert.throws(()=>permit({},'GET','/api/contacts'));
  permit(viewer.user,'GET','/api/contacts');
  assert.throws(()=>permit(viewer.user,'POST','/api/person',{action:'stage'}));
  assert.throws(()=>permit(viewer.user,'GET','/api/export'));
  await assert.rejects(a.team(viewer.user,{action:'invite',email:'x@example.invalid',role:'member'}));
  await invite('member@example.invalid','member');
  assert.deepEqual(await a.assignees(),[configTeam.owner]);
  const member=await login('member@example.invalid');
  assert.deepEqual(await a.assignees(),[configTeam.owner,'member@example.invalid']);
  permit(member.user,'POST','/api/person',{action:'stage'});
  assert.throws(()=>permit(member.user,'POST','/api/connector'));
  await a.team(owner,{action:'revoke',email:viewer.user.email});
  assert.equal((await a.session(viewer.req)).role,undefined);
  await invite('expired@example.invalid');
  await db.query("update oslo.team_access set invited_at=now()-interval '8 days' where email=$1",['expired@example.invalid']);
  await assert.rejects(login('expired@example.invalid'));
  await a.login('logout',{},member.req,{setHeader:()=>{}});
  assert.equal((await a.session(member.req)).role,undefined);
  console.log('Passed mocked sign-in, email delivery failure, invitation, role, expiry, revocation and logout checks.');
} finally {await db.close();await fresh.close();}
