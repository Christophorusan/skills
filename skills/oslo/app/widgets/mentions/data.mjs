import { WS } from '../../lib/env.mjs';
export async function data(db) {
  const { rows } = await db.query(
    `select id, handle, name, text, likes, views, url, posted_at from oslo.mentions
      where workspace_id = $1 and posted_at > now() - interval '14 days' order by posted_at desc limit 50`, [WS]);
  return { summary: `${rows.length} posts · last 14 days`,
    rows: rows.map(r => ({ ref: { x: r.handle, name: r.name }, post: { text: r.text, likes: r.likes, views: r.views, url: r.url, at: r.posted_at } })) };
}
