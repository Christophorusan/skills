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
  if(task==='check') {
    const g=await api('guide');
    const pending=g.chapters.filter(c=>!c.done).map(({id,title,about})=>({id,title,about}));
    if(!status.workspace.saved) pending.unshift({id:'welcome',title:'Complete workspace setup in the browser',about:'Choose a name, product, first event and stages.'});
    return print({url:status.url,storage:status.storage?.kind, pending,workspace:status.workspace,firstEvent:status.firstEvent,counts:status.counts,
      progress:g.done+'/'+g.total,next:pending[0]?.title||'All checks completed'});
  }
  if(!status.workspace.saved)throw Error('Complete workspace setup in the browser first.');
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
  if(!['contacts','events'].includes(task)||!arg) throw Error('Use check, sources, leads, contacts <csv> or events <json>.');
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
  if(!apply) return print({workspace:status.workspace.name,rule,count:events.length,matching:events.filter(e=>e.kind===rule.event).length,
    preview:events.slice(0,5).map(({kind,asset,venue,at})=>({kind,asset,venue,at})),review:hash});
  const key=remote?process.env.OSLO_PROTOCOL_EVENTS_KEY:read(path.join(home,'app','.env')).match(/^OSLO_PROTOCOL_EVENTS_KEY=(.+)$/m)?.[1]?.trim();
  if(!key)throw Error('No protocol key configured.');
  const result=await api('protocol-events',{events},key);
  print({...result,now:(await api('agent')).counts});
}
main().catch(e=>{console.error('Oslo: '+e.message);process.exitCode=1;});
