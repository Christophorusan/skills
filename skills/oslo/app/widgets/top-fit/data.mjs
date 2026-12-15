import { WS } from '../../lib/env.mjs';
export async function data(db) {
  const { rows } = await db.query(
    `select f.wallet_id, f.why from oslo.fit f
      where not exists (select 1 from oslo.contacts c where c.workspace_id = $1 and f.wallet_id = any(c.wallets))
      order by f.score desc limit 50`, [WS]);
  return { summary: `${rows.length} wallets`, rows: rows.map(r => ({ ref: { wallet: r.wallet_id }, meta: r.why })) };
}
