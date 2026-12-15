// Refresh followers from the X API (v2). Needs X_BEARER_TOKEN and x_handle in oslo.config.yaml.
// Marks followers who left (gone_at) instead of deleting them.
import { WS } from '../../lib/env.mjs';
export async function fetchData(db, config) {
  const token = process.env.X_BEARER_TOKEN, handle = (config.x_handle || '').replace(/^@/, '');
  if (!token || !handle) throw new Error('needs X_BEARER_TOKEN and x_handle');
  const get = async url => {
    const r = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
    if (!r.ok) throw new Error(`X API ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return r.json();
  };
  const me = await get(`https://api.x.com/2/users/by/username/${handle}`);
  const seen = [];
  let next = null;
  do {
    const page = await get(`https://api.x.com/2/users/${me.data.id}/followers?max_results=1000&user.fields=public_metrics${next ? '&pagination_token=' + next : ''}`);
    for (const u of page.data || []) {
      seen.push(u.username.toLowerCase());
      await db.query(
        `insert into oslo.x_followers (workspace_id, handle, name, followers) values ($1,$2,$3,$4)
         on conflict (workspace_id, handle) do update set name = excluded.name, followers = excluded.followers, last_seen = now(), gone_at = null`,
        [WS, u.username.toLowerCase(), u.name, u.public_metrics?.followers_count ?? null]);
    }
    next = page.meta?.next_token;
  } while (next);
  if (!seen.length) throw new Error('X returned no followers; not marking anyone as gone');
  await db.query(`update oslo.x_followers set gone_at = now() where workspace_id = $1 and gone_at is null and not (handle = any($2))`, [WS, seen]);
  return seen.length;
}
