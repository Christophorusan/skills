// Optional release smoke test. Run after package.mjs, with Playwright and Chromium installed.
// PLAYWRIGHT_MODULE may point to a local Playwright index.mjs. Set BROWSER_CHANNEL=chrome for Chrome.
import {execFileSync} from 'node:child_process';
import {writeFileSync, mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const here = fileURLToPath(new URL('.', import.meta.url));
const tmp = mkdtempSync(join(tmpdir(), 'oslo-preview-'));
const home = join(tmp,'install');
const launch = (...args) => execFileSync(process.execPath, [join(tmp,'oslo/scripts/launch.mjs'), '--dir', home, ...args]);
let browser, running = false;
try {
  const preview = join(tmp,'guide.html');
  execFileSync(process.execPath, [join(here,'portable.mjs'), preview]);
  browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL});
  const page = await browser.newPage({viewport:{width:375,height:780}, reducedMotion:'reduce'});
  page.setDefaultTimeout(8000);
  const failures = [];
  page.on('pageerror',e => failures.push([e.message,e.stack]));
  page.on('response',r => { if (r.status() >= 400) failures.push(r.status()+' '+r.url().slice(0,120)); });
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(preview).href);
  assert.equal(await page.locator('#demo button, #demo a').count(), 0);
  assert.equal(await page.locator('.toc a').count(),19);
  assert.ok((await page.locator('.intro').boundingBox()).height<400);
  const kit = page.frameLocator('iframe[name=oslo-playground]');
  await page.frameLocator('iframe[name=oslo-hero]').locator('.os-post').first().waitFor();
  const guide = page.frameLocator('iframe[name=oslo-guide]');
  await guide.locator('[data-ch=alerts]').press('Enter');
  assert.match(await guide.locator('.os-gbody').innerText(),/reviews/);
  await kit.locator('[data-mode=rules]').press('Enter');
  const prompts = new Set();
  for(const product of ['hyperliquid','exchange','lending']){
    await kit.locator('#product').selectOption(product);
    prompts.add(await kit.locator('blockquote').innerText());
  }
  assert.equal(prompts.size,3);
  await kit.locator('#theme').press('Enter');
  await kit.locator('[data-mode=components]').press('Enter');
  await kit.locator('.os-cname').first().press('Enter');
  await kit.locator('dialog[open] .oslo-activity').waitFor();
  await page.keyboard.press('Escape');
  await kit.locator('[data-mode=workspace]').press('Enter');
  await kit.locator('[data-period="30"]').press('Enter');
  assert.equal(await kit.locator('.bar').count(),30);
  await kit.locator('.bar').last().press('Enter');
  assert.match(await kit.locator('dialog').innerText(),/65,000/);
  await page.keyboard.press('Escape');
  await kit.locator('[data-os=toggle]').press('Enter');
  await kit.locator('[data-os=outreach]').press('Enter');
  await kit.locator('[data-stage=prospect]').press('Enter');
  assert.equal(await kit.locator('.os-cname').count(),2);
  await page.click('.chapters summary');
  await page.click('.chapters a[href="#find"]');
  await page.waitForURL(url=>url.hash==='#find');
  await page.waitForFunction(()=>Math.abs(document.querySelector('#find').getBoundingClientRect().top-32*Number(getComputedStyle(document.documentElement).zoom||1))<5);
  for (const width of [320,1280]) {
    await page.setViewportSize({width,height:720});
    for (const name of ['traders','vaults','markets','contacts','fees','dex']) {
      await page.click('[data-workspace="'+name+'"]');
      await page.locator('#operator-shot img').scrollIntoViewIfNeeded();
      await page.waitForFunction(w=>{
        const image = document.querySelector('#operator-shot img');
        return image.complete && image.naturalWidth===w;
      },width<700 ? 390 : 1230);
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
  }
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:join(tmpdir(),'oslo-public1079.png')});
  await page.context().setOffline(false);
  // This test creates its own disposable install and never targets a developer's workspace.
  execFileSync('unzip',['-q',join(here,'oslo/Oslo-Crypto.zip'),'-d',tmp]);
  launch();
  running = true;
  const {port} = JSON.parse(readFileSync(join(home,'.oslo.pid'),'utf8'));
  const base = 'http://127.0.0.1:'+port+'/';
  const get = async (workspace, path='home') => {
    const response=await page.request.get(base+'api/'+path,{headers:{'x-oslo-workspace':workspace}});
    assert.ok(response.ok());
    return response.json();
  };
  await page.goto(base+'?ws=team');
  await page.waitForSelector('.os-guide').catch(async e=>{console.log(failures, (await page.innerText('body')).slice(0,500));throw e});
  for(const width of [375,1280]){
    await page.setViewportSize({width,height:720});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
    await page.screenshot({path:join(tmpdir(),'oslo-setup'+width+'-1079.png')});
  }
  const cli=(...args)=>JSON.parse(execFileSync(process.execPath,[join(home,'scripts/handoff.mjs'),...args,'--dir',home]));
  assert.equal(cli('check').workspace.saved,false);
  assert.equal(cli('check').storage,'local');
  await page.click('[data-go=manual]');
  await page.fill('.os-welcome [name=name]','Manual');
  const next=()=>page.click('.os-welcome [type=submit]');
  await page.locator('.os-welcome label').filter({hasText:'Lending'}).click();
  await next();
  assert.equal(await page.inputValue('[name=activation]:checked'),'borrow');
  await page.reload();
  await page.waitForSelector('.os-guide');
  const config=join(tmp,'workspace.json');
  writeFileSync(config,JSON.stringify({name:'Test Lens',kind:'Lending',activation:'deposit'}));
  const result=cli('init',config);
  assert.ok(result.workspace.saved);
  await page.locator('.os-brand').filter({hasText:'Test Lens'}).waitFor({state:'attached'});
  assert.equal((await get('team','agent')).firstEvent.event,'deposit');
  assert.equal((await page.request.get(base+'api/home?ws=demo')).status(),404);
  const inspect = async name => {
    const item=page.locator('.hl-board details').filter({hasText:name}).first();
    await item.locator('summary').click();
    return item;
  };
  const counts = async n=>assert.deepEqual((await get('team','agent')).counts,{contacts:n,events:0,first_events:0});
  await page.click('[data-os=contacts]');
  await page.click('[data-os="ctab:discover"]');
  assert.equal(await page.locator('.hl-board summary').count(),6);
  const trader=await inspect('NMTD');
  await trader.locator('[data-review]').click();
  await trader.locator('[data-cancel-import]').click();
  await counts(0);
  await trader.locator('[data-review]').click();
  await trader.locator('[data-confirm]').click();
  await page.waitForSelector('[data-os="ctab:all"][aria-current=true]');
  await page.locator('.os-cname').filter({hasText:'NMTD'}).click();
  await page.waitForSelector('#panel [data-wallet-activity]');
  assert.match(await page.innerText('#panel'),/Public research/i);
  await page.click('#panel [data-close]');
  await counts(1);
  await page.click('[data-os="ctab:discover"]');
  const duplicate=await inspect('NMTD');
  await duplicate.locator('[data-review]').click();
  await duplicate.locator('.hl-review').filter({hasText:'already'}).waitFor();
  assert.equal(await duplicate.locator('[data-confirm]').count(),0);
  await page.click('[data-kind=vaults]');
  const vault=await inspect('Growi HF');
  const leader=await vault.locator('.hl-address').innerText();
  assert.ok(leader.startsWith('0x7789'));
  await vault.locator('[data-review]').click();
  await vault.locator('[data-confirm]').click();
  const contact=page.locator('.os-cname').filter({hasText:'Growi HF'});
  await contact.waitFor();
  assert.equal(await contact.getAttribute('data-wallet'),'evm:'+leader);
  await counts(2);
  const contacts=await get('team','contacts');
  assert.ok(contacts.every(c=>c.stage==='prospect' && c.tags.includes('research')));
  assert.deepEqual(contacts.map(c=>c.source).sort(),['hyperliquid leaderboard','hyperliquid vaults']);

  const wallet=leader, venue=result.firstEvent.source, at=new Date().toISOString();
  const file=join(tmp,'events.json');
  const events=['deposit','trade'].map((kind,i)=>({kind,venue,wallet,at,id:'qa-'+i,asset:'BTC',usd:i?200000:100}));
  writeFileSync(file,JSON.stringify({events}));
  const review=cli('events',file).review;
  await counts(2);
  for(let i=0;i<2;i++) cli('events',file,'--apply',review);
  const metrics=await get('team','analytics');
  assert.equal(metrics.active,1);
  assert.equal(metrics.total.events,2);
  assert.equal(Number(metrics.total.volume),200000);
  cli('focus','analytics');
  await page.waitForSelector('[data-account]');
  await page.click('[data-os="period:7"]');
  await page.getByText('$200,000.00',{exact:true}).first().waitFor();
  await page.click('[aria-label="Dismiss notification"]');
  await page.click('[data-account]');
  await page.waitForSelector('#panel [data-wallet-activity]');
  await page.click('#panel [data-close]');
  await page.click('[data-os=follow]');
  cli('focus','home');
  await page.waitForTimeout(3000);
  assert.ok(await page.isVisible('[data-account]'));
  const csv=join(tmp,'contacts.csv');
  writeFileSync(csv,'name,email,stage\nTest,qa@example.org,prospect\n');
  const token=cli('contacts',csv).review;
  assert.equal((await get('team','contacts')).length,2);
  assert.equal(cli('contacts',csv,'--apply',token).written,1);
  assert.equal(cli('contacts',csv,'--apply',token).written,0);
  launch('--stop');
  launch();
  const restart=cli('check','--agent','Second QA process');
  assert.equal(restart.workspace.name,'Test Lens');
  assert.equal(restart.counts.contacts,3);
  assert.equal(restart.counts.events,2);
  assert.equal(restart.counts.first_events,1);
  assert.deepEqual(failures,[]);
  console.log('Offline article, isolated ZIP, setup, discovery, contact import, event replay, analytics and pause passed.');
} finally {
  await browser?.close();
  if (running) launch('--stop');
  rmSync(tmp,{recursive:true,force:true});
}
