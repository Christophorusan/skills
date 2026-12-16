// End to end, non-crypto: a fictional coffee shop (SAMPLE DATA) on a fresh local database.
// Setup -> contact CSV -> first-orders channel -> one order by email -> shows on the customer -> restart -> still there
// -> the same order again adds nothing. Uses the same HTTP API as the page and the agent.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oslo coffee test '));
const PORT = 4500 + Math.floor(Math.random() * 300);
const key = 'coffee-test-key-' + 'x'.repeat(24);
const env = { ...process.env, OSLO_DEMO_DIR: path.join(dir, 'demo'), OSLO_DATA_DIR: path.join(dir, 'team'), PORT: String(PORT), DATABASE_URL: '', OSLO_PROTOCOL_EVENTS_KEY: key };
const base = `http://127.0.0.1:${PORT}`;
let srv, failed = 0;
const ok = (cond, name) => { console.log((cond ? 'ok   ' : 'FAIL ') + name); if (!cond) failed++; };
const H = { 'content-type': 'application/json', 'x-oslo-workspace': 'team' };
const get = p => fetch(base + p, { headers: H }).then(r => r.json());
const post = (p, body, extra = {}) => fetch(base + p, { method: 'POST', headers: { ...H, ...extra }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, body: await r.json() }));

async function start() {
  srv = spawn(process.execPath, ['server.mjs'], { cwd: app, env, stdio: 'ignore' });
  for (let i = 0; i < 200; i++) { try { if ((await fetch(base + '/api/workspaces')).ok) return; } catch {} await new Promise(r => setTimeout(r, 150)); }
  throw new Error('server did not start');
}
const stop = () => new Promise(r => { srv.once('exit', r); srv.kill(); });

try {
  await start();
  ok((await get('/api/agent')).workspace.saved === false, 'fresh database has no saved workspace');
  const setup = await post('/api/home', { prefs: { widgets: ['contacts', 'arrivals', 'next'], channels: [], zone: 'America/Los_Angeles',
    setup: { name: 'Fern & Fig Coffee (sample)', website: 'fernandfig.example', track: 'orders', about: 'First orders from new customers' } } });
  ok(setup.status === 200, 'workspace saved with name, website and what to track');
  const agent = await get('/api/agent');
  ok(agent.workspace.website === 'https://fernandfig.example' && agent.firstEvent?.event === 'first_order', 'first orders are watched from setup');

  const csv = fs.readFileSync(path.join(app, 'fixtures/coffee-shop/contacts.csv'), 'utf8');
  const preview = await post('/api/contacts/import', { action: 'preview', csv });
  ok(preview.body.count === 4 && preview.body.matched.includes('email') && preview.body.problems.length === 0, 'CSV preview matches email and phone, no problems');
  ok((await post('/api/contacts/import', { action: 'import', csv })).body.written === 4, '4 sample contacts imported');
  ok((await post('/api/contacts/import', { action: 'preview', csv })).body.duplicates === 4, 're-importing the CSV finds 4 duplicates');

  const home = await get('/api/home');
  ok((await post('/api/home', { prefs: { ...home, channels: [{ id: 'ch-firstorders', name: 'first-orders', filter: 'first', ids: [] }], widgets: [...home.widgets, 'ch-firstorders'] } })).status === 200, 'first-orders channel saved');

  const order = JSON.parse(fs.readFileSync(path.join(app, 'fixtures/coffee-shop/first-order.json'), 'utf8')).events[0];
  const event = { ...order, venue: agent.firstEvent.source, at: new Date().toISOString() };
  ok((await post('/api/protocol-events', { events: [event] })).status === 401, 'events without the key are refused');
  const sent = await post('/api/protocol-events', { events: [event] }, { authorization: 'Bearer ' + key });
  ok(sent.body.written === 1 && sent.body.matchedUsers === 1, 'test order saved as a first order');
  const users = await get('/api/users');
  ok(users.length === 1 && users[0].person.name === 'Sample Leo Brandt' && users[0].wallet_id === 'email:leo.brandt@example.com', 'order is attached to the contact by email');
  const card = await get('/api/wallet?id=' + encodeURIComponent('email:leo.brandt@example.com'));
  ok(card.events.length === 1 && card.events[0].asset === 'Oat flat white' && Number(card.events[0].usd) === 5.25, 'customer card shows the item and amount');

  await stop();
  await start();
  const after = await get('/api/agent');
  ok(after.workspace.name === 'Fern & Fig Coffee (sample)' && after.counts.contacts === 4 && after.counts.events === 1, 'after restart: workspace, contacts and order are still there');
  ok((await get('/api/home')).channels.some(c => c.name === 'first-orders'), 'after restart: channel is still there');
  const again = await post('/api/protocol-events', { events: [{ ...event, at: new Date().toISOString() }] }, { authorization: 'Bearer ' + key });
  ok(again.body.written === 0 && (await get('/api/agent')).counts.events === 1, 'sending the same order again creates no duplicate');
  const checked = await fetch(base + '/api/agent?details=1', { headers: { ...H, 'x-oslo-agent': 'test agent' } }).then(r => r.json());
  ok(checked.contacts.some(c => c.email === 'maya.okafor@example.com') && (await get('/api/agent-check'))?.agent === 'test agent', 'agent check reads real records and is recorded');
} catch (e) { console.error(e); failed++; }
finally { if (srv && srv.exitCode == null) await stop(); fs.rmSync(dir, { recursive: true, force: true }); }
if (failed) { console.error(`${failed} coffee shop check(s) failed.`); process.exit(1); }
console.log('All coffee shop checks passed.');
