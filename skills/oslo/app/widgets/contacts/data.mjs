import { WS } from '../../lib/env.mjs';
export async function data(db, settings = {}) {
  const { rows } = await db.query(
    `select id, tags from oslo.contacts where workspace_id = $1 and ($2::text is null or stage = $2) and not opted_out
      order by created_at desc limit 200`, [WS, settings.stage || null]);
  return { summary: `${rows.length} contacts`, rows: rows.map(r => ({ ref: { contact: r.id }, meta: (r.tags || []).join(' · ') })) };
}
