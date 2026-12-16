// Both the agent and the UI use this service. A source has at most one scheduled query per workspace.
import { WS } from '../env.mjs';
import { CONNECTORS, list, missing, loadErrors } from './index.mjs';
import { lines, recordRun } from './common.mjs';
import { parseEvents, writeEvents } from './events-csv.mjs';
import { ingestProtocolEvents } from '../first-use.mjs';

const csv = { id: 'events-csv', name: 'Event CSV', kind: 'activity', access: 'Local file', cost: 'Free',
  coverage: 'Dated events in your export. Repeated event IDs are skipped.', available: true };
const sample = 'example-lend';
const live = id => id !== csv.id && id !== sample;
const error = (status, message) => Object.assign(new Error(message), { status });
const key = id => 'sync:' + id;
const offKey = id => 'off:' + id;
const isCustom = id => !!CONNECTORS[id]?.manifest?.custom;
const periods = [0, 15, 60, 360, 1440];

export function connectorService({ db, demo }, { fetchImpl, clock = Date.now } = {}) {
  const busy = new Set();
  async function schedules() {
    const { rows } = await db.query("select key, value from oslo.settings where workspace_id = $1 and key like 'sync:%'", [WS]);
    return Object.fromEntries(rows.map(r => [r.key.slice(5), r.value]));
  }
  async function save(id, query, minutes) {
    const state = { query, minutes, next: minutes ? new Date(clock() + minutes * 60000).toISOString() : null };
    await db.query(`insert into oslo.settings (workspace_id, key, value) values ($1,$2,$3)
      on conflict (workspace_id, key) do update set value = excluded.value, updated_at = now()`, [WS, key(id), JSON.stringify(state)]);
    return state;
  }
  async function describe() {
    const { rows } = await db.query('select * from oslo.connector_runs');
    const runs = new Map(rows.map(r => [r.connector, r]));
    const saved = await schedules();
    const off = new Set((await db.query("select key from oslo.settings where workspace_id = $1 and key like 'off:%' and value = 'true'::jsonb", [WS])).rows.map(r => r.key.slice(4)));
    // A custom connector counts as connected only once one of its events is saved on a person.
    const seen = new Map((await db.query(`select source, count(*)::int as n, max(at) as latest from oslo.events where source = any($1) group by source`,
      [list().filter(c => c.custom).map(c => c.id)])).rows.map(r => [r.source, r]));
    const out = [...list(), csv].map(c => ({
      ...c, run: runs.get(c.id) || null, busy: busy.has(c.id), refresh: saved[c.id] || null,
      periods: live(c.id) && !demo ? periods : [],
      ...(c.custom ? { off: off.has(c.id), verified: !!seen.get(c.id), events: seen.get(c.id)?.n || 0, latest: seen.get(c.id)?.latest || null } : {})
    }));
    return [...out, ...loadErrors.map(e => ({ id: 'broken-' + e.folder, name: e.folder, custom: true, broken: e.error, available: false }))];
  }
  async function file(body, write) {
    const { rows, problems } = parseEvents(String(body.csv ?? body.input ?? ''));
    if (!write) return { count: rows.length, sample: rows.slice(0, 5), problems };
    if (demo) {
      const ids = new Set((await db.query("select distinct wallet_id from oslo.events where source = 'fixture' union select wallet_id from oslo.routes where source = 'fixture'")).rows.map(r => r.wallet_id));
      if (rows.some(r => !ids.has(r.wallet_id))) throw error(400, 'Import real events in My protocol.');
    }
    const written = await writeEvents(db, rows);
    await recordRun(db, csv.id, { rows: written });
    return { written, skipped: rows.length - written, problems };
  }
  function queryFor(c, body) {
    const id = c.manifest.id;
    let input = String(body.input ?? body.addresses ?? '').trim();
    if (body.action === 'discover' && !c.discover) throw error(400, 'Discovery is unavailable for this source.');
    if (id === 'defillama') return { input: input === '__discover__' ? '' : input.slice(0, 100) };
    if (body.action === 'discover' || input === '__discover__') {
      if (!c.discover) throw error(400, 'Discovery is unavailable for this source.');
      return { input: '__discover__' };
    }
    if (id === sample || isCustom(id)) return { input: '' };
    const addresses = [...new Set(lines(input))];
    if (!addresses.length || addresses.length > 20) throw error(400, 'Enter between 1 and 20 addresses.');
    const q = { input: addresses.join('\n') };
    if (id === 'hyperliquid') {
      q.days = Number(body.days ?? 180);
      if (!Number.isInteger(q.days) || q.days < 1 || q.days > 3650) throw error(400, 'Choose a window of 1 to 3,650 days.');
    }
    return q;
  }
  async function preview(c, q) {
    const opts = { fetchImpl, days: q.days };
    if (q.input === '__discover__') return c.discover(opts);
    if (c.manifest.id !== 'hyperliquid') return c.preview(q.input, opts);
    const results = await c.preview(lines(q.input), opts);
    return { results, scope: `Last ${q.days} days · up to 10,000 recent fills per address`,
      warnings: results.filter(r => r.error).map(r => r.address + ' · ' + r.error),
      items: results.filter(r => !r.error).map(r => ({ ...r, title: r.address,
        lines: [`${r.fills} fills · $${r.volume30.toLocaleString('en-US')} over ${Math.min(q.days,30)} days`,
          ...(r.first ? [`First observed ${r.first.toISOString().slice(0,10)} · Latest ${r.last.toISOString().slice(0,10)}`] : []),
          `${r.window.from.toISOString().slice(0,10)} → ${r.window.to.toISOString().slice(0,10)}${r.complete ? '' : ' · partial history'}`,
          ...r.sample.map(f => f.at.toISOString().slice(0,10) + ' · ' + f.detail)] })) };
  }
  async function execute(body) {
    const { id, action = 'preview' } = body;
    if (!['preview','discover','import','schedule','sync','disconnect','reconnect'].includes(action)) throw error(400, 'Unknown action.');
    if (id === csv.id) {
      if (!['preview','import'].includes(action)) throw error(400, 'Event files are manual.');
      return file(body, action === 'import');
    }
    if (!Object.hasOwn(CONNECTORS, id)) throw error(404, 'Unknown connector.');
    const c = CONNECTORS[id];
    if (action === 'disconnect' || action === 'reconnect') {
      if (!isCustom(id) || demo) throw error(400, 'Only connectors built for this workspace can be disconnected here.');
      const offNow = action === 'disconnect';
      await db.query(`insert into oslo.settings (workspace_id, key, value) values ($1,$2,$3)
        on conflict (workspace_id, key) do update set value = excluded.value, updated_at = now()`, [WS, offKey(id), JSON.stringify(offNow)]);
      const last = (await schedules())[id];
      if (offNow && last?.minutes) await save(id, last.query, 0);
      return { id, off: offNow };
    }
    const write = ['import','schedule','sync'].includes(action);
    if (write && isCustom(id)) {
      const off = await db.query("select 1 from oslo.settings where workspace_id = $1 and key = $2 and value = 'true'::jsonb", [WS, offKey(id)]);
      if (off.rows.length) throw error(400, 'This connector is disconnected. Reconnect it first.');
    }
    if (write && (demo || !live(id))) throw error(400, 'Live imports require the team workspace. Sample data stays in the examples.');
    const needs = missing(c);
    if (needs.length && id !== sample && action !== 'schedule') {
      const warning = `Add ${needs.join(', ')} to app/.env and restart Oslo.`;
      if (!write) return { items: [], warnings: [warning] };
      throw error(400, warning);
    }
    if (!write) return preview(c, queryFor(c, body));
    if (busy.has(id)) throw error(409, 'This source is syncing. Please wait for it to finish.');
    busy.add(id);
    try {
      const last = (await schedules())[id];
      if (action !== 'import' && !last) throw error(400, 'Import this source first.');
      if (action === 'schedule') {
        if (!periods.includes(body.minutes) || (body.minutes && needs.length)) throw error(400, 'Refresh interval or access is unavailable.');
        return await save(id, last.query, body.minutes);
      }
      // Recheck after acquiring the lock so a paused or rescheduled run cannot be picked up by an earlier tick.
      if (action === 'sync' && body.due && (last?.next !== body.due || Date.parse(last.next) > clock())) return { skipped: true };
      const q = action === 'import' ? queryFor(c, body) : last.query;
      const same = last && JSON.stringify([last.query.input, last.query.days]) === JSON.stringify([q.input, q.days]);
      const minutes = same ? last.minutes : 0;
      const opts = { days: q.days, fetchImpl, oslo: { ingest: ingestProtocolEvents, recordRun } };
      let result;
      try {
        result = id === 'hyperliquid' ? await c.importFills(db, lines(q.input), opts) : await c.run(db, q.input, opts);
      } catch (e) {
        await recordRun(db, id, { error: e.message });
        throw e;
      } finally {
        if (action === 'sync') await save(id, q, minutes);
      }
      const warnings = result.warnings || result.results?.filter(r => r.error).map(r => r.address + ' · ' + r.error) || [];
      const success = result.written > 0 || result.results?.some(r => !r.error);
      if (action === 'import' && success) await save(id, q, minutes);
      return { ...result, warnings, success: !!success };
    } finally { busy.delete(id); }
  }
  async function tick() {
    for (const [id, state] of Object.entries(await schedules())) {
      if (!state.minutes || !state.next || Date.parse(state.next) > clock() || busy.has(id)) continue;
      try { await execute({ id, action: 'sync', due: state.next }); }
      catch (e) {
        if (e.status === 409) continue;
        // A credential removed between runs stops automatic retries until explicitly re-enabled.
        if (CONNECTORS[id] && missing(CONNECTORS[id]).length) {
          await recordRun(db, id, { error: 'Access missing. Refresh paused.' });
          await save(id, state.query, 0);
        }
      }
    }
  }
  return { describe, execute, tick };
}
