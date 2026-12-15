// End-to-end check on a brand-new local database: setup -> sample -> import -> score -> every API route.
import { fileURLToPath } from 'node:url';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oslo-test-'));
const env = { ...process.env, DATABASE_URL: '', OSLO_DATA_DIR: dir, OSLO_DEMO_DIR: dir + '-demo', OSLO_PRESET: 'options', PORT: '3917', OSLO_WORKSPACE: 'test' };
const app = fileURLToPath(new URL('..', import.meta.url));
const run = (...a) => execFileSync('node', a, { cwd: app, env, encoding: 'utf8' });
let srv = null;
const ok = (cond, msg) => { if (!cond) { console.error('FAIL: ' + msg); if (srv) srv.kill(); process.exit(1); } console.log('ok   ' + msg); };

ok(/Database ready/.test(run('scripts/setup.mjs')), 'setup creates the tables');
ok(/Database ready/.test(run('scripts/setup.mjs')), 'setup is safe to run twice');
ok(/Sample data added/.test(run('scripts/sample.mjs')), 'sample data loads');
const preview = run('scripts/import-contacts.mjs', 'contacts-template.csv');
ok(/Nothing written/.test(preview) && /2 people/.test(preview), 'import previews without writing');
ok(/Wrote 2 contacts/.test(run('scripts/import-contacts.mjs', 'contacts-template.csv', '--write')), 'import writes after --write');
ok(/0 new, 2 already in Oslo/.test(run('scripts/import-contacts.mjs', 'contacts-template.csv')), 'importing again updates instead of duplicating');
ok(/Scored \d+ wallets/.test(run('scripts/score.mjs')), 'fit score runs');

srv = spawn('node', ['server.mjs'], { cwd: app, env });
await new Promise(r => srv.stdout.once('data', r));
const get = p => fetch('http://localhost:3917' + p, { headers: { 'x-oslo-workspace': 'team' } }).then(r => r.json());
const post = (p, b) => fetch('http://localhost:3917' + p, { method: 'POST', headers: { 'content-type': 'application/json', 'x-oslo-workspace': 'team' }, body: JSON.stringify(b) }).then(r => r.json());
try {
  const layout = await get('/api/layout');
  ok(layout.length === 7, 'home screen starts with 7 widgets');
  for (const w of layout) {
    const d = await get(`/api/widget?id=${w.id}`);
    ok(!d.error, `widget ${w.id}: ${d.summary}`);
    if (d.rows) ok(d.rows.every(r => r.person && 'stage' in r.person && 'fit' in r.person && 'holdingsUsd' in r.person), `  every person in ${w.id} has stage, value and fit`);
  }
  ok((await get('/api/widget?id=contacts')).rows.length === 14, '12 sample contacts + 2 imported = 14');
  const f = await get('/api/widget?id=x-followers');
  const stranger = f.rows.find(r => !r.person.contactId);
  ok(stranger && stranger.person.stage === null, 'a follower who is not a contact shows "Add"');
  const card = await post('/api/person', { key: stranger.person.key, action: 'stage', value: 'warmed' });
  ok(card.contactId && card.stage === 'warmed', 'setting a stage on a follower makes them a contact');
  const pic = await post('/api/person', { key: card.key, action: 'pic', value: 'Sam' });
  ok(pic.pic === 'Sam', 'PIC can be assigned');
  ok((await get('/api/person?key=' + card.key)).history.length >= 2, 'stage history is kept');
  const l2 = await post('/api/layout', { widgets: layout.filter(w => w.id !== 'mentions') });
  ok(l2.length === 6 && !l2.some(w => w.id === 'mentions'), 'a widget can be removed');
  const l3 = await post('/api/layout', { widgets: [...l2, { id: 'mentions', size: 'l' }] });
  ok(l3.at(-1).id === 'mentions' && l3.at(-1).size === 'l', 'and added back, with a new size');
  ok((await get('/api/widget?id=mentions')).rows.length > 0, 'its data was kept');
  ok(/Removed sample data/.test(run('scripts/sample.mjs', '--remove')), 'sample data can be removed');
  console.log('\nAll checks passed.');
} finally { srv.kill(); fs.rmSync(dir, { recursive: true, force: true }); fs.rmSync(dir + '-demo-lending', { recursive: true, force: true }); fs.rmSync(dir + '-demo', { recursive: true, force: true }); }
