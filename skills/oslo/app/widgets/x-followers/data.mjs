import { WS } from '../../lib/env.mjs';
export async function data(db) {
  const q = (s, p) => db.query(s, p).then(r => r.rows);
  const [[n], rows] = await Promise.all([
    q(`select count(*) filter (where gone_at is null)::int as now,
              count(*) filter (where gone_at is null and first_seen > now() - interval '7 days')::int as new,
              count(*) filter (where gone_at > now() - interval '7 days')::int as gone
         from oslo.x_followers where workspace_id = $1`, [WS]),
    q(`select handle, name, first_seen from oslo.x_followers where workspace_id = $1 and gone_at is null
        order by first_seen desc limit 100`, [WS]),
  ]);
  return { summary: `${n.now.toLocaleString('en-US')} followers · +${n.new} new · −${n.gone} left this week`,
    rows: rows.map(r => ({ ref: { x: r.handle, name: r.name }, meta: 'followed ' + ago(r.first_seen) })) };
}
const ago = d => { const h = (Date.now() - new Date(d)) / 36e5; return h < 24 ? `${Math.max(1, Math.round(h))}h ago` : `${Math.round(h / 24)}d ago`; };
