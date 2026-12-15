// Refresh mentions from the X API (v2 recent search, last 7 days). Needs X_BEARER_TOKEN and x_handle.
import { WS } from '../../lib/env.mjs';
export async function fetchData(db, config) {
  const token = process.env.X_BEARER_TOKEN, handle = (config.x_handle || '').replace(/^@/, '');
  if (!token || !handle) throw new Error('needs X_BEARER_TOKEN and x_handle');
  const q = encodeURIComponent(`@${handle} -from:${handle} -is:retweet`);
  const r = await fetch(`https://api.x.com/2/tweets/search/recent?query=${q}&max_results=100&tweet.fields=public_metrics,created_at&expansions=author_id&user.fields=username,name`,
    { headers: { authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`X API ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  const users = new Map((j.includes?.users || []).map(u => [u.id, u]));
  for (const t of j.data || []) {
    const u = users.get(t.author_id) || {};
    await db.query(
      `insert into oslo.mentions (workspace_id, id, handle, name, text, likes, views, url, posted_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       on conflict (workspace_id, id) do update set likes = excluded.likes, views = excluded.views`,
      [WS, t.id, (u.username || '').toLowerCase(), u.name, t.text, t.public_metrics?.like_count ?? 0,
       t.public_metrics?.impression_count ?? null, `https://x.com/${u.username}/status/${t.id}`, t.created_at]);
  }
  return (j.data || []).length;
}
