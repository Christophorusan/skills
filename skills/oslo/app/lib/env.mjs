// Tiny .env loader (no dependency). Values already in the environment win.
import fs from 'node:fs';
const file = new URL('../.env', import.meta.url);
if (fs.existsSync(file)) {
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
export const WS = process.env.OSLO_WORKSPACE || 'default';
