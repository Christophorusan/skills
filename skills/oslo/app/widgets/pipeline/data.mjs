import { WS } from '../../lib/env.mjs';
export async function data(db, settings, config) {
  const q = (s, p) => db.query(s, p).then(r => r.rows);
  const [counts, moved] = await Promise.all([
    q('select stage, count(*)::int as n from oslo.contacts where workspace_id = $1 group by stage', [WS]),
    q(`select distinct on (contact_id) contact_id, from_stage, to_stage, at from oslo.stage_events
        where workspace_id = $1 and at > now() - interval '7 days' and from_stage is not null order by contact_id, at desc`, [WS]),
  ]);
  const m = Object.fromEntries(counts.map(c => [c.stage, c.n]));
  return { summary: `${moved.length} moved this week`, stages: config.stages.map(s => ({ stage: s, n: m[s] || 0 })),
    rows: moved.map(r => ({ ref: { contact: r.contact_id }, meta: `${r.from_stage} → ${r.to_stage}` })) };
}
