// Agent-built connectors, end to end on a fresh database (SAMPLE DATA): the tool template copied into a custom
// folder loads, previews without writing, imports orders onto the right customers, proves itself, adds nothing on
// a second import, can be disconnected, and a broken connector never takes Oslo down.
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oslo connector test '));
const custom = path.join(dir, 'custom');
fs.cpSync(path.join(app, 'lib/connectors/_tool-template'), path.join(custom, 'counter-pos'), { recursive: true });
fs.mkdirSync(path.join(custom, 'broken-tool'));
fs.writeFileSync(path.join(custom, 'broken-tool', 'connector.mjs'), 'export const manifest = { id: "Bad Id" };');
const socket = createServer();
await new Promise((resolve,reject)=>socket.once('error',reject).listen(0,'127.0.0.1',resolve));
const PORT = socket.address().port;
await new Promise(resolve=>socket.close(resolve));
const key = 'connector-test-key-' + 'x'.repeat(24);
const env = { ...process.env, OSLO_DEMO_DIR: path.join(dir, 'demo'), OSLO_DATA_DIR: path.join(dir, 'team'), OSLO_CONNECTORS_DIR: custom,
  PORT: String(PORT), DATABASE_URL: '', OSLO_PROTOCOL_EVENTS_KEY: key };
const base = `http://127.0.0.1:${PORT}`;
let srv, failed = 0;
const ok = (cond, name) => { console.log((cond ? 'ok   ' : 'FAIL ') + name); if (!cond) failed++; };
const H = { 'content-type': 'application/json', 'x-oslo-workspace': 'team' };
const get = p => fetch(base + p, { headers: H }).then(r => r.json());
const post = (p, body, extra = {}) => fetch(base + p, { method: 'POST', headers: { ...H, ...extra }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, body: await r.json() }));
const pos = async () => (await get('/api/connectors')).find(c => c.id === 'counter-pos');

try {
  srv = spawn(process.execPath, ['server.mjs'], { cwd: app, env, stdio: 'ignore' });
  for (let i = 0; i < 200; i++) { try { if ((await get('/api/workspaces')).some(w=>w.id==='team')) break; } catch {} await new Promise(r => setTimeout(r, 150)); }
  await post('/api/home', { prefs: { widgets: ['contacts'], channels: [], zone: 'UTC', setup: { name: 'Fern & Fig Coffee (sample)', track: 'orders' } } });
  await post('/api/contacts/import', { action: 'import', csv: fs.readFileSync(path.join(app, 'fixtures/coffee-shop/contacts.csv'), 'utf8') });

  const list = await get('/api/connectors');
  ok(list.some(c => c.id === 'counter-pos' && c.custom && c.builtBy === 'agent' && c.verified === false), 'agent-built connector loads and is not verified yet');
  ok(list.some(c => c.id === 'broken-broken-tool' && c.broken), 'a broken connector is reported and Oslo still starts');

  const preview = await post('/api/connector', { id: 'counter-pos', action: 'preview' });
  ok(preview.body.items?.length === 3 && /SAMPLE/.test(preview.body.scope) && (await get('/api/agent')).counts.events === 0, 'preview shows 3 sample orders and writes nothing');

  const imp = await post('/api/connector', { id: 'counter-pos', action: 'import' });
  ok(imp.status === 200 && imp.body.written === 3 && imp.body.matched === 0, 'import saves 3 past orders as history, without new-customer alerts');
  const maya = await get('/api/wallet?id=' + encodeURIComponent('email:maya.okafor@example.com'));
  ok(maya.events?.length === 1 && maya.events[0].asset === 'Cortado' && maya.events[0].source === 'counter-pos', 'order lands on Sample Maya Okafor by email and keeps its tool');
  const after = await pos();
  ok(after.verified && after.events === 3 && after.run?.last_success, 'connector is verified after real events land');

  const again = await post('/api/connector', { id: 'counter-pos', action: 'import' });
  ok(again.body.written === 0 && (await get('/api/agent')).counts.events === 3, 'importing again adds nothing');

  ok((await post('/api/connector', { id: 'counter-pos', action: 'disconnect' })).body.off === true && (await pos()).off, 'disconnect turns it off');
  ok((await post('/api/connector', { id: 'counter-pos', action: 'import' })).status === 400, 'a disconnected connector refuses to import');
  ok((await get('/api/agent')).counts.events === 3, 'disconnecting keeps saved events');
  ok((await post('/api/connector', { id: 'counter-pos', action: 'reconnect' })).body.off === false, 'reconnect turns it back on');
  ok((await post('/api/connector', { id: 'hyperliquid', action: 'disconnect' })).status === 400, 'built-in sources cannot be disconnected this way');

  const hook = await post('/api/protocol-events', { events: [{ id: 'pi_1', email: 'tom.ellis@example.com', kind: 'first_order', at: new Date().toISOString(), amount: 4, source: 'stripe' }] }, { authorization: 'Bearer ' + key });
  const tom = await get('/api/wallet?id=' + encodeURIComponent('email:tom.ellis@example.com'));
  ok(hook.body.written === 1 && tom.events[0].source === 'stripe', 'an event sent to the API can name the tool it came from');
} catch (e) { console.error(e); failed++; }
finally { if (srv && srv.exitCode == null) await new Promise(r => { srv.once('exit', r); srv.kill(); }); fs.rmSync(dir, { recursive: true, force: true }); }
if (failed) { console.error(`${failed} connector check(s) failed.`); process.exit(1); }
console.log('All agent-built connector checks passed.');
