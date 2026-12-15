// Oslo starter server: static page + a small JSON API. No framework.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { openDb } from './lib/db.mjs';
import { WS } from './lib/env.mjs';
import { loadConfig } from './lib/config.mjs';
import { resolvePeople, personCard, addContact } from './lib/people.mjs';
import { catalogue, loadWidget, getLayout, saveLayout } from './lib/widgets.mjs';

const db = await openDb();
const config = loadConfig();
const PUB = new URL('./public/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

async function widgetData(id, settings = {}) {
  const mod = await loadWidget(id);
  if (!mod) throw Object.assign(new Error('no such widget'), { status: 404 });
  const d = await mod.data(db, settings, config);
  if (d.rows) {
    const people = await resolvePeople(db, d.rows.map(r => r.ref));
    d.rows = d.rows.map((r, i) => ({ person: people[i], meta: r.meta || null, post: r.post || null }));
  }
  return d;
}

async function contactAction(b) {
  const by = b.by || 'you';
  let id = b.key;
  if (!id) throw Object.assign(new Error('key required'), { status: 400 });
  if (b.action === 'add' || ((b.action === 'stage' || b.action === 'pic') && /^[xw]:/.test(id))) id = await addContact(db, id, by, b.from);
  if (b.action === 'stage') {
    if (!config.stages.includes(b.value)) throw Object.assign(new Error('unknown stage'), { status: 400 });
    const { rows } = await db.query('select stage from oslo.contacts where workspace_id = $1 and id = $2', [WS, id]);
    if (rows[0] && rows[0].stage !== b.value) {
      await db.query('update oslo.contacts set stage = $3 where workspace_id = $1 and id = $2', [WS, id, b.value]);
      await db.query('insert into oslo.stage_events (workspace_id, contact_id, from_stage, to_stage, by) values ($1,$2,$3,$4,$5)', [WS, id, rows[0].stage, b.value, by]);
    }
  } else if (b.action === 'pic') {
    await db.query('update oslo.contacts set pic = $3 where workspace_id = $1 and id = $2', [WS, id, b.value || null]);
  } else if (b.action === 'note') {
    await db.query('update oslo.contacts set notes = $3 where workspace_id = $1 and id = $2', [WS, id, String(b.value || '').slice(0, 4000)]);
  } else if (b.action === 'archive') {
    // Prefer archiving: the contact leaves every list but keeps its history.
    await db.query('update oslo.contacts set opted_out = true where workspace_id = $1 and id = $2', [WS, id]);
  } else if (b.action !== 'add') throw Object.assign(new Error('unknown action'), { status: 400 });
  return personCard(db, id);
}

const routes = {
  'GET /api/config': async () => ({ product: config.product, stages: config.stages, team: config.team, workspace: WS, db: db.kind }),
  'GET /api/catalogue': () => catalogue(),
  'GET /api/layout': () => getLayout(db),
  'POST /api/layout': b => saveLayout(db, b.widgets || []),
  'GET /api/widget': (_, u) => widgetData(u.searchParams.get('id'), JSON.parse(u.searchParams.get('settings') || '{}')),
  'GET /api/person': (_, u) => personCard(db, u.searchParams.get('key')),
  'POST /api/person': b => contactAction(b),
};

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  const route = routes[`${req.method} ${u.pathname}`];
  try {
    if (route) {
      let body = {};
      if (req.method === 'POST') { let s = ''; for await (const c of req) s += c; body = s ? JSON.parse(s) : {}; }
      const out = await route(body, u);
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
}).listen(process.env.PORT || 3000, () => console.log(`Oslo on http://localhost:${process.env.PORT || 3000} (${db.kind} database, workspace "${WS}")`));
