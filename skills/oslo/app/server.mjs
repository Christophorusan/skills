// Oslo starter server: static page + a small JSON API. No framework.
// Two workspaces side by side, like Slack: "demo" (Hyperliquid · Illustrative demo · Synthetic data) and "team"
// (your own data, starts empty). Each has its own local database, so the example never mixes with real records.
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { openDb } from './lib/db.mjs';
import { WS } from './lib/env.mjs';
import { loadConfig } from './lib/config.mjs';
import { resolvePeople, personCard, addContact } from './lib/people.mjs';
import { catalogue, loadWidget, getLayout, saveLayout, DEFAULT_LAYOUT } from './lib/widgets.mjs';
import { loadFacts, evaluate, groupRows, protocolOf } from './lib/goals.mjs';
import { loadHyperliquidExample } from './fixtures/hyperliquid.mjs';
import * as hl from './lib/connectors/hyperliquid.mjs';
import { parseEvents, writeEvents } from './lib/connectors/events-csv.mjs';
import { CONNECTORS, list as connectorList, missing } from './lib/connectors/index.mjs';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const SCHEMA = fs.readFileSync(new URL('../references/schema.sql', import.meta.url), 'utf8');
const HOST = process.env.OSLO_HOST || '127.0.0.1';          // local mode stays on this computer
const PORT = Number(process.env.PORT || 3000);

async function workspace(id, dir, preset, demo) {
  const db = await openDb({ dir });
  await db.exec(SCHEMA);
  if (!(await getLayout(db)).length) await saveLayout(db, demo ? [{ id: 'pipeline', size: 'm' }, { id: 'contacts', size: 'm' }, { id: 'data-health', size: 's' }] : DEFAULT_LAYOUT);
  if (demo) {
    const { rows } = await db.query("select count(*)::int as n from oslo.events where source = 'fixture'");
    if (!rows[0].n) await loadHyperliquidExample(db);
  }
  return { id, db, config: loadConfig(preset), demo };
}
const W = {
  demo: await workspace('demo', process.env.OSLO_DEMO_DIR || path.join(ROOT, '.oslo-demo'), 'hyperliquid', true),
  team: await workspace('team', process.env.OSLO_DATA_DIR || path.join(ROOT, '.oslo-data'), process.env.OSLO_PRESET || (fs.existsSync(path.join(ROOT, 'oslo.config.yaml')) ? undefined : 'my-protocol'), false),
};
const PUB = path.join(ROOT, 'public') + path.sep;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const err = (status, message) => Object.assign(new Error(message), { status });

// ---- settings an agent or a person can change without code
async function getSettings(w) {
  const { rows } = await w.db.query('select key, value from oslo.settings where workspace_id = $1', [WS]);
  return Object.fromEntries(rows.map(r => [r.key, r.value]));
}
async function goalsOf(w) {
  const s = await getSettings(w);
  return (w.config.goals || []).map(g => ({ ...g, name: s[`goal:${g.id}:name`] || g.name, weights: { ...g.weights, ...(s[`goal:${g.id}:weights`] || {}) } }));
}
async function rank(w, goalId, weights) {
  const goal = (await goalsOf(w)).find(g => g.id === goalId) || (await goalsOf(w))[0];
  if (!goal) return { goal: null, rows: [] };
  const facts = await loadFacts(w.db);
  return { goal, rows: evaluate(goal, facts, w.config, weights), facts };
}
async function withPeople(w, rows) {
  const people = await resolvePeople(w.db, rows.map(r => ({ wallet: r.wallet })));
  return rows.map((r, i) => ({ ...r, person: { ...people[i], fit: r.score, fitWhy: r.reasons[0] } }));
}

async function widgetData(w, id, settings = {}) {
  const mod = await loadWidget(id);
  if (!mod) throw err(404, 'no such widget');
  const d = await mod.data(w.db, settings, w.config);
  if (d.rows) {
    const people = await resolvePeople(w.db, d.rows.map(r => r.ref));
    d.rows = d.rows.map((r, i) => ({ person: people[i], meta: r.meta || null, post: r.post || null }));
  }
  return d;
}

async function contactAction(w, b) {
  const by = b.by || 'you';
  let id = b.key;
  if (!id) throw err(400, 'key required');
  if (b.action === 'add' || ((b.action === 'stage' || b.action === 'pic') && /^[xw]:/.test(id))) id = await addContact(w.db, id, by, b.from);
  if (b.action === 'stage') {
    if (!w.config.stages.includes(b.value)) throw err(400, 'unknown stage');
    const { rows } = await w.db.query('select stage from oslo.contacts where workspace_id = $1 and id = $2', [WS, id]);
    if (rows[0] && rows[0].stage !== b.value) {
      await w.db.query('update oslo.contacts set stage = $3 where workspace_id = $1 and id = $2', [WS, id, b.value]);
      await w.db.query('insert into oslo.stage_events (workspace_id, contact_id, from_stage, to_stage, by) values ($1,$2,$3,$4,$5)', [WS, id, rows[0].stage, b.value, by]);
    }
  } else if (b.action === 'pic') {
    await w.db.query('update oslo.contacts set pic = $3 where workspace_id = $1 and id = $2', [WS, id, b.value || null]);
  } else if (b.action === 'note') {
    await w.db.query('update oslo.contacts set notes = $3 where workspace_id = $1 and id = $2', [WS, id, String(b.value || '').slice(0, 4000)]);
  } else if (b.action === 'archive') {
    await w.db.query('update oslo.contacts set opted_out = true where workspace_id = $1 and id = $2', [WS, id]);
  } else if (b.action !== 'add') throw err(400, 'unknown action');
  return personCard(w.db, id);
}

// Everything about one wallet: events with dates, holdings, coverage, and where it stands for every goal.
async function walletEvidence(w, walletId) {
  const goals = await goalsOf(w), facts = await loadFacts(w.db);
  if (!facts.wallets.some(x => x.id === walletId)) throw err(404, 'unknown wallet');
  const standing = goals.map(g => { const all = evaluate(g, facts, w.config); const r = all.find(x => x.wallet === walletId); return { goal: g.id, name: g.name, rule: g.rule, status: r.status, rank: r.rank, of: all.filter(x => x.status === 'eligible').length, score: r.score, parts: r.parts, reasons: r.reasons }; });
  const card = await personCard(w.db, `w:${walletId}`);
  return { ...card, events: (facts.events.get(walletId) || []).slice(0, 50), coverage: facts.coverage.get(walletId) || [], standing, protocol: protocolOf(walletId, facts) };
}

const routes = {
  'GET /api/workspaces': async () => Promise.all(Object.values(W).map(async w => ({ id: w.id, name: w.demo ? 'Hyperliquid demo' : (w.config.product?.name || 'My workspace'),
    label: w.demo ? w.config.product.label : null, wallets: (await w.db.query('select count(*)::int as n from oslo.wallets')).rows[0].n }))),
  'GET /api/config': async (w) => ({ product: w.config.product, stages: w.config.stages, team: w.config.team, workspace: w.id, demo: w.demo, db: w.db.kind, venue: w.config.venue }),
  'GET /api/catalogue': () => catalogue(),
  'GET /api/layout': (w) => getLayout(w.db),
  'POST /api/layout': (w, b) => saveLayout(w.db, b.widgets || []),
  'GET /api/widget': (w, _, u) => widgetData(w, u.searchParams.get('id'), JSON.parse(u.searchParams.get('settings') || '{}')),
  'GET /api/person': (w, _, u) => personCard(w.db, u.searchParams.get('key')),
  'POST /api/person': (w, b) => contactAction(w, b),

  // Goals and ranking. weights in the query = preview without saving.
  'GET /api/goals': async (w) => goalsOf(w),
  'GET /api/rank': async (w, _, u) => {
    const weights = u.searchParams.get('weights') ? JSON.parse(u.searchParams.get('weights')) : null;
    const { goal, rows } = await rank(w, u.searchParams.get('goal'), weights);
    const limit = Math.min(Number(u.searchParams.get('limit') || 5), 200);
    const eligible = rows.filter(r => r.status === 'eligible');
    return { goal, counts: { eligible: eligible.length, unknown: rows.filter(r => r.status === 'unknown').length, excluded: rows.filter(r => r.status === 'excluded').length },
      rows: await withPeople(w, (u.searchParams.get('all') ? rows : eligible).slice(0, limit)) };
  },
  'POST /api/settings': async (w, b) => {
    const ok = /^(goal:[a-z_]+:(weights|name)|groups:order|groups:pinned|groups:names)$/.test(b.key || '');
    if (!ok) throw err(400, 'unknown setting');
    await w.db.query(`insert into oslo.settings (workspace_id, key, value) values ($1,$2,$3) on conflict (workspace_id, key) do update set value = excluded.value, updated_at = now()`, [WS, b.key, JSON.stringify(b.value)]);
    return getSettings(w);
  },
  // Groups: saved views over the same records.
  'GET /api/groups': async (w) => {
    const facts = await loadFacts(w.db), s = await getSettings(w);
    const order = s['groups:order'] || [], pinned = new Set(s['groups:pinned'] || []), names = s['groups:names'] || {};
    const list = (w.config.groups || []).map(g => ({ id: g.id, name: names[g.id] || g.name, rule: g.rule, count: groupRows(g, facts).length, pinned: pinned.has(g.id),
      protocols: g.by === 'protocol' ? [...new Set(groupRows(g, facts).map(x => protocolOf(x.id, facts)).filter(Boolean))] : null }));
    return list.sort((a, b) => (b.pinned - a.pinned) || ((order.indexOf(a.id) + 1 || 99) - (order.indexOf(b.id) + 1 || 99)));
  },
  'GET /api/group': async (w, _, u) => {
    const g = (w.config.groups || []).find(x => x.id === u.searchParams.get('id'));
    if (!g) throw err(404, 'unknown group');
    const { rows, facts } = await rank(w, u.searchParams.get('goal'));
    const members = new Set(groupRows(g, facts).map(x => x.id)), proto = u.searchParams.get('protocol');
    let list = rows.filter(r => members.has(r.wallet) && (!proto || protocolOf(r.wallet, facts) === proto));
    if (g.asset) list.sort((a, b) => held(facts, b.wallet, g.asset) - held(facts, a.wallet, g.asset));
    return { group: { ...g }, rows: await withPeople(w, list) };
  },
  'GET /api/wallet': (w, _, u) => walletEvidence(w, u.searchParams.get('id')),

  // Connectors: same operations for the agent and the page.
  'GET /api/connectors': async (w) => {
    const { rows } = await w.db.query('select * from oslo.connector_runs');
    const run = Object.fromEntries(rows.map(r => [r.connector, r]));
    return [...connectorList().map(c => ({ ...c, run: run[c.id] || null })), { id: 'events-csv', name: 'Event import (CSV)', kind: 'activity', access: 'a file you export', cost: 'free', coverage: 'whatever the file contains', available: true, run: run['events-csv'] || null }];
  },
  'POST /api/connect/hyperliquid': async (w, b) => {
    const addresses = String(b.addresses || '').split(/[\s,]+/).filter(Boolean);
    if (!addresses.length) throw err(400, 'paste at least one 0x address');
    if (b.action === 'import') return hl.importFills(w.db, addresses, { days: Number(b.days) || 180 });
    return hl.preview(addresses, { days: Number(b.days) || 180 });
  },
  // Any connector: { action: 'preview' | 'import' | 'discover', input }. Missing keys are reported, never faked.
  'POST /api/connector': async (w, b) => {
    const c = CONNECTORS[b.id];
    if (!c) throw err(404, 'unknown connector');
    if (missing(c).length && b.id !== 'example-lend') return { items: [], warnings: [`${c.manifest.name} is not connected: add ${missing(c).join(', ')} to app/.env`] };
    if (b.action === 'discover') { if (!c.discover) throw err(400, 'this source has no discovery'); return c.discover({}); }
    if (b.action === 'import') return c.run(w.db, b.input === '__discover__' ? '__discover__' : String(b.input || ''));
    return c.preview(String(b.input || ''));
  },
  'POST /api/events': async (w, b) => {
    const { rows, problems } = parseEvents(String(b.csv || ''));
    if (b.action !== 'import') return { count: rows.length, sample: rows.slice(0, 5), problems };
    const written = await writeEvents(w.db, rows);
    await w.db.query(`insert into oslo.connector_runs (connector, last_success, rows) values ('events-csv', now(), $1) on conflict (connector) do update set last_success = now(), rows = excluded.rows`, [written]);
    return { written, skipped: rows.length - written, problems };
  },
};
const held = (facts, id, asset) => (facts.holdings.get(id) || []).filter(h => h.asset === asset).reduce((s, h) => s + h.amount, 0);

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  const route = routes[`${req.method} ${u.pathname}`];
  try {
    if (route) {
      // Writes only from this page: a browser on another site can't post here.
      const origin = req.headers.origin;
      if (req.method === 'POST' && origin && new URL(origin).host !== req.headers.host) throw err(403, 'cross-origin request refused');
      const w = W[req.headers['x-oslo-workspace'] || u.searchParams.get('ws') || 'demo'];
      if (!w) throw err(400, 'unknown workspace');
      let body = {};
      if (req.method === 'POST') { let s = ''; for await (const c of req) { s += c; if (s.length > 2e6) throw err(413, 'too large'); } body = s ? JSON.parse(s) : {}; }
      const out = await route(w, body, u);
      res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(out));
    }
    const file = path.join(PUB, path.normalize(u.pathname === '/' ? 'index.html' : u.pathname).replace(/^(\.\.[/\\])+/, ''));
    if (!file.startsWith(PUB) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    res.writeHead(e.status || 500, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: e.message }));
  }
}).listen(PORT, HOST, () => console.log(`Oslo on http://127.0.0.1:${PORT} (workspaces: demo, team)`));
