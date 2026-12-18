// Oslo starter server: static page + a small JSON API. No framework.
// Two workspaces side by side, like Slack: "demo" (Hyperliquid · Illustrative demo · Synthetic data) and "team"
// (your own data, starts empty). Each has its own local database, so the example never mixes with real records.
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { accessConfig, accessService, permit } from './lib/access.mjs';
import { openDb } from './lib/db.mjs';
import { WS } from './lib/env.mjs';
import { importContacts } from './lib/contacts-import.mjs';
import { loadConfig } from './lib/config.mjs';
import { resolvePeople, personCard, addContact } from './lib/people.mjs';
import { catalogue, loadWidget, getLayout, saveLayout, DEFAULT_LAYOUT } from './lib/widgets.mjs';
import { loadFacts, evaluate, groupRows, protocolOf } from './lib/goals.mjs';
import { matchesAsset } from './lib/connectors/hyperliquid.mjs';
import { seedPaper, marketSnapshot } from './fixtures/paper.mjs';
import { loadHyperliquidExample } from './fixtures/hyperliquid.mjs';
import { connectorService } from './lib/connectors/service.mjs';
import { authorizeProtocolEvents, firstUseStatus, ingestProtocolEvents, recentUsers, saveFirstUseRule } from './lib/first-use.mjs';
import { followUps, working, exportWorkspace, restoreWorkspace, loadSample, removeSample, customerGroups, ranking, weekReport, outreach } from './lib/workspace-views.mjs';
import { SECTORS, sectorOf } from './public/sectors.js';
import { guideStatus, suggestGroups, alertsFeed, signalsFeed, ALERTS } from './lib/guide.mjs';
import { FACTORS } from './lib/workspace-views.mjs';

const access = accessConfig();
// The launcher and shared servers have a single product. Raw server.mjs also
// supports older toolkit installations which use the ranking fixtures directly.
const cryptoOnly = process.env.OSLO_EDITION === 'crypto' || access.shared;
const ROOT = fileURLToPath(new URL('.', import.meta.url));
const SCHEMA = fs.readFileSync(new URL('../references/schema.sql', import.meta.url), 'utf8');
const HOST = process.env.OSLO_HOST || '127.0.0.1';          // local mode stays on this computer
const PORT = Number(process.env.PORT || 3000);

async function workspace(id, dir, preset, demo) {
  const db = await openDb(dir ? { dir } : {});
  await db.exec(SCHEMA);
  if (!(await getLayout(db)).length) await saveLayout(db, demo ? [{ id: 'pipeline', size: 'm' }, { id: 'contacts', size: 'm' }, { id: 'data-health', size: 's' }] : DEFAULT_LAYOUT);
  if (demo) {
    const { rows } = await db.query("select count(*)::int as n from oslo.events where source = 'fixture'");
    const stamped = await db.query("select 1 from oslo.source_runs where source like '%example (synthetic)' and last_success > now() - interval '24 hours'");
    if (!rows[0].n || !stamped.rows.length) await loadHyperliquidExample(db, Date.now(), id === 'lending');
  }
  return { id, db, config: loadConfig(preset), demo, connectors: connectorService({ db, demo }) };
}
const demoDir = process.env.OSLO_DEMO_DIR || path.join(ROOT, '.oslo-demo');
const lendingDir = process.env.OSLO_LENDING_DIR || (process.env.OSLO_DEMO_DIR ? demoDir + '-lending' : path.join(ROOT, '.oslo-lending'));
if (new Set([demoDir, lendingDir, process.env.OSLO_DATA_DIR || path.join(ROOT,'.oslo-data')].map(d => path.resolve(d))).size !== 3)
  throw new Error('Oslo workspaces need separate data directories.');
const W = {
  ...(cryptoOnly ? {} : {
    demo: await workspace('demo', demoDir, 'hyperliquid', true),
    lending: await workspace('lending', lendingDir, 'lending', true),
  }),
  team: await workspace('team', process.env.OSLO_DATA_DIR, process.env.OSLO_PRESET || (process.env.OSLO_CONFIG || fs.existsSync(path.join(ROOT, 'oslo.config.yaml')) ? undefined : 'my-protocol'), false),
};
// A sector's starting stages apply until the team writes its own "stages:" in oslo.config.yaml (the agent's job).
// Stages that contacts already use are always kept, so a sector change never strands anyone.
let paper;
async function paperWorkspace() {
  // Local memory only. Independent of DATABASE_URL and all real workspace files.
  const w = await workspace('paper', 'memory://', 'my-protocol', false);
  w.connectors = connectorService({ db:w.db, demo:true });
  await seedPaper(w);
  return w;
}
async function applySectorStages(w) {
  if (w.demo || w.config._ownStages) return;
  const sector = sectorOf((await getHome(w))?.setup?.sector || (cryptoOnly ? 'crypto' : undefined));
  if (!sector) return;
  const used = (await w.db.query('select distinct stage from oslo.contacts where workspace_id = $1 and stage is not null', [WS])).rows.map(r => r.stage);
  const base=(await getSettings(w))['guide:stages'] || sector.stages;
  const stages = [...base.filter(x => x !== 'excluded'), ...used.filter(x => !base.includes(x) && x !== 'excluded'), 'excluded'];
  w.config.stages = stages;
}
const setSetting = (w, key, value) => w.db.query("insert into oslo.settings (workspace_id, key, value) values ($1,$2,$3) on conflict (workspace_id,key) do update set value=excluded.value, updated_at=now()", [WS, key, JSON.stringify(value)]);
const sectorFor = async w => sectorOf((await getHome(w))?.setup?.sector);
// One local scheduler, independent of the number of widgets or browser tabs.
let focus = null;
let ticking = false;
setInterval(async () => {
  if (ticking) return;
  ticking = true;
  try { await W.team.connectors.tick(); }
  catch { console.warn('Oslo could not check the refresh schedule. Retrying in 30 seconds.'); }
  finally { ticking = false; }
}, 30000).unref();
const PUB = path.join(ROOT, 'public') + path.sep;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const err = (status, message) => Object.assign(new Error(message), { status });
// What a workspace keeps track of, in plain words, and the event that counts as someone's first.
const TRACKS = { orders: ['Orders', 'first_order'], bookings: ['Bookings', 'first_booking'], signups: ['Signups', 'signup'],
  leads: ['Campaign leads', 'lead'], wallets: ['Wallet activity', 'wallet_connected'], other: ['Something else', 'first_event'] };
const slug = v => String(v || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'workspace';
const TEAM_DIR = path.resolve(process.env.OSLO_DATA_DIR || path.join(ROOT, '.oslo-data'));

// ---- settings an agent or a person can change without code
async function getSettings(w) {
  const { rows } = await w.db.query('select key, value from oslo.settings where workspace_id = $1 and key not like \'sync:%\' and key <> \'catalogue:protocols\'', [WS]);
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
  if (access.shared && w.id==='team' && b.action==='pic' && b.value && !(await auth.assignees()).includes(b.value))
    throw err(400,'Choose a teammate who has joined.');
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

async function protocolStatus(db, includeUsers) {
  const status = await firstUseStatus(db, { includeUsers });
  const rule = status.rule;
  if (rule) {
    const { rows } = await db.query(`select max(at) as latest from oslo.events
      where venue = $1 and kind = $2 and source = 'protocol webhook'`, [rule.venue, rule.kind]);
    status.lastWebhook = rows[0].latest;
  }
  return status;
}
const getHome = async w => (await w.db.query("select value from oslo.settings where workspace_id = $1 and key = 'home:layout'", [WS])).rows[0]?.value || null;
const auth = await accessService(W.team.db, access);
const assignable = w => access.shared && w.id==='team' ? auth.assignees() : w.config.team;
const routes = {
  'GET /api/session': (w,b,u,req) => req.user,
  'POST /api/login': (w,b,u,req,res) => auth.login(b.action,b,req,res),
  'GET /api/team': (w,b,u,req) => auth.team(req.user),
  'POST /api/team': (w,b,u,req) => auth.team(req.user,b),
  'POST /api/contacts/import': async (w,b) => {
    if (w.demo) throw err(400, 'Use your own workspace to import contacts.');
    if (!['preview','import'].includes(b.action) || typeof b.csv !== 'string') throw err(400, 'Choose a CSV and preview or import it.');
    return importContacts(w.db, {...w.config,team:await assignable(w)}, b.csv, b.action === 'import');
  },
  'GET /api/workspaces': async selected => selected.id==='paper'
    ? [{id:'paper',name:'Hyperliquid',label:'Fictional data',wallets:(await selected.db.query('select count(*)::int as n from oslo.wallets')).rows[0].n}]
    : Promise.all(Object.values(W).map(async w => ({ id: w.id, name: w.demo ? w.config.product.name : ((await getHome(w))?.setup?.name || w.config.product?.name || 'My workspace'),
    label: w.demo ? w.config.product.label : null, wallets: (await w.db.query('select count(*)::int as n from oslo.wallets')).rows[0].n }))),
  'GET /api/config': async (w) => ({ product: w.config.product, stages: w.config.stages, team: await assignable(w), workspace: w.id, demo: w.demo, db: w.db.kind, venue: w.config.venue }),
  'GET /api/home': getHome,
  'POST /api/home': async (w, b) => {
    const p = b.prefs;
    if (!p || !Array.isArray(p.widgets) || p.widgets.length > 24 || !Array.isArray(p.channels) || p.channels.length > 40 || typeof p.zone !== 'string' || p.zone.length > 64) throw err(400, 'invalid home layout');
    let firstRule = null;
    if (p.setup !== undefined) {
      const x = p.setup, sources = x?.sources ?? [];
      if (x?.activation && !['wallet_connected','trade','fill','deposit','swap','stake','signup','borrow'].includes(x.activation))
        throw err(400, 'Choose a valid activation event.');
      const track = x?.track ?? (x?.goal ? 'wallets' : null);
      let website = typeof x?.website === 'string' ? x.website.trim() : '';
      if (website && !/^https?:\/\//i.test(website)) website = 'https://' + website;
      if (website) { try { const u = new URL(website); if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) throw 0; website = u.href.replace(/\/$/, ''); } catch { throw err(400, 'Check the website address, or leave it empty.'); } }
      if (w.demo || !x || (cryptoOnly && (x.sector!=='crypto' || track!=='wallets')) || typeof x.name !== 'string' || !x.name.trim() || x.name.length > 48 || website.length > 200 ||
        !Object.hasOwn(TRACKS, track) || (x.goal !== undefined && !['arrivals','prospects','contacts'].includes(x.goal)) ||
        (x.about != null && (typeof x.about !== 'string' || x.about.length > 140)) ||
        (x.first !== undefined && x.first !== null && !['leads','followups','working'].includes(x.first)) ||
        (x.ideal !== undefined && x.ideal !== null && (typeof x.ideal !== 'string' || x.ideal.length > 280)) ||
        (x.sector != null && !sectorOf(x.sector)) || (x.kind != null && (typeof x.kind !== 'string' || x.kind.length > 40)) ||
        !Array.isArray(sources) || sources.length > 20 || !sources.every(id => typeof id === 'string' && /^[a-z0-9-]{1,48}$/.test(id)))
        throw err(400, 'Check your workspace name, website and what you want to keep track of.');
      const known = new Set((await w.connectors.describe()).map(c=>c.id));
      p.setup = { name: x.name.trim(), activation:x.activation || null, website: website || null, track, about: (x.about || '').trim() || null,
        goal: x.goal || (track === 'wallets' ? 'arrivals' : 'contacts'),
        sources: [...new Set(sources.filter(id=>known.has(id)))], hidden: !!x.hidden,
        first: x.first || null, ideal: (x.ideal || '').trim() || null, sector: x.sector || null, kind: (x.kind || '').trim() || null };
      // The first time a workspace says what it tracks, Oslo starts listening for that first event.
      // An existing trigger (for example a protocol's wallet connections) is never replaced here.
      const previous = (await getHome(w))?.setup;
      const existing = await w.db.query('select venue,kind from oslo.first_use_rules where workspace_id = $1', [WS]);
      if (!existing.rows.length) firstRule = { venue: slug(p.setup.name), kind: x.activation || TRACKS[track][1] };
      else if (x.activation && previous?.activation !== x.activation && existing.rows[0].kind !== x.activation)
        firstRule = {venue:existing.rows[0].venue,kind:x.activation};
    }
    const widget = /^(next|contacts|people|arrivals|clock|active|exposure|crossover|unassigned|assigned|trades|deposits|stakes|borrows|ch-[a-z0-9]+)$/;
    if (!p.widgets.every(x => typeof x === 'string' && widget.test(x)) || new Set(p.widgets).size !== p.widgets.length) throw err(400, 'invalid home widgets');
    const ids = new Set();
    for (const c of p.channels) {
      if (!c || typeof c.id !== 'string' || !/^ch-[a-z0-9]+$/.test(c.id) || ids.has(c.id) || typeof c.name !== 'string' || !c.name.trim() || c.name.length > 40 || !['all','first','active','exposure','crossover','unassigned','assigned','trades','deposits','stakes','borrows','manual','group'].includes(c.filter) || !Array.isArray(c.ids) || c.ids.length > 100 || !c.ids.every(x => typeof x === 'string')) throw err(400, 'invalid home channel');
      ids.add(c.id);
    }
    await w.db.query("insert into oslo.settings (workspace_id, key, value) values ($1,'home:layout',$2) on conflict (workspace_id,key) do update set value=excluded.value, updated_at=now()", [WS, JSON.stringify(p)]);
    if (firstRule) await saveFirstUseRule(w.db, firstRule);
    if (p.setup) await applySectorStages(w);
    return { saved: true, stages: w.config.stages };
  },
  // One call for a coding agent on this computer: is this the real workspace, is it saved, and what's in it.
  'GET /api/focus': async w => !access.shared && w.id==='team' && focus && Date.now()-focus.at<30000 ? focus : {},
  'POST /api/focus': async (w,b,u,req) => {
    if(access.shared || w.id!=='team' || req.user.role!=='owner') throw err(403,'Local owner only.');
    if(!['guide','home','contacts','outreach','explore','backend','analytics','reports','arrivals','savedContacts'].includes(b.page)) throw err(400,'Unknown page.');
    return focus={page:b.page,at:Date.now()};
  },
  'GET /api/analytics': async (w,b,u) => {
    const days=u.searchParams.get('days')==='7'?7:30;
    const {rows}=await w.db.query(`
      with activity as (
        select e.wallet_id, e.at, lower(e.kind) as kind, e.usd
        from oslo.events e join oslo.first_use_rules r on r.workspace_id=$1 and r.venue=lower(e.venue)
        where e.source <> 'fixture' and e.at between now()-$2::int * interval '1 day' and now()
      )
      select wallet_id, count(*) over () - 1 as active, count(*)::int as events, max(at) as latest,
        count(*) filter(where kind in ('trade','fill'))::int as trades,
        count(*) filter(where kind in ('trade','fill') and usd is null)::int as missing,
        sum(usd) filter(where kind in ('trade','fill')) as volume
      from activity group by grouping sets ((),(wallet_id))
      order by grouping(wallet_id) desc, volume desc nulls last, wallet_id limit 21`,[WS,days]);
    const wallets=rows.filter(r=>r.wallet_id!=null);
    return {days,total:rows.find(r=>r.wallet_id==null),active:Number(rows[0].active),wallets};
  },
  'GET /api/agent': async (w, _, u, req) => agentReport(w, req, u.searchParams.get('details') === '1'),
  'GET /api/contacts': async w => (await w.db.query(`select id, name, email, phone, wallets, x_handle, company, source, stage, pic as owner, tags, opted_out, last_activity_at, created_at
    from oslo.contacts where workspace_id = $1 order by created_at desc limit 1000`, [WS])).rows,
  'GET /api/sectors': async () => cryptoOnly ? [sectorOf('crypto')] : SECTORS,
  'GET /api/customer-groups': async w => customerGroups(w.db, await sectorFor(w), (await getSettings(w))['guide:groups'] || []),
  // Setup guide: chapter status, Organize (what matters + groups), triggers, signals, finish.
  'GET /api/guide': async (w, _, u, req) => {
    const s = await getSettings(w), r = await agentReport(w, req, false);
    const tool = (await w.db.query(`select count(*)::int as n from oslo.events e
      join oslo.first_use_rules r on r.workspace_id=$1 and r.venue=lower(e.venue) and r.kind=lower(e.kind)
      where coalesce(e.source,'') not in ('sample','fixture')`,[WS])).rows[0].n;
    return guideStatus({ storage: r.workspace.storage, agent: s['agent:last_check'] || null, counts: r.counts, settings: s,
      connectors: await w.connectors.describe(), events: { tool } });
  },
  'POST /api/guide': async (w, b) => { if (w.demo || !['finish','reopen'].includes(b.action)) throw err(400, 'Finish or reopen the guide.'); await setSetting(w, 'guide:done', b.action === 'finish'); return { done: b.action === 'finish' }; },
  'POST /api/stages': async (w,b) => {
    if(w.demo || w.config._ownStages) throw err(409, 'The workspace configuration file manages these stages.');
    const stages = b.stages;
    if(!Array.isArray(stages) || stages.length<2 || stages.length>16 || stages.some(t=>typeof t!=='string' || !/^[a-z][a-z0-9_]{0,29}$/.test(t)) ||
       !stages.includes('prospect') || (!stages.includes('activated') && !stages.includes('converted')) || new Set(stages).size!==stages.length)
      throw err(400,'Use up to 16 unique stages. Keep Prospect and Converted or an existing Activated stage.');
    const used = await w.db.query('select distinct stage from oslo.contacts where workspace_id=$1',[WS]);
    if(used.rows.some(r=>r.stage!=='excluded'&&!stages.includes(r.stage))) throw err(409,'Move contacts out of a stage before removing it.');
    const next=[...stages.filter(t=>t!=='excluded'),'excluded'];
    await setSetting(w,'guide:stages',next);
    await applySectorStages(w);
    return {stages:w.config.stages};
  },
  'GET /api/organize': async w => { const s = await getSettings(w), saved = s['guide:groups'] || [];
    return { factors: FACTORS, priority: s['guide:priority'] || null, groups: saved, ...(await suggestGroups(w.db, saved)) }; },
  'POST /api/organize': async (w, b) => {
    if (w.demo) throw err(400, 'The examples are read-only.');
    const s = await getSettings(w), saved = s['guide:groups'] || [];
    if (b.action === 'priority') {
      const f = b.factors;
      if (!Array.isArray(f) || !f.length || f.length > 3 || !f.every(x => Object.hasOwn(FACTORS, x)) || (b.source != null && (typeof b.source !== 'string' || b.source.length > 60))) throw err(400, 'Choose 1 to 3 things that matter.');
      await setSetting(w, 'guide:priority', { factors: [...new Set(f)], source: b.source || null }); return { saved: true };
    }
    if (b.action === 'addGroup') {
      const g = b.group;
      if (!g || !['source','tag','stage','noowner','owner','company','unreachable'].includes(g.field) || typeof g.name !== 'string' || !g.name.trim() || g.name.length > 40 || (g.value != null && (typeof g.value !== 'string' || g.value.length > 60)) || saved.length >= 30) throw err(400, 'Check the group.');
      const id = 'g-' + Math.random().toString(36).slice(2, 9);
      await setSetting(w, 'guide:groups', [...saved, { id, field: g.field, value: g.value ?? null, name: g.name.trim(), about: (g.about || '').slice(0, 120) || null }]); return { id };
    }
    if (b.action === 'removeGroup') { await setSetting(w, 'guide:groups', saved.filter(g => g.id !== b.id)); return { removed: saved.length - saved.filter(g => g.id !== b.id).length }; }
    throw err(400, 'Unknown action.');
  },
  'GET /api/alerts': async w => alertsFeed(w.db, (await getSettings(w))['guide:alerts'] || [], await sectorFor(w)),
  'POST /api/alerts': async (w, b) => { if (w.demo || !Array.isArray(b.on) || !b.on.every(x => Object.hasOwn(ALERTS, x))) throw err(400, 'Choose from the listed alerts.'); await setSetting(w, 'guide:alerts', [...new Set(b.on)]); return { on: b.on }; },
  'GET /api/signals': async w => signalsFeed(w.db, await sectorFor(w)),
  'GET /api/ranking': async (w, _, u) => { const by = u.searchParams.get('by') || 'value', list = u.searchParams.get('list') || 'customers';
    if (!['value','recent','risk'].includes(by) || !['customers','prospects','priority'].includes(list)) throw err(400, 'Rank customers by value, recent or risk, or list prospects or priority.');
    const pr = (await getSettings(w))['guide:priority'] || {};
    return ranking(w.db, { by, list, factors: pr.factors || [], source: pr.source }, await sectorFor(w)); },
  'GET /api/outreach': async (w, _, u) => { const st = await getSettings(w), pr = st['guide:priority'] || {};
    const segment = String(u.searchParams.get('segment') || 'everyone').slice(0, 80), stage = u.searchParams.get('stage') ? String(u.searchParams.get('stage')).slice(0, 40) : null;
    return outreach(w.db, { segment, stage, factors: pr.factors || [], source: pr.source, saved: st['guide:groups'] || [] }, await sectorFor(w)); },
  'GET /api/hyperliquid-example': async w => {
    if (w.id !== 'paper') throw err(404, 'Available in the Hyperliquid example.');
    const {rows} = await w.db.query(
      "select wallet_id, asset, usd, at from oslo.events where venue='hyperliquid' and kind='trade' and at >= now()-interval '7 days' order by at desc");
    return { snapshot: marketSnapshot, trades: rows, traders: new Set(rows.map(row => row.wallet_id)).size,
      volume: rows.reduce((sum,row) => sum + Number(row.usd),0) };
  },
  'GET /api/week': async w => weekReport(w.db, await sectorFor(w)),
  'GET /api/followups': async (w, _, u) => followUps(w.db, { limit: Math.min(50, Math.max(1, Number(u.searchParams.get('limit')) || 3)) }),
  'GET /api/working': async (w, _, u) => { const v = u.searchParams.get('window') || '90';
    if (!['30','90','365','all'].includes(v)) throw err(400, 'Choose 30, 90 or 365 days, or all.'); return working(w.db, { window: v === 'all' ? 'all' : Number(v) }); },
  'GET /api/export': async w => { if (w.demo) throw err(400, 'Export your own workspace.'); return exportWorkspace(w.db, (await getHome(w))?.setup?.name); },
  'POST /api/restore': async (w, b) => { if (w.demo) throw err(400, 'Restore into your own workspace.'); return restoreWorkspace(w.db, b.data); },
  'POST /api/sample': async (w, b) => {
    if (cryptoOnly || (await getHome(w))?.setup?.sector === 'crypto' || !(await getHome(w))?.setup)
      throw err(400, 'Use the separate Hyperliquid demo.');
    if (w.demo) throw err(400, 'The examples already use sample data.');
    if (b.action === 'remove') return removeSample(w.db);
    if (b.action !== 'load') throw err(400, 'Load or remove the sample.');
    return loadSample(w.db, { importContacts, ingest: ingestProtocolEvents, config: w.config });
  },
  'POST /api/agent-check': async (w, b) => { if (b.action !== 'forget') throw err(400, 'Unknown action.');
    await w.db.query("delete from oslo.settings where workspace_id = $1 and key = 'agent:last_check'", [WS]); return { forgotten: true }; },
  'GET /api/agent-check': async w => w.demo ? null : (await w.db.query("select value from oslo.settings where workspace_id = $1 and key = 'agent:last_check'", [WS])).rows[0]?.value || null,
  'GET /api/catalogue': () => catalogue(),
  'GET /api/layout': (w) => getLayout(w.db),
  'POST /api/layout': (w, b) => saveLayout(w.db, b.widgets || []),
  'GET /api/widget': (w, _, u) => widgetData(w, u.searchParams.get('id'), JSON.parse(u.searchParams.get('settings') || '{}')),
  'GET /api/person': (w, _, u) => personCard(w.db, u.searchParams.get('key')),
  'POST /api/person': (w,b,u,req) => contactAction(w, access.shared ? {...b, by:req.user.email || 'agent'} : b),
  // Delete contacts (selected rows in Contacts, or an agent). Removes the contacts and their stage history. Their past
  // events stay, so totals don't change silently; a backup (GET /api/export) is the way back.
  'POST /api/contacts/delete': async (w, b) => {
    if (w.demo) throw err(400, 'The examples are read-only.');
    const ids = b.ids;
    if (!Array.isArray(ids) || !ids.length || ids.length > 1000 || !ids.every(x => typeof x === 'string' && x.length <= 64)) throw err(400, 'Choose 1 to 1000 contacts to delete.');
    const { rows } = await w.db.query('delete from oslo.contacts where workspace_id = $1 and id::text = any($2) returning id', [WS, ids]);
    await w.db.query('delete from oslo.stage_events where workspace_id = $1 and contact_id::text = any($2)', [WS, rows.map(r => String(r.id))]);
    return { deleted: rows.length };
  },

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
    if (g.asset && g.by !== 'event') list.sort((a, b) => held(facts, b.wallet, g.asset) - held(facts, a.wallet, g.asset));
    if (g.id === 'top_hype') {
      const volume = id => (facts.events.get(id) || []).filter(x => x.venue === 'hyperliquid' && x.kind === 'fill' && matchesAsset(x, 'HYPE') && Date.now() - x.at < 30 * 864e5).reduce((a,x) => a+x.usd,0);
      list = list.map(x => ({ ...x, volume: volume(x.wallet) })).sort((a,b) => b.volume - a.volume);
    }
    if (g.asset && g.by !== 'event') list = list.map(x => ({ ...x, balance: held(facts, x.wallet, g.asset) }));
    return { group: { ...g }, rows: await withPeople(w, list) };
  },
  'GET /api/spotlight': async w => {
    if (!w.demo) return null;
    const { rows } = await rank(w, w.id === 'demo' ? 'bring_back' : 'first_deposit');
    const best = rows.find(x => x.rank === 1);
    if (!best) return null;
    const { standing, protocol } = await walletEvidence(w, best.wallet);
    return { wallet: best.wallet, label: best.label, protocol: protocol || best.chain, standing };
  },
  'GET /api/wallet': (w, _, u) => walletEvidence(w, u.searchParams.get('id')),

  // Connectors: same operations for the agent and the page.
  'GET /api/connectors': w => w.connectors.describe(),
  // Sources, read-only: every source that has sent records into this workspace, with a count and the latest.
  'GET /api/sources': async w => ({ sources: (await w.db.query("select coalesce(source,'api') as source, count(*)::int as records, max(at) as latest from oslo.events group by 1 order by 3 desc nulls last")).rows }),
  'GET /api/protocols': async w => (await w.db.query("select value from oslo.settings where workspace_id = $1 and key = 'catalogue:protocols'", [WS])).rows[0]?.value || null,
  'POST /api/connector': (w, b) => w.connectors.execute(b),
  'POST /api/connect/hyperliquid': async (w, b) => {
    const result = await w.connectors.execute({ ...b, id: 'hyperliquid' });
    return b.action === 'import' ? result : result.results;
  },
  'POST /api/events': (w, b) => w.connectors.execute({ ...b, id: 'events-csv' }),
  'GET /api/users': (w) => w.demo ? [] : recentUsers(w.db),
  'GET /api/triggers/first-use': (w, _, u) => w.demo
    ? { rule: null, count: 0, users: [], webhookReady: false }
    : w.id === 'paper'
      ? firstUseStatus(w.db, { includeUsers: !u.searchParams.has('summary') }).then(status => ({ ...status, webhookReady: false }))
      : protocolStatus(w.db, !u.searchParams.has('summary')),
  'POST /api/triggers/first-use': (w, b) => {
    if (w.demo) throw err(400, 'Set up triggers in your protocol workspace.');
    return saveFirstUseRule(w.db, b);
  },
  'POST /api/protocol-events': (_, b) => ingestProtocolEvents(W.team.db, b),
};
async function agentReport(w, req, details = false) {
  if (w.demo) throw err(400, 'Ask about the team workspace: add the header x-oslo-workspace: team.');
  const q = (sql, params = [WS]) => w.db.query(sql, params).then(r => r.rows);
  const home = await getHome(w), setup = home?.setup || null;
  const [[counts], rule, contacts, events] = await Promise.all([
    q(`select (select count(*)::int from oslo.contacts where workspace_id = $1 and not opted_out) as contacts,
      (select count(*)::int from oslo.events where source <> 'fixture') as events,
      (select count(*)::int from oslo.new_users where workspace_id = $1) as first_events`),
    q('select venue, kind, active, enabled_at from oslo.first_use_rules where workspace_id = $1'),
    q(`select id, name, email, phone, x_handle as x, stage, pic, tags, created_at from oslo.contacts
       where workspace_id = $1 and not opted_out order by created_at desc limit 5`),
    q(`select event_id, wallet_id as customer, venue, kind, asset as item, usd as amount, at, source from oslo.events
       where source <> 'fixture' order by at desc limit 5`, []),
  ]);
  const people = events.length ? await resolvePeople(w.db, events.map(e => ({ wallet: e.customer }))) : [];
  const origin = access.origin || 'http://' + (req.headers.host || `127.0.0.1:${PORT}`);
  const agent = req.url?.split('?')[0]==='/api/agent' && (!access.shared || req.user?.agent) && req.headers['x-oslo-agent'];
  if (agent) await w.db.query(`insert into oslo.settings (workspace_id, key, value) values ($1,'agent:last_check',$2)
    on conflict (workspace_id, key) do update set value = excluded.value, updated_at = now()`,
    [WS, JSON.stringify({ at: new Date().toISOString(), agent: String(agent).slice(0, 60), contacts: counts.contacts, events: counts.events })]);
  return {
    oslo: true, shared:access.shared, simulated: w.id==='paper', url: origin + '/?ws='+(w.id==='paper'?'demo':'team')+'&view=users',
    workspace: { id: w.id, name: setup?.name || null, website: setup?.website || null, tracking: setup ? TRACKS[setup.track]?.[0] : null,
      sector: sectorOf(setup?.sector)?.name || null, kind: setup?.kind || null, people: sectorOf(setup?.sector)?.people || null, stages: w.config.stages,
      saved: !!setup, storage: w.db.kind === 'local' ? { kind: 'local', dir: w.id==='paper'?'temporary demo':TEAM_DIR } : { kind: 'postgres' } },
    firstEvent: rule[0] ? { source: rule[0].venue, event: rule[0].kind, active: rule[0].active, since: rule[0].enabled_at } : null,
    counts,
    // Names and emails only when asked for (?details=1). A check needs the name and counts, nothing personal.
    ...(details ? { contacts, recentEvents: events.map((e, i) => ({ ...e, person: people[i]?.name || null, contactId: people[i]?.contactId || null })) }
      : { details: 'Add ?details=1 to include the latest 5 contacts and events. Ask the user first.' }),
    send: { endpoint: origin + '/api/protocol-events', auth: 'Bearer OSLO_PROTOCOL_EVENTS_KEY from app/.env (never paste it in chat)', ready: (process.env.OSLO_PROTOCOL_EVENTS_KEY || '').length >= 24,
      example: rule[0] ? { events: [{ id: 'event-1001', customer: 'protocol:example-account', venue: rule[0].venue, kind: rule[0].kind, asset: 'ETH', usd: 250, at: new Date().toISOString() }] } : null },
    verified: !!setup && counts.contacts + counts.events > 0 ? 'Workspace saved and holds records.' : setup ? 'Workspace saved. No records yet.' : 'No workspace saved yet. Open the URL and finish setup.',
  };
}
const held = (facts, id, asset) => (facts.holdings.get(id) || []).filter(h => h.asset === asset).reduce((s, h) => s + h.amount, 0);

await applySectorStages(W.team);
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Content-Type-Options','nosniff');
  const route = routes[`${req.method} ${u.pathname}`];
  try {
    const host = req.headers.host;
    if (!access.shared && !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host||'')) throw err(403,'Use localhost to open Oslo.');
    if (route) {
      const origin = req.headers.origin;
      if (origin && origin !== (access.origin || 'http://'+host)) throw err(403,'Cross-origin request refused.');
      if (req.headers['sec-fetch-site']==='cross-site') throw err(403,'Cross-site request refused.');
      const webhook = u.pathname === '/api/protocol-events';
      if (webhook) authorizeProtocolEvents(req.headers.authorization);
      const publicRoute = ['/api/login','/api/session'].includes(u.pathname);
      const requested = req.headers['x-oslo-workspace'] || u.searchParams.get('ws') || (webhook || publicRoute || cryptoOnly ? 'team' : 'demo');
      if (cryptoOnly && requested !== 'team') throw err(404,'This installation only serves your team.');
      const id = requested;
      if (webhook && id !== 'team') throw err(403,'Use the team endpoint.');
      if (!webhook) {
        req.user=await auth.session(req);
        if (!publicRoute && !req.user.role) throw err(401,'Sign in to open this workspace.');
      }
      if (id==='paper' && req.method==='POST' && !['/api/organize','/api/alerts','/api/guide','/api/home','/api/person','/api/settings','/api/stages','/api/login'].includes(u.pathname))
        throw err(403,'Switch to your workspace to connect data.');
      const w = id === 'paper' ? await (paper ||= paperWorkspace()) : Object.hasOwn(W,id) && W[id];
      if (!w) throw err(400, 'unknown workspace');
      let body = {};
      if (req.method === 'POST') { let s = ''; for await (const c of req) { s += c; if (s.length > (u.pathname === '/api/restore' ? 50e6 : 2e6)) throw err(413, 'too large'); } body = s ? JSON.parse(s) : {}; }
      if (!webhook && !publicRoute) permit(req.user,req.method,u.pathname,body);
      const out = await route(w, body, u, req, res);
      res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(out));
    }
    const file = path.join(PUB, path.normalize(u.pathname === '/' ? 'index.html' : u.pathname).replace(/^(\.\.[/\\])+/, ''));
    if (!file.startsWith(PUB) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    res.writeHead(e.status || 500, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: access.shared && !e.status ? 'Request failed. Check your server configuration.' : e.message }));
  }
}).listen(PORT, HOST, () => console.log(`Oslo on http://127.0.0.1:${PORT} (${cryptoOnly?'team':'toolkit'})`));
