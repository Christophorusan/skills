// Refresh only the published address list. No credentials or team data are read.
// Validate all records before replacing the local snapshot. Recheck changed names by hand.
import { writeFile, rename } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const file = new URL('../app/public/hl-snapshot.js', import.meta.url);
const stats = 'https://stats-data.hyperliquid.xyz/Mainnet/';
async function fetchJson(url, body) {
  const response = await fetch(url, {redirect:'error', signal:AbortSignal.timeout(45000),
    ...(body && {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
  if (!response.ok) throw Error('Hyperliquid HTTP ' + response.status);
  return response.json();
}
const info = body => fetchJson('https://api.hyperliquid.xyz/info',body);
const usd = n => {
  assert.ok(n != null && n !== '' && Number.isFinite(+n) && +n >= 0, 'Invalid amount');
  return +n;
};
export async function buildSnapshot({traders,vaults}, board, directory, request = info) {
  const checked = new Set();
  const wallet = address => {
    assert.match(address,/^0x[a-f0-9]{40}$/);
    assert.ok(!checked.has(address),'Duplicate account');
    checked.add(address);
  };
  const people = [], funds = [];
  for (const {address,alias,name,market} of traders) {
    wallet(address);
    const row = board.leaderboardRows.find(t=>t.ethAddress===address);
    assert.equal(row?.displayName,alias,'Check the public alias for '+address);
    const volume = usd(Object.fromEntries(row.windowPerformances).month.vlm);
    const fills = await request({type:'userFills',user:address});
    // One fill in a featured market, or the latest fill when the market is absent.
    const valid = fills.filter(f=>/^0x[0-9a-f]{64}$/.test(f.hash) && !/^0x0+$/.test(f.hash)
      && f.time>0 && f.time<=Date.now()+60000 && !/^@/.test(f.coin));
    const fill = valid.find(f=>f.coin===market) || valid[0];
    assert.ok(fill, 'Missing public fill for '+name);
    const {coin,time,dir,hash,tid,sz,px}=fill;
    assert.ok(usd(px)>0 && usd(sz)>0 && Number.isSafeInteger(tid));
    people.push({address,alias,name,market,volume,fill:{coin,time,dir,hash,tid,sz,px}});
  }
  for (const {address,name,label,leader} of vaults) {
    wallet(address);
    const entry = directory.find(v=>v.summary.vaultAddress===address)?.summary;
    const details = await request({type:'vaultDetails',vaultAddress:address});
    for (const record of [entry,details]) {
      assert.equal(record.vaultAddress,address);
      assert.equal(record.isClosed,false);
      assert.equal(record.name,label,'Check vault name for '+address);
      assert.equal(record.leader,leader,'Check vault leader for '+address);
    }
    assert.equal(entry.relationship.type,'normal');
    wallet(leader);
    funds.push({address,name,label,leader,tvl:usd(entry.tvl),created:entry.createTimeMillis});
  }
  return {checkedAt:new Date().toISOString(), traders:people, vaults:funds};
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const {default: previous}=await import(file.href);
  const next=await buildSnapshot(previous, await fetchJson(stats+'leaderboard'), await fetchJson(stats+'vaults'));
  if(process.argv.includes('--save')) {
    const tmp=new URL('./hl-snapshot.js.'+process.pid+'.tmp',file);
    await writeFile(tmp,'export default '+JSON.stringify(next,null,2)+';\n',{flag:'wx'});
    await rename(tmp,file);
  }
  console.log(next.checkedAt, next.traders.length,'traders,',next.vaults.length,'vaults',process.argv.includes('--save')?'saved':'checked only');
}
