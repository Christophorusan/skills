// Optional release smoke test. Run after package.mjs, with Playwright and Chromium installed.
// PLAYWRIGHT_MODULE may point to a local Playwright index.mjs. Set BROWSER_CHANNEL=chrome for Chrome.
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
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
  page.on('pageerror',e => failures.push(e.message));
  page.on('response',r => { if (r.status() >= 400) failures.push(r.status()+' '+r.url().slice(0,120)); });
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(preview).href);
  assert.equal(await page.locator('#demo button, #demo a').count(), 0);
  await page.click('.chapters summary');
  await page.click('.chapters a[href="#find"]');
  await page.waitForURL(url=>url.hash==='#find');
  await page.waitForFunction(()=>Math.abs(document.querySelector('#find').getBoundingClientRect().top-32)<5);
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
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
  }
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
  await page.fill('.os-welcome [name=name]','Test Lens');
  const next = () => page.click('.os-welcome [type=submit]');
  await page.locator('.os-welcome label').filter({hasText:'Lending'}).click();
  await next();
  assert.equal(await page.inputValue('[name=activation]:checked'),'borrow');
  await page.locator('.os-welcome label').filter({hasText:'First deposit'}).click();
  await page.click('.os-welcome [data-back]');
  await next();
  assert.equal(await page.inputValue('[name=activation]:checked'),'deposit');
  await next();
  await next();
  await page.waitForSelector('.os-guide');
  const team = await get('team');
  assert.equal((await get('team','agent')).firstEvent.event,'deposit');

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
  assert.match(await page.innerText('#panel'),/Public research/);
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
  assert.deepEqual(contacts.map(c=>c.source).sort(),['Hyperliquid leaderboard','Hyperliquid vaults']);

  const writes=[];
  page.on('request',r=>{ if(r.method()==='POST') writes.push(r.headers()['x-oslo-workspace']); });
  await page.goto(base+'?ws=demo&page=outreach');
  await page.click('.os-stagestrip [data-stage=prospect]');
  await page.waitForSelector('[data-stage=prospect][aria-pressed=true]');
  await page.click('[data-os=contacts]');
  await page.waitForSelector('.hl-board summary');
  assert.equal(await page.locator('.hl-board [data-review], [data-os=contacts] small').count(),0);
  await page.fill('.hl-dir input','BTC');
  assert.ok((await page.locator('.hl-board summary').count())>0);
  assert.ok((await page.locator('.hl-board summary').allTextContents()).every(s=>s.includes('BTC')));
  await page.fill('.hl-dir input','no-results-here');
  await page.click('.hl-dir [data-reset]');
  assert.equal(await page.locator('.hl-board summary').count(),6);
  await page.click('[data-os="ctab:groups"]');
  await page.click('[data-group=btc]');
  await page.click('.os-ctable [data-all]');
  await page.locator('[data-pick]').first().click();
  assert.ok(await page.locator('.os-ctable [data-all]').evaluate(el=>el.indeterminate));
  assert.equal(await page.isVisible('#panel'),false);
  await page.click('[data-clear]');
  await page.click('[data-pin]');
  await page.locator('.os-head').filter({hasText:'BTC traders'}).waitFor();
  const channel = (await get('paper')).channels.find(c=>c.ids[0]==='btc');
  await page.click('[data-os=home]');
  await page.click('[data-os=library]');
  for (const id of ['clock',channel.id]) {
    const saved = page.waitForResponse(r=>r.url()===base+'api/home' && r.request().method()==='POST');
    await page.click('[data-os="pin:'+id+'"]');
    assert.equal((await saved).status(),200);
  }
  await page.goto(base+'?ws=demo&page=home');
  await page.waitForSelector('.os-time');
  await page.getByText('Open group →',{exact:true}).click();
  await page.locator('.os-head').filter({hasText:'BTC traders'}).waitFor();
  await page.click('[data-os=competitor-fees]');
  await page.waitForSelector('.os-cost');
  await page.click('[data-os=contacts]');
  await page.click('[data-os="ctab:all"]');
  await page.locator('.os-cname').filter({hasText:'Lyra Delta'}).click();
  await page.waitForSelector('[data-wallet-activity]');
  assert.match(await page.innerText('[data-wallet-activity]'),/BTC.*200,000/);
  assert.deepEqual(writes,['paper','paper','paper']);
  assert.deepEqual(await get('team'),team);
  await page.goto(base+'?ws=demo&page=vaults');
  await page.waitForSelector('[data-kind=vaults][aria-pressed=true]');
  assert.equal(await page.locator('.hl-board summary').count(),5);
  await counts(2);
  assert.deepEqual(failures,[]);
  console.log('Offline guide, setup, stage filters, selection, demo isolation, saved widgets and wallet evidence passed.');
} finally {
  await browser?.close();
  if (running) launch('--stop');
  rmSync(tmp,{recursive:true,force:true});
}
