// Offline provider tests. Fake time exercises a full scheduler restart without sleeping.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDb } from '../lib/db.mjs';
import { connectorService } from '../lib/connectors/service.mjs';
import * as template from '../lib/connectors/_template/connector.mjs';
import { resolvePeople } from '../lib/people.mjs';
import { loadFacts, evaluate } from '../lib/goals.mjs';
import { loadConfig } from '../lib/config.mjs';
import { data as health } from '../widgets/data-health/data.mjs';

const db = await openDb({dir:'memory://'});
const key = process.env.ARKHAM_API_KEY;
delete process.env.ARKHAM_API_KEY;
delete process.env.EXAMPLE_LEND_API_KEY;
delete process.env.SOLANA_RPC_URL;
let checks=0;
function check(condition,message){assert.ok(condition,message); checks++; console.log('ok   '+message);}
const one = async(sql) => (await db.query(sql)).rows[0];
const A='0x'+'a'.repeat(40), B='0x'+'b'.repeat(40);
const S='So11111111111111111111111111111111111111112', BTC='1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa';
const response = (data,status=200)=>({ok:status===200,status,json:async()=>data});
let clock=Date.now(), calls=0, fail=false, amount=5, solDown=false;
const fetchImpl = async(url,opts)=>{
  calls++;
  if(fail||url.endsWith(B))return response({},503);
  const body=JSON.parse(opts.body||'{}');
  if(url.includes('blockscout')) {
    const addr={hash:A,coin_balance:String(amount)+'0'.repeat(18),exchange_rate:'2000',is_contract:true,ens_domain_name:'demo.eth',public_tags:[{label:'Treasury'}]};
    return response(url.endsWith('addresses')?{items:[addr]}:addr);
  }
  if(url.includes('solana.com')) {
    if(body.method==='getLargestAccounts')return response(solDown?{error:{message:'Method unavailable'}}:{result:{value:[{address:S}]}});
    return response({result:{value:{owner:'different',lamports:3500000000}}});
  }
  if(url.includes('mempool'))return response({chain_stats:{funded_txo_sum:500000000,spent_txo_sum:100000000,tx_count:8},mempool_stats:{funded_txo_sum:0,spent_txo_sum:10000000}});
  if(url.includes('llama.fi'))return response([
    {name:'Exchange',slug:'ex',tvl:9999,category:'CEX'},
    {name:'Swap',slug:'swap',tvl:2200,category:'Dexs',chains:['Ethereum']},
    {name:'Supply',slug:'lend',tvl:3200,category:'Lending',chains:['Solana']}
  ]);
  if(url.includes('arkm.com')){
    assert.equal(opts.headers['API-Key'],'local-test-only');
    if (url.includes('/hypercore/trades?')) {
      assert.equal(new URL(url).searchParams.get('limit'), '5');
      const trader = { arkhamEntity: { name: 'Example trader', type: 'individual' } };
      return response({ trades: [
        { userAddress: A, coin: '@107', value: 7500, time: new Date(clock).toISOString(), trader },
        { userAddress: A, coin: 'BTC', value: 1000, time: new Date(clock).toISOString(), trader }
      ] });
    }
    return response({arkhamEntity:{name:'An Exchange',type:'cex'}});
  }
  if(url.includes('hyperliquid'))return response([{time:Date.now()-3600000,coin:'HYPE',px:'12',sz:'20',tid:12,hash:'h'}]);
  throw Error('Unexpected request');
};
try {
  await db.exec(fs.readFileSync(new URL('../../references/schema.sql',import.meta.url),'utf8'));
  const service=()=>connectorService({db,demo:false},{fetchImpl,clock:()=>clock});
  let hub=service();
  const go=(id,input,action='preview')=>hub.execute({id,input,action});
  const eth=()=>hub.describe().then(xs=>xs.find(c=>c.id==='ethereum'));
  const schedule=minutes=>hub.execute({id:'ethereum',minutes,action:'schedule'});
  const balance=async()=>Number((await one("select amount from oslo.holdings where asset='ETH'")).amount);
  const pre=await go('ethereum',A);
  check(pre.items[0].holdings[0][2]===10000 && pre.items[0].label==='demo.eth','ETH denominated in wei converts to ETH and USD, with ENS');
  check(pre.items[0].flags.includes('contract') && pre.items[0].flags.includes('treasury'),'contract and treasury flags retained');
  check((await go('ethereum','','discover')).items[0].address===A,'largest ETH accounts preview');
  check((await go('ethereum','bad')).warnings.length===1,'invalid input is reported');
  check((await one('select count(*)::int n from oslo.wallets')).n===0,'previews never write wallets');
  await assert.rejects(schedule(15),/Import/);
  await assert.rejects(go('toString',A),/Unknown/);
  await assert.rejects(go('bitcoin','','discover'),/unavailable/);
  await assert.rejects(go('ethereum',Array.from({length:21},(_,i)=>i).join(' ')),/20 addresses/);
  const first=await go('ethereum',A,'import');
  check(first.success && await balance()===5 && (await eth()).refresh.minutes===0,'first import starts paused');
  const previous=calls;
  await hub.tick();
  check(previous===calls,'no provider reads while paused');
  await schedule(15);
  hub=service();
  check((await eth()).refresh.next===new Date(clock+900000).toISOString(),'schedule persisted across service restart');
  await hub.tick();
  check(calls===previous,'no early refresh');
  clock+=900001;amount=7;
  await Promise.all([hub.tick(), hub.tick()]);
  check(await balance()===7 && calls===previous+1,'one due run updates existing wallet, no overlapping runs');
  const good=(await eth()).run.last_success;
  clock+=900001;fail=true;
  await hub.tick();
  check(await balance()===7 && +(await eth()).run.last_success===+good && (await eth()).run.error.includes('503'),'refresh failure keeps last success and balance');
  check((await health(db)).health.some(x=>x.source==='ethereum'&&!x.ok),'health widget surfaces failed connector');
  fail=false;
  await schedule(0);
  hub=service();clock+=900001;amount=9;
  await hub.tick();
  check(await balance()===7 && !(await eth()).refresh.next,'pause survives restart');
  await hub.execute({id:'ethereum',action:'sync'});
  check(await balance()===9 && !(await eth()).run.error,'manual sync recovers while paused');
  await schedule(60);
  const partial=await go('ethereum',A+' '+B,'import');
  check(partial.written===1 && partial.warnings.length===1 && !(await eth()).refresh.minutes,'partial import shows errors and pauses changed schedule');
  const sol=await go('solana','','discover');
  check(sol.items[0].holdings[0][1]===3.5 && sol.items[0].flags.includes('program-owned'),'SOL discovery converts lamports and flags program-owned accounts');
  await go('solana',S,'import');
  solDown=true;
  check((await go('solana','','discover')).warnings[0].includes('SOLANA_RPC_URL'),'unsupported SOL discovery explains fallback');
  const sat=await go('bitcoin',BTC);
  check(sat.items[0].holdings[0][1]===3.9,'native Bitcoin balance includes unconfirmed changes');
  await go('bitcoin',BTC,'import');
  const [person]=await resolvePeople(db,[{wallet:'bitcoin:'+BTC}]);
  check(person.holdingsUsd===null,'missing USD prices stay unknown');
  const hl=await go('hyperliquid',A);
  check(hl.items[0].fills===1 && hl.items[0].volume30===240,'shared API normalizes and deduplicates Hyperliquid fills');
  check((await go('hyperliquid',A,'import')).written===1 && (await go('hyperliquid',A,'import')).written===0,'shared API repeat import adds no duplicate fills');
  const cfg=loadConfig('hyperliquid');
  const rows=evaluate(cfg.goals[2], await loadFacts(db), cfg);
  check(rows.find(r=>r.wallet==='evm:'+A).status==='excluded','contract flagged by ETH source is excluded from human trading goals');
  const protocols=await go('defillama','');
  check(protocols.items.length===2 && protocols.items[0].name==='Supply','TVL ordering excludes exchanges');
  await go('defillama','Dexs','import');
  const snapshot=()=>one("select value from oslo.settings where key='catalogue:protocols'");
  check((await snapshot()).value.items[0].name==='Swap','category-filtered snapshot saved');
  await assert.rejects(go('defillama','missing','import'),/Previous snapshot kept/);
  check((await snapshot()).value.items.length===1,'empty lookup preserves catalogue');
  const n=calls;
  check((await go('arkham',A)).warnings[0].includes('ARKHAM_API_KEY') && calls===n,'missing key does not issue a request');
  process.env.ARKHAM_API_KEY='local-test-only';
  const discovery = await go('arkham', '', 'discover');
  check(discovery.items.length === 1 && discovery.items[0].title === 'Example trader'
    && discovery.items[0].lines[0].includes('HYPE/USDC'), 'Arkham discovery bounds results and keeps the largest fill per address');
  check(!(await one("select value from oslo.routes where value='arkham:Example trader'")), 'Arkham discovery preview leaves labels untouched');
  await go('arkham', '__discover__', 'import');
  check((await one("select status from oslo.routes where value='arkham:Example trader'")).status === 'unverified',
    'Arkham discovery imports wallet labels as attribution evidence');
  const ar=await go('arkham',A);
  check(ar.items[0].flags[0]==='exchange' && !JSON.stringify(ar).includes('local-test-only'),'Arkham uses a server-side key and flags exchanges');
  await go('arkham',A,'import');
  check((await one("select status from oslo.routes where value='arkham:An Exchange'")).status==='unverified','entity labels remain unverified');
  await assert.rejects(go('example-lend','','import'),/Sample/);
  check((await template.preview('')).items.length===3,'connector template supplies three preview events');
  check((await template.run(db)).written===3 && (await template.run(db)).written===0,'lending checkpoint is incremental');
  check((await one("select count(*)::int n from oslo.coverage where venue='example-lend'")).n===2,'template coverage recorded for its two accounts');
  console.log(`All ${checks} connector checks passed.`);
} finally {
  if(key) process.env.ARKHAM_API_KEY=key; else delete process.env.ARKHAM_API_KEY;
  await db.close();
}
