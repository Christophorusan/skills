// Disposable, isolated, fictional crypto CRM. Uses the same tables and views as a team.
import { WS } from '../lib/env.mjs';
import { importContacts } from '../lib/contacts-import.mjs';
import { ingestProtocolEvents, saveFirstUseRule } from '../lib/first-use.mjs';
import { writeEvents } from '../lib/connectors/events-csv.mjs';
import { sectorOf } from '../public/sectors.js';

export const marketSnapshot = {
  "at": "2026-12-17 00:49 UTC",
  "volume": 5954293970.814258,
  "oi": 5812986629.231108,
  "markets": [
    {
      "market": "BTC",
      "volume": 4097020937.341211,
      "oi": 2164722796.13844
    },
    {
      "market": "ETH",
      "volume": 814229675.0230502,
      "oi": 1104141362.8845599
    },
    {
      "market": "HYPE",
      "volume": 370857905.89000106,
      "oi": 1211476057.7753599
    }
  ]
};

export async function seedPaper({db,config}) {
  const stages = sectorOf('crypto').stages;
  config.stages = [...stages];
  config.team = ['You', 'Nia', 'Remy'];
  const setup = { name:'Hyperliquid', track:'wallets', goal:'arrivals', sector:'crypto', kind:'Perpetuals exchange',
    activation:'trade', about:'First trade', hidden:true, sources:[] };
  const settings = {
    'home:layout': { setup, widgets:['arrivals','people','next'], channels:[], zone:'UTC' },
    'guide:priority': {factors:['spent','recent','reach']},
    'guide:groups': [{id:'g-market',field:'tag',value:'Market maker',name:'Market makers'},
      {id:'btc',field:'tradedAsset',value:'BTC',name:'BTC traders',about:'Recorded BTC perpetual trades'},
      {id:'hype',field:'tradedAsset',value:'HYPE',name:'HYPE traders',about:'Recorded HYPE perpetual trades'},
      {id:'rwa',field:'tradedAsset',value:'XYZ:GOLD',name:'RWA traders',about:'Recorded gold perpetual trades in the demo'},
      {id:'hypurr',field:'tag',value:'Hypurr holder',name:'Hypurr holders',about:'Fictional collection membership from an imported tag'}],
    'guide:alerts': ['first','big','quiet','signal']
  };
  for (const [key,value] of Object.entries(settings)) await db.query(
    'insert into oslo.settings(workspace_id,key,value) values($1,$2,$3)', [WS,key,JSON.stringify(value)]);
  await saveFirstUseRule(db,{venue:'hyperliquid',kind:'trade'});
  await db.query("update oslo.first_use_rules set enabled_at=now()-interval '90 days' where workspace_id=$1",[WS]);
  // Team, handles, addresses and amounts all invented. No remote lookups.
  const roster = [
    ['Orbit Desk','Market maker','Partner','recurring','Nia', [1840000,650000,285000]],
    ['Vega North','Trader','Referral','activated','You', [849000]],
    ['Nova Loop','Vault','Partner','recurring','Remy', [326000,120000,91000]],
    ['Echo Bay','Market maker','Research','in_talks','Nia', []],
    ['Lyra Delta','Trader','Community','activated','', [200000]],
    ['Kite Desk','Market maker','Referral','recurring','You',[84000,65000,32000]],
    ['June Tide','Trader','Community','replied','Remy',[]],
    ['Iris West','Trader','Referral','contacted','You',[]],
    ['Cloud Vault','Vault','Research','prospect','',[]],
    ['Delta Finch','Trader','Community','prospect','',[]],
    ['Moss Ridge','Trader','Community','activated','',[24600]],
    ['Pico Point','Trader','Research','prospect','',[]]
  ];
  const now = Date.now(), ago = hours => new Date(now - hours * 3600000);
  const wallet = i => '0x' + ('facade' + (i+1).toString(16)).repeat(6).slice(0,40);
  const csv = ['name,email,wallet,tags,source,stage,owner,last activity,notes',
    ...roster.map(([name,tag,source,stage,owner],i) =>
      [name,'fiction'+i+'@example.invalid',wallet(i),i===0?'Hypurr holder':tag,source,stage,owner,ago(i===7?240:i+1).toISOString(),'Fictional example'].join(','))].join('\n');
  const imported = await importContacts(db,config,csv,true);
  if (imported.problems.length || imported.written !== roster.length) throw Error('Invalid fictional roster: '+imported.problems.join(', '));
  const events = [];
  for (const [i,[,,,,,amounts]] of roster.entries()) {
    for (const [j,usd] of amounts.entries()) events.push({id:'tx-'+i+'-'+j,wallet:wallet(i),asset:i===4?'BTC':i===2&&j===1?'XYZ:GOLD':['HYPE','BTC','ETH','SOL'][i%4],
      usd,kind:'trade',at:ago((i===5?900:i*3+0.25)+j*56).toISOString()});
  }
  events.push({id:'deposit',wallet:wallet(6),asset:'USDC',kind:'deposit',usd:35000,at:ago(2).toISOString()});
  await ingestProtocolEvents(db,{events},{source:'simulation'});
  await writeEvents(db,[3,8,9,11].map(i=>({event_id:'peer-'+i,wallet_id:'evm:'+wallet(i),kind:'trade',asset:'ETH',
    venue:'another-exchange',source:'simulation',usd:i*12000,at:ago(i+2)})));
}
