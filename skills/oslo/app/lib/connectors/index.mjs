// Connector registry: the page and the agent use the same list and the same three operations.
//   preview(input) -> 5-ish rows, nothing written · run(db, input) -> writes · discover() where supported
import * as hyperliquid from './hyperliquid.mjs';
import * as ethereum from './ethereum.mjs';
import * as solana from './solana.mjs';
import * as bitcoin from './bitcoin.mjs';
import * as defillama from './defillama.mjs';
import * as arkham from './arkham.mjs';
import * as nansen from './nansen.mjs';
import * as exampleLend from './_template/connector.mjs';
export const CONNECTORS = { hyperliquid, ethereum, solana, bitcoin, defillama, arkham, nansen, 'example-lend': exampleLend };
export const missing = (c) => (c.manifest.needs || []).filter((k) => !process.env[k]);
export function list() {
  return Object.values(CONNECTORS).map((c) => ({ ...c.manifest, available: c.manifest.id === 'example-lend' ? true : !missing(c).length, missing: missing(c) }));
}
