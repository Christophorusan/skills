// Pilot checks on fresh databases (SAMPLE DATA only): first-run choice, sample data in and out, follow-ups with
// reasons and evidence, "what's working" with denominators, import fixes (company, source, do-not-contact, owners),
// private-by-default agent check, and export -> restore into an empty workspace.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oslo pilot test '));
let failed = 0;
const ok = (cond, name) => { console.log((cond ? 'ok   ' : 'FAIL ') + name); if (!cond) failed++; };
const H = { 'content-type': 'application/json', 'x-oslo-workspace': 'team' };

async function server(name) {
  fs.mkdirSync(path.join(dir, name), { recursive: true });
  const PORT = 4500 + Math.floor(Math.random() * 300);
  const base = `http://127.0.0.1:${PORT}`;
  const proc = spawn(process.execPath, ['server.mjs'], { cwd: app, stdio: ['ignore','ignore','inherit'], env: { ...process.env, PORT: String(PORT), DATABASE_URL: '',
    OSLO_DEMO_DIR: path.join(dir, name, 'demo'), OSLO_DATA_DIR: path.join(dir, name, 'team'), OSLO_CONNECTORS_DIR: path.join(dir, 'none'), OSLO_PROTOCOL_EVENTS_KEY: 'k'.repeat(30) } });
  let up = false;
  for (let i = 0; i < 600 && !up; i++) { try { up = (await fetch(base + '/api/workspaces')).ok; } catch {} if (!up) await new Promise(r => setTimeout(r, 150)); }
  if (!up) throw new Error(`server ${name} did not start`);
  const get = p => fetch(base + p, { headers: H }).then(r => r.json());
  const post = (p, body) => fetch(base + p, { method: 'POST', headers: H, body: JSON.stringify(body) }).then(async r => ({ status: r.status, body: await r.json() }));
  return { base, get, post, stop: () => proc.exitCode != null ? Promise.resolve() : new Promise(r => { proc.once('exit', r); proc.kill(); }) };
}

const a = await server('a');
const b = await server('b');
try {
  const saved = await a.post('/api/home', { prefs: { widgets: ['contacts'], channels: [], zone: 'UTC',
    setup: { name: 'Fern & Fig Coffee (sample)', track: 'orders', first: 'followups', ideal: 'Office managers near the shop' } } });
  ok(saved.status === 200 && (await a.get('/api/home')).setup.first === 'followups', 'first-run choice and ideal customer are saved');

  const sample = await a.post('/api/sample', { action: 'load' });
  ok(sample.body.contacts === 4 && sample.body.events === 7, 'sample data loads: 4 contacts, 7 orders');

  const f = await a.get('/api/followups');
  ok(f.items.length === 3 && f.items.every(i => i.reason && i.next && i.lastAction), 'three follow-ups, each with a reason, next step and last action');
  ok(f.items[0].name === 'Sample Leo Brandt' && /nobody owns/.test(f.items[0].reason) && f.items[0].evidence.length >= 1, 'newest unowned customer comes first, with evidence');
  ok(f.items.some(i => i.name === 'Sample Priya Raman' && /12 days/.test(i.reason)), 'quiet conversation is flagged with how long');

  const wk = await a.get('/api/working?window=90');
  ok(wk.total.leads === 3 && wk.existing.customers === 1 && wk.total.customers === 1 && wk.definitions && wk.since, 'what\'s working: 3 new leads, 1 existing customer kept separate, timeframe and definitions');
  ok(wk.rows.every(r => r.conversations <= r.leads && r.customers <= r.leads), 'every number shares the leads denominator');
  ok((await a.get('/api/working?window=7')).error, 'unsupported timeframe is refused');

  const csv = 'name,email,company,source,last activity,do not contact,owner\nSample Ana Ruiz,ana@example.com,Bright Office Co,referral,2026-11-30,no,Jordan\nSample Ben Cole,ben@example.com,,instagram,,maybe,\n';
  const pv = await a.post('/api/contacts/import', { action: 'preview', csv });
  ok(pv.body.blocking.length === 1 && pv.body.matched.includes('company') && pv.body.unused.length === 0, 'preview keeps company, source, last activity and do-not-contact');
  ok(pv.body.unmatchedOwners.includes('Jordan'), 'owners that match nobody on the team are listed');
  ok((await a.post('/api/contacts/import', { action: 'import', csv })).status === 400, 'an unclear do-not-contact value stops the import');
  const good = csv.replace('maybe', 'yes');
  ok((await a.post('/api/contacts/import', { action: 'import', csv: good })).body.written === 2, 'a clear file imports');
  const later = 'name,email,do not contact\nSample Ana Ruiz,ana@example.com,yes\n';
  ok((await a.post('/api/contacts/import', { action: 'import', csv: later })).body.optOuts === 1, 'a later opt-out wins over the earlier import');
  ok(!(await a.get('/api/followups?limit=50')).items.some(i => i.email === 'ana@example.com'), 'opted-out people never appear in follow-ups');

  const check = await a.get('/api/agent');
  ok(!check.contacts && !check.recentEvents && check.counts.contacts >= 4, 'agent check shows the name and counts only, by default');
  ok((await a.get('/api/agent?details=1')).contacts.length > 0, 'contact details only when asked for');

  // Sector templates: words, stages, groups, ranking and the weekly report follow the sector chosen at welcome.
  const sectors = await a.get('/api/sectors');
  ok(sectors.length >= 12 && sectors.some(x => x.id === 'hospitality') && sectors.every(x => x.stages.includes('excluded')), 'welcome offers sectors, each with stages');
  const sect = await a.post('/api/home', { prefs: { widgets: ['contacts'], channels: [], zone: 'UTC',
    setup: { name: 'Fern & Fig Coffee (sample)', track: 'orders', sector: 'hospitality', kind: 'Café or coffee shop', first: 'followups' } } });
  ok(sect.status === 200 && sect.body.stages[0] === 'lead' && sect.body.stages.includes('regular') && sect.body.stages.includes('contacted') && sect.body.stages.at(-1) === 'excluded', 'sector stages apply, and stages contacts already use are kept');
  ok((await a.post('/api/home', { prefs: { widgets: [], channels: [], zone: 'UTC', setup: { name: 'X', track: 'orders', sector: 'banking-ish' } } })).status === 400, 'an unknown sector is refused');
  const cg = await a.get('/api/customer-groups');
  const gc = id => cg.groups.find(x => x.id === id);
  ok(cg.people === 'Guests' && gc('atrisk').name === 'Lapsed guests' && gc('atrisk').members.some(m => m.name === 'Sample Maya Okafor') && gc('regulars').members.some(m => m.name === 'Sample Leo Brandt'), 'groups use the sector\'s words and thresholds: Leo is a regular, Maya has lapsed');
  ok(gc('never').count >= 1 && !gc('never').members.some(m => m.name === 'Sample Leo Brandt'), 'never-bought excludes people with orders');
  const risk = await a.get('/api/ranking?by=risk');
  ok(risk.rows[0].name === 'Sample Maya Okafor' && /usually every/.test(risk.rows[0].why) && !/usually/.test(risk.rows.find(x => x.name === 'Sample Leo Brandt').why), 'at-risk ranking puts the overdue regular first and says why');
  const pros = await a.get('/api/ranking?list=prospects');
  ok(pros.rows.length >= 1 && pros.rows.every(x => x.score >= 0 && x.score <= 100) && !pros.rows.some(x => x.name === 'Sample Leo Brandt'), 'prospects exclude customers and score 0-100');
  ok((await a.get('/api/ranking?by=magic')).error, 'unknown ranking is refused');
  const wk2 = await a.get('/api/week');
  ok(wk2.money === 'Sales' && wk2.metrics[0].value > 0 && wk2.metrics.find(m => m.label === 'Came back').value === 1, 'this week: sales and who came back, in the sector\'s words');
  // Setup guide: chapters tick themselves off from what Oslo sees; Organize saves priority and groups; alerts and signals.
  let gd = await a.get('/api/guide');
  ok(gd.total === 6 && gd.chapters.find(c => c.id === 'contacts').done && !gd.chapters.find(c => c.id === 'organize').done, 'guide: contacts done, organize not yet');
  const org = await a.get('/api/organize');
  ok(org.suggestions.length > 0 && org.suggestions.every(x => x.count >= 2), 'organize suggests groups from the data, each with a count');
  ok((await a.post('/api/organize', { action: 'priority', factors: ['spent', 'recent', 'reach', 'often'] })).status === 400, 'priority takes at most three factors');
  await a.post('/api/organize', { action: 'priority', factors: ['spent', 'recent'] });
  await a.post('/api/organize', { action: 'addGroup', group: org.suggestions[0] });
  const pr = await a.get('/api/ranking?list=priority');
  ok(pr.rows[0].score >= pr.rows.at(-1).score && /spent with you/.test(pr.rows[0].why), 'priority ranking uses what matters and says why');
  ok((await a.get('/api/customer-groups')).groups.some(x => x.saved && x.name === org.suggestions[0].name), 'saved group shows in Contacts, Groups');
  await a.post('/api/alerts', { on: ['first', 'added', 'signal'] });
  const al = await a.get('/api/alerts');
  ok(al.on.length === 3 && al.items.some(i => i.kind === 'added'), 'alerts catch what was switched on');
  ok((await a.post('/api/alerts', { on: ['everything'] })).status === 400, 'unknown alerts are refused');
  const sg = await a.get('/api/signals');
  ok(Array.isArray(sg.items) && sg.suggested.length === 3, 'signals page lists activity elsewhere and sector suggestions');
  gd = await a.get('/api/guide');
  ok(gd.chapters.find(c => c.id === 'organize').done && gd.chapters.find(c => c.id === 'triggers').done, 'guide: organize and triggers tick off');
  await a.post('/api/guide', { action: 'finish' });
  ok((await a.get('/api/guide')).chapters.find(c => c.id === 'yours').done, 'guide can be finished');
  // Re-saving the layout after setup (an empty description is null) works, and a group can be pinned as a channel.
  const home = await a.get('/api/home');
  const pin = await a.post('/api/home', { prefs: { ...home, channels: [...home.channels, { id: 'ch-regs', name: 'Regulars', filter: 'group', ids: ['regulars'] }] } });
  ok(pin.status === 200 && (await a.get('/api/home')).channels.some(c => c.filter === 'group'), 'a group can be pinned as a channel after setup');
  // Deleting rows: selected contacts and their stage history go; asking for none or too many is refused.
  const tmp = 'name,email\nSample Del One,del1@example.com\nSample Del Two,del2@example.com\n';
  await a.post('/api/contacts/import', { action: 'import', csv: tmp });
  const dels = (await a.get('/api/contacts')).filter(c => /^del\d@/.test(c.email || '')).map(c => c.id);
  const gone2 = await a.post('/api/contacts/delete', { ids: dels });
  ok(dels.length === 2 && gone2.body.deleted === 2 && !(await a.get('/api/contacts')).some(c => /^del\d@/.test(c.email || '')), 'selected contacts can be deleted');
  ok((await a.post('/api/contacts/delete', { ids: [] })).status === 400, 'deleting nothing is refused');
  const dump = await a.get('/api/export');
  ok(dump.oslo_export === 1 && dump.counts.contacts === 6 && dump.counts.events === 7, 'export holds contacts, events, stages and settings');
  const r = await b.post('/api/restore', { data: dump });
  ok(r.status === 200 && r.body.restored.contacts === 6 && r.body.restored.events === 7, 'restore into an empty workspace');
  const [ca, cb] = [await a.get('/api/agent'), await b.get('/api/agent')];
  ok(cb.workspace.name === ca.workspace.name && cb.counts.contacts === ca.counts.contacts && cb.counts.events === ca.counts.events
    && (await b.get('/api/followups')).items[0]?.name === f.items[0].name, 'restored workspace matches: name, counts, follow-ups');
  ok((await b.post('/api/restore', { data: dump })).status === 409, 'restore refuses a workspace that has data');

  const gone = await a.post('/api/sample', { action: 'remove' });
  const left = await a.get('/api/agent');
  ok(gone.body.contacts === 4 && gone.body.events === 7 && left.counts.events === 0 && (await a.get('/api/export')).counts.contacts === 2, 'removing the sample leaves only your own contacts');
  // Activity elsewhere (a trade on another venue) is a signal, never a purchase: no "say thanks", no customer.
  await a.post('/api/contacts/import', { action: 'import', csv: 'name,email,source\nSample Cara Lee,cara@example.com,hl whale\n' });
  await fetch(a.base + '/api/protocol-events', { method: 'POST', headers: { ...H, authorization: 'Bearer ' + 'k'.repeat(30) },
    body: JSON.stringify({ events: [{ id: 'hl-cara', email: 'cara@example.com', kind: 'perps_trade', amount: 5000000, at: new Date().toISOString(), source: 'hyperliquid' }] }) });
  const cara = (await a.get('/api/working?window=90')).rows.find(r => r.source === 'hl whale');
  ok(cara && cara.leads === 1 && cara.customers === 0 && cara.revenue === 0, 'a trade on another venue does not make someone a customer');
  ok(!(await a.get('/api/followups?limit=50')).items.some(i => i.email === 'cara@example.com'), 'outside activity does not trigger a thank-you follow-up');
} catch (e) { console.error(e); failed++; }
finally { await a.stop(); await b.stop(); fs.rmSync(dir, { recursive: true, force: true }); }
if (failed) { console.error(`${failed} pilot check(s) failed.`); process.exit(1); }
console.log('All pilot checks passed.');
