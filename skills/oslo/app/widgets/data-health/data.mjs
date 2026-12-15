export async function data(db, settings = {}) {
  const max = settings.max_hours || 26;
  const { rows } = await db.query('select source, last_success, last_error, error, rows from oslo.source_runs union all select connector as source, last_success, last_error, error, rows from oslo.connector_runs order by source');
  const out = rows.map(r => {
    const h = r.last_success ? (Date.now() - new Date(r.last_success)) / 36e5 : Infinity;
    const failing = r.error && r.last_error && (!r.last_success || new Date(r.last_error) >= new Date(r.last_success));
    return { source: r.source, hours: isFinite(h) ? Math.round(h) : null, ok: h <= max && !failing, error: failing ? r.error : null, rows: r.rows };
  });
  const bad = out.filter(r => !r.ok).length;
  return { summary: !out.length ? 'No imports yet' : bad ? `${bad} of ${out.length} sources stale` : `all ${out.length} sources fresh`, health: out };
}
