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
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
export const CONNECTORS = { hyperliquid, ethereum, solana, bitcoin, defillama, arkham, nansen, 'example-lend': exampleLend };

// Connectors your agent builds live in lib/connectors/custom/<id>/ (or OSLO_CONNECTORS_DIR) and load at startup.
// A broken one is reported, never fatal: the rest of Oslo keeps working.
export const CUSTOM_DIR = process.env.OSLO_CONNECTORS_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), 'custom');
export const loadErrors = [];
for (const name of fs.existsSync(CUSTOM_DIR) ? fs.readdirSync(CUSTOM_DIR).sort() : []) {
  const file = path.join(CUSTOM_DIR, name, 'connector.mjs');
  if (name.startsWith('.') || !fs.existsSync(file)) continue;
  try {
    const mod = await import(pathToFileURL(file).href);
    const id = mod.manifest?.id;
    if (!/^[a-z][a-z0-9_-]{1,31}$/.test(id || '') || CONNECTORS[id] || typeof mod.run !== 'function' || typeof mod.preview !== 'function')
      throw new Error('needs a unique lowercase manifest.id, preview() and run()');
    CONNECTORS[id] = { ...mod, manifest: { ...mod.manifest, custom: true, builtBy: mod.manifest.builtBy || 'agent' } };
  } catch (e) { loadErrors.push({ folder: name, error: String(e.message || e).slice(0, 200) }); }
}
export const missing = (c) => (c.manifest.needs || []).filter((k) => !process.env[k]);
export function list() {
  return Object.values(CONNECTORS).map((c) => ({ ...c.manifest, available: c.manifest.id === 'example-lend' ? true : !missing(c).length, missing: missing(c) }));
}
