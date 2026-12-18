#!/usr/bin/env node
// Always target the installed app. With no --apply, no contact or event is imported.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { walletId, customerId } from '../app/lib/people.mjs';
const [task='check',arg,out]=process.argv.slice(2);
const get=key=>process.argv.includes(key)?process.argv[process.argv.indexOf(key)+1]:null;
const here=fileURLToPath(new URL('..',import.meta.url));
const home=get('--dir')||process.env.OSLO_CRYPTO_HOME||(fs.existsSync(path.join(here,'.oslo.pid'))?here:path.join(os.homedir(),'Oslo-Crypto'));
const read=p=>fs.readFileSync(p,'utf8');
const print=obj=>console.log(JSON.stringify(obj,null,2));
const cell=s=>'"'+String(s).replace(/[\r\n]/g,' ').replace(/^[=+\-@]/,"'$&").replaceAll('"','""')+'"';
async function main(){
  const remote=process.env.OSLO_TEAM_URL;
  if (remote && (!/^https:\/\//.test(remote) || new URL(remote).origin!==remote || !process.env.OSLO_AGENT_KEY))
    throw Error('Set the approved HTTPS OSLO_TEAM_URL origin and its OSLO_AGENT_KEY locally.');
  const base=remote||'http://127.0.0.1:'+JSON.parse(read(path.join(home,'.oslo.pid'))).port;
  const headers={'x-oslo-workspace':'team','content-type':'application/json','x-oslo-agent':get('--agent')||'Oslo CLI'};
  if(remote) headers['x-oslo-agent-key']=process.env.OSLO_AGENT_KEY;
  async function api(route,body,token){
    const response=await fetch(base+'/api/'+route,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(30000),
      headers:token?{'x-oslo-workspace':'team','content-type':'application/json',authorization:'Bearer '+token}:headers,
      body:body?JSON.stringify(body):undefined});
    const result=await response.json();
    if(!response.ok) throw Error(result.error||'Request failed.');
    return result;
  }
  const status=await api('agent');
  if(status.workspace?.id!=='team'||!status.oslo||status.simulated)throw Error('Could not verify the team workspace.');
  if(task==='focus') return print(await api('focus',{page:arg}));
  if(task==='init'){
    if(remote || status.workspace.saved) throw Error('Initialize only an empty local workspace.');
    const {name,kind,activation,website,goal,ideal}=JSON.parse(read(arg));
    if(!name || !kind || !activation)throw Error('Confirm name, kind and activation first.');
    const prefs=await api('home');
    if(prefs?.setup)throw Error('Workspace already configured.');
    await api('home',{prefs:{...(prefs||{zone:'UTC',widgets:['next','contacts','arrivals'],channels:[]}),
      setup:{sector:'crypto',track:'wallets',name,kind,activation,website,goal,ideal}}});
    await api('focus',{page:'guide'});
    const saved=await api('agent');
    return print({workspace:saved.workspace,firstEvent:saved.firstEvent,next:'Run check and agree on data sources.'});
  }
  if(task==='check') {
    const g=await api('guide');
    // Each pending step says exactly how an agent finishes it, so nobody has to read the server code.
    const how={backend:'Run this check with --agent "<your name>".',contacts:'node scripts/handoff.mjs contacts <file.csv>, show the preview, then rerun with --apply <review>.',
      organize:'node scripts/handoff.mjs organize to see suggestions, then priority <factors> and group <field[:value]> "<name>" once the user picks.',
      connectors:'node scripts/handoff.mjs events <file.json> with real events from the protocol, or connect a live feed as described in references/indexers.md.',
      triggers:'node scripts/handoff.mjs alerts <ids> after the user chooses. Options: '+'first, quiet, big, added, signal.',
      yours:'node scripts/handoff.mjs finish once the user is happy with Home and channels.'};
    const pending=g.chapters.filter(c=>!c.done).map(({id,title,about})=>({id,title,about,how:how[id]}));
    if(!status.workspace.saved) pending.unshift({id:'welcome',title:'Confirm the workspace with your agent',how:'Agree on name, kind and activation, then run node scripts/handoff.mjs init <approved.json>.'});
    return print({url:status.url,storage:status.workspace.storage?.kind, pending,workspace:status.workspace,firstEvent:status.firstEvent,counts:status.counts,
      progress:g.done+'/'+g.total,next:pending[0]?.title||'All checks completed'});
  }
  if(!status.workspace.saved)throw Error('Confirm your setup and run init first.');
  if(task==='sources') return print((await api('connectors')).filter(x=>x.id!=='example-lend').map(x=>({id:x.id,available:x.available,needs:x.missing,lastSync:x.run?.last_success||null,error:x.run?.error||null})));
  if(task==='leads'){
    if(!arg||!out||out.startsWith('--')) throw Error('Use leads Derivatives <new.csv> to prepare an organization shortlist.');
    const d=await api('connector',{id:'defillama',action:'preview',input:arg});
    const rows=(d.items||[]).filter(r=>/^[a-z0-9_-]{1,100}$/i.test(r.id)).slice(0,5);
    if(!rows.length) throw Error('No matches. Check the category and try again.');
    const csv=['name,company,customer id,source,stage,tags,notes',...rows.map(p=>[p.name,p.name,'defillama:'+p.id,
      'defillama','prospect','research','UNVERIFIED · '+p.lines.join(' · ')+' · '+p.link+' · '+d.scope].map(cell).join(','))].join('\n');
    fs.writeFileSync(out,csv,{mode:0o600,flag:'wx'});
    return print({scope:d.scope,organizations:rows.map(r=>r.name),file:out,imported:0});
  }
  // Setup steps 3, 5 and 6. Each one changes only settings, never contacts or events.
  if(task==='organize'){ const o=await api('organize'); return print({factors:o.factors,priority:o.priority,saved:o.groups,suggestions:o.suggestions,
    next:'Ask the user which 1 to 3 factors matter and which groups to keep. Then: priority spent,recent and group tag:kol "KOLs".'}); }
  if(task==='priority'){ if(!arg) throw Error('Use priority <1 to 3 of: spent, recent, often, elsewhere, reach, source>.');
    await api('organize',{action:'priority',factors:arg.split(','),source:get('--source')}); return print({saved:arg.split(','),progress:(await api('guide')).done+'/6'}); }
  if(task==='group'){ if(!arg||!out||out.startsWith('--')) throw Error('Use group <field[:value]> "<name>". Fields: source, tag, stage, noowner, owner, company, unreachable.');
    const [field,...v]=arg.split(':'); const r=await api('organize',{action:'addGroup',group:{field,value:v.join(':')||null,name:out}}); return print({saved:out,id:r.id,progress:(await api('guide')).done+'/6'}); }
  if(task==='alerts'){ if(!arg) throw Error('Use alerts <ids>, for example alerts first,quiet. Options: first, quiet, big, added, signal.');
    await api('alerts',{on:arg.split(',')}); return print({on:arg.split(','),progress:(await api('guide')).done+'/6'}); }
  if(task==='finish'){ await api('guide',{action:'finish'}); return print({finished:true,progress:(await api('guide')).done+'/6'}); }
  if(!['contacts','events'].includes(task)||!arg) throw Error('Use check, sources, leads, contacts <csv>, events <json>, organize, priority, group, alerts or finish.');
  const raw=read(arg);
  const bind=JSON.stringify([task,base,status.workspace.name,status.firstEvent,status.workspace.stages,raw]);
  const hash=createHash('sha256').update(bind).digest('hex').slice(0,16);
  const apply=get('--apply');
  if(process.argv.includes('--apply')&&apply!==hash)throw Error('Preview changed. Review this file and workspace again.');
  if(task==='contacts'){
    const preview=await api('contacts/import',{action:'preview',csv:raw});
    if(!apply) return print({...preview,canImport:!preview.blocking.length,warnings:preview.problems,review:hash});
    // Same rule as the preview: blocking problems stop the import, warnings were shown and reviewed with this hash.
    if(preview.blocking.length)throw Error('Fix the blocking rows and preview again: '+preview.blocking[0]);
    const {written,duplicates,optOuts,optedOut}=await api('contacts/import',{action:'import',csv:raw});
    // optedOut: new contacts saved as do not contact. optOuts: existing contacts this file opted out.
    return print({written,duplicates,doNotContact:optedOut+optOuts,optedOutNew:optedOut,optedOutExisting:optOuts,now:(await api('agent')).counts});
  }
  const {events}=JSON.parse(raw), rule=status.firstEvent;
  if(!rule?.active || !Array.isArray(events) || !events.length || events.length>100)throw Error('Use an active rule with 1–100 events.');
  const ids=new Set();
  for (const e of events) {
    const validId=typeof e.id==='string'&&e.id.trim()&&e.id.length<=200&&!ids.has(e.id.trim());
    const entity=e.wallet ? typeof e.wallet==='string'&&!e.wallet.includes(':')&&walletId(e.wallet) : customerId({id:e.customer,email:e.email,phone:e.phone});
    const amount=e.usd??e.amount;
    if(!validId||!entity||e.venue!==rule.source||!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(e.kind||'')||
        typeof e.at!=='string'||!Number.isFinite(Date.parse(e.at))||Date.parse(e.at)>Date.now()+60000||
        (amount!=null&&(!Number.isFinite(amount)||amount<0)))throw Error('Check event '+(ids.size+1)+' for a unique ID, identity, venue, kind, amount and original timestamp.');
    ids.add(e.id.trim());
  }
  const since=Date.parse(rule.since||0), early=events.filter(e=>e.kind===rule.event&&Date.parse(e.at)<since).length;
  if(!apply) return print({workspace:status.workspace.name,rule,count:events.length,matching:events.filter(e=>e.kind===rule.event).length,
    ...(early?{history:early,note:early+' matching event(s) are from before the rule started ('+rule.since+'). They are saved as history: they mark returning users but raise no alert.'}:{}),
    preview:events.slice(0,5).map(({kind,asset,venue,at})=>({kind,asset,venue,at})),review:hash});
  const key=remote?process.env.OSLO_PROTOCOL_EVENTS_KEY:read(path.join(home,'app','.env')).match(/^OSLO_PROTOCOL_EVENTS_KEY=(.+)$/m)?.[1]?.trim();
  if(!key)throw Error('No protocol key configured.');
  const result=await api('protocol-events',{events},key);
  print({...result,now:(await api('agent')).counts});
}
main().catch(e=>{console.error('Oslo: '+e.message);process.exitCode=1;});
