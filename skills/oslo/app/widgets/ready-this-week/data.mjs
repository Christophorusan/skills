export async function data(db, settings = {}, config = {}) {
  const t = (config.triggers || [])[0] || {};
  const days = settings.days || t.window_days || 7, min = settings.min_usd ?? t.min_notional_usd ?? 0;
  const { rows } = await db.query(
    `select wallet_id, sum(notional_usd)::float as usd, min(ends_at) as ends, string_agg(distinct asset, ', ') as assets, min(venue) as venue
       from oslo.positions where ends_at between now() and now() + make_interval(days => $1)
      group by wallet_id having sum(notional_usd) >= $2 order by usd desc limit 100`, [days, min]);
  return { summary: `${rows.length} wallets · positions ending in ${days} days`,
    rows: rows.map(r => ({ ref: { wallet: r.wallet_id }, meta: `${r.assets} · $${Math.round(r.usd / 1000)}k ends ${new Date(r.ends).toLocaleDateString('en-US', { weekday: 'short' })}` })) };
}
