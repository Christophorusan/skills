#!/usr/bin/env node
// Oslo launcher: one command from an installed skill to a running app with the Hyperliquid example.
//   node <skill>/scripts/launch.mjs              start (or reuse) Oslo and print its local URL
//   node <skill>/scripts/launch.mjs --restart    restart the server (code updated, data kept)
//   node <skill>/scripts/launch.mjs --stop       stop it
//   --dir <path>                                 where the working copy lives (default: ~/oslo, or OSLO_HOME)
// Safe to run again: your workspace data (.oslo-data, .oslo-demo, .env, oslo.config.yaml) is never overwritten.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const opt = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : null; };
const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOME = path.resolve(opt('--dir') || process.env.OSLO_HOME || path.join(os.homedir(), 'oslo'));
const APP = path.join(HOME, 'app');
const PIDFILE = path.join(HOME, '.oslo.pid'), LOG = path.join(HOME, 'oslo.log');
const KEEP = new Set(['node_modules', '.oslo-data', '.oslo-demo', '.env', 'oslo.config.yaml']);
const say = (m) => console.log(m);
const die = (m) => { console.error('Oslo: ' + m); process.exit(1); };
function links(port) {
  const base = 'http://127.0.0.1:' + port;
  say('Open the Hyperliquid example: ' + base + '/?ws=demo&view=users');
  say('Open My protocol: ' + base + '/?ws=team');
}

// 1. Node and npm
const major = Number(process.versions.node.split('.')[0]);
if (major < 20) die(`Node ${process.versions.node} is too old; install Node 20 or newer (https://nodejs.org).`);
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
if (spawnSync(npm, ['--version'], { encoding: 'utf8' }).status !== 0) die('npm was not found. Install Node.js (it includes npm).');

const running = () => { try { const p = JSON.parse(fs.readFileSync(PIDFILE, 'utf8')); process.kill(p.pid, 0); return p; } catch { return null; } };
const stop = () => { const p = running(); if (p) { try { process.kill(p.pid); } catch {} } fs.rmSync(PIDFILE, { force: true }); return !!p; };
if (flag('--stop')) { say(stop() ? 'Oslo stopped.' : 'Oslo was not running.'); process.exit(0); }

// 2. Durable working copy: code is refreshed from the skill, data is kept.
function copy(src, dst) {
  for (const name of fs.readdirSync(src)) {
    if (KEEP.has(name) || name.startsWith('.oslo')) continue;
    const s = path.join(src, name), d = path.join(dst, name);
    if (fs.statSync(s).isDirectory()) { fs.mkdirSync(d, { recursive: true }); copy(s, d); }
    else fs.copyFileSync(s, d);
  }
}
fs.mkdirSync(HOME, { recursive: true });
const fresh = !fs.existsSync(path.join(APP, 'server.mjs'));
copy(SKILL, HOME);
say(`${fresh ? 'Created' : 'Updated'} Oslo in ${HOME}`);

// 3. Locked dependencies (only when missing or the lockfile changed)
const lock = path.join(APP, 'package-lock.json'), stamp = path.join(APP, 'node_modules', '.oslo-lock');
if (!fs.existsSync(lock)) die('The skill is missing app/package-lock.json. Reinstall Oslo before starting the workspace.');
const lockHash = createHash('sha256').update(fs.readFileSync(lock)).digest('hex');
if (!fs.existsSync(stamp) || fs.readFileSync(stamp, 'utf8') !== lockHash) {
  say('Installing dependencies (npm ci)…');
  const r = spawnSync(npm, ['ci', '--no-audit', '--no-fund'], { cwd: APP, stdio: 'inherit' });
  if (r.status !== 0) die('npm ci failed; see the output above.');
  fs.writeFileSync(stamp, lockHash);
}

// 4. Reuse a running server, unless asked to restart
const cur = running();
if (cur && !flag('--restart')) {
  if (await healthy(cur.port)) { links(cur.port); say('After upgrading the skill, run the launcher with --restart to load server changes.'); process.exit(0); }
}
stop();

// 5. A free port on this computer only
async function free(port) {
  return new Promise((res) => { const s = net.createServer(); s.once('error', () => res(false)); s.listen(port, '127.0.0.1', () => s.close(() => res(true))); });
}
let port = Number(opt('--port') || process.env.PORT || cur?.port || 3000);
// Give the previous process time to release its socket so webhooks keep the same URL.
if (cur && cur.port === port) {
  for (let i = 0; i < 30 && !(await free(port)); i++) await new Promise(r => setTimeout(r, 100));
}
for (let i = 0; i < 50 && !(await free(port)); i++) port++;

// 6. Start detached; the demo database is created and loaded on first start (no signup, no keys, no real wallets)
const out = fs.openSync(LOG, 'a');
const child = spawn(process.execPath, ['server.mjs'], { cwd: APP, env: { ...process.env, PORT: String(port) }, detached: true, stdio: ['ignore', out, out] });
child.unref();
fs.writeFileSync(PIDFILE, JSON.stringify({ pid: child.pid, port }));

async function healthy(p) {
  try { const r = await fetch(`http://127.0.0.1:${p}/api/workspaces`); return r.ok && Array.isArray(await r.json()); } catch { return false; }
}
for (let i = 0; i < 120; i++) {
  if (await healthy(port)) {
    const ws = await (await fetch(`http://127.0.0.1:${port}/api/workspaces`)).json();
    say(`\nOslo is running: http://127.0.0.1:${port}`);
    links(port);
    say(`  ${ws.map((w) => `${w.name}: ${w.wallets} wallets`).join(' · ')}`);
    say(`  Logs: ${LOG}\n  Stop: node "${path.join(SKILL, 'scripts', 'launch.mjs')}" --stop${opt('--dir') ? ` --dir "${HOME}"` : ''}`);
    process.exit(0);
  }
  if (child.exitCode != null) break;
  await new Promise((r) => setTimeout(r, 500));
}
die(`the server did not start. Last log lines:\n${fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').split('\n').slice(-15).join('\n') : ''}`);
