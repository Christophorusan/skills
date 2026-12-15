import { timingSafeEqual } from 'node:crypto';
import { WS } from './env.mjs';
import { resolvePeople, walletId } from './people.mjs';
import { writeEvents } from './connectors/events-csv.mjs';

const fail = (status, message) => Object.assign(new Error(message), { status });
const webhookKey = () => process.env.OSLO_PROTOCOL_EVENTS_KEY || '';
const eventCode = /^[a-z0-9][a-z0-9_-]{0,63}$/;

// The inbox follows activity, including repeat connections, independently of the one-time alert.
export async function recentUsers(db) {
  const { rows } = await db.query(`
    with recent as (
      select distinct on (e.wallet_id) e.wallet_id, e.kind, e.at, e.asset, e.venue,
        count(*) filter (where lower(e.kind) = 'wallet_connected') over (partition by e.wallet_id)::int as connections
      from oslo.events e
      join oslo.first_use_rules r on r.workspace_id = $1 and r.venue = lower(e.venue)
      where e.source <> 'fixture'
      order by e.wallet_id, e.at desc, e.event_id
    )
    select * from recent order by at desc, wallet_id limit 50`, [WS]);
  if (!rows.length) return [];
  const people = await resolvePeople(db, rows.map(r => ({ wallet: r.wallet_id })));
  return rows.map((row, i) => ({ ...row, person: people[i] }));
}

export async function firstUseStatus(db, { includeUsers = true } = {}) {
  const [rule, feed] = await Promise.all([
    db.query('select venue, kind, enabled_at, active from oslo.first_use_rules where workspace_id = $1', [WS]),
    db.query(`
      select u.wallet_id, u.venue, e.at, e.kind, e.asset, e.source,
        count(*) over ()::int as count
      from oslo.new_users u join oslo.events e on e.event_id = u.event_id
      where u.workspace_id = $1
      order by u.saved_at desc, u.wallet_id
      limit $2`, [WS, includeUsers ? 100 : 1])
  ]);
  const rows = feed.rows.map(({ count, ...user }) => user);
  const result = {
    rule: rule.rows[0] || null,
    count: feed.rows[0]?.count ?? 0,
    latest: rows[0] || null,
    webhookReady: webhookKey().length >= 24
  };
  if (!includeUsers || !result.count) return { ...result, users: [] };

  const people = await resolvePeople(db, rows.map(user => ({ wallet: user.wallet_id })));
  return { ...result, users: rows.map((user, index) => ({ ...user, person: people[index] })) };
}

export async function saveFirstUseRule(db, body) {
  if (body.active === false) {
    await db.query('update oslo.first_use_rules set active = false where workspace_id = $1', [WS]);
    return firstUseStatus(db);
  }
  const venue = String(body.venue ?? '').trim().toLowerCase();
  const kind = String(body.kind ?? '').trim().toLowerCase();
  if (!eventCode.test(venue) || !eventCode.test(kind)) throw fail(400, 'Enter a protocol and event name using letters, numbers, hyphens or underscores.');
  await db.query(`
    insert into oslo.first_use_rules (workspace_id, venue, kind, enabled_at)
    values ($1, $2, $3, now())
    on conflict (workspace_id) do update set venue = excluded.venue, kind = excluded.kind, active = true,
      enabled_at = case
        when first_use_rules.active and first_use_rules.venue = excluded.venue and first_use_rules.kind = excluded.kind
          then first_use_rules.enabled_at
        else excluded.enabled_at
      end`, [WS, venue, kind]);
  return firstUseStatus(db);
}

export function authorizeProtocolEvents(authorization) {
  const key = webhookKey();
  if (key.length < 24) throw fail(503, 'Set OSLO_PROTOCOL_EVENTS_KEY to a secret of at least 24 characters.');
  const supplied = Buffer.from(String(authorization || ''));
  const expected = Buffer.from('Bearer ' + key);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    throw fail(401, 'Protocol event token required.');
  }
}

export async function ingestProtocolEvents(db, body) {
  const rule = await db.query('select venue from oslo.first_use_rules where workspace_id = $1', [WS]);
  if (!rule.rows.length) throw fail(409, 'Set up the first-use trigger before connecting the protocol event feed.');
  const events = body.events;
  if (!Array.isArray(events) || events.length < 1 || events.length > 100) throw fail(400, 'Send 1 to 100 events.');
  const rows = events.map((event, index) => {
    const id = typeof event?.id === 'string' ? event.id.trim() : '';
    const wallet = typeof event?.wallet === 'string' && !event.wallet.includes(':') ? walletId(event.wallet) : null;
    const venue = String(event?.venue ?? rule.rows[0].venue).trim().toLowerCase();
    const kind = String(event?.kind ?? '').trim().toLowerCase();
    const at = new Date(typeof event?.at === 'string' ? event.at : NaN);
    const usd = event?.usd == null ? null : event.usd;
    const asset = typeof event?.asset === 'string' ? event.asset.trim().slice(0, 32).toUpperCase() : null;
    if (!id || id.length > 200 || !wallet || venue !== rule.rows[0].venue || !eventCode.test(kind)
        || !Number.isFinite(at.getTime()) || at.getTime() > Date.now() + 60_000
        || (usd !== null && (!Number.isFinite(usd) || usd < 0))) {
      throw fail(400, `Event ${index + 1} needs a stable id, valid wallet, connected venue, event name and timestamp. USD is optional.`);
    }
    return { event_id: `webhook:${venue}:${id}`, wallet_id: wallet, venue, kind, at, usd, asset, source: 'protocol webhook' };
  });
  const inserted = [];
  const written = await writeEvents(db, rows, inserted);
  const saved = await db.query('select count(*)::int as count from oslo.new_users where workspace_id = $1 and event_id = any($2)',
    [WS, inserted]);
  return { received: rows.length, written, matchedUsers: saved.rows[0].count };
}
