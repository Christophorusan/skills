#!/usr/bin/env node
// Send events to a running Oslo, the same way a payment tool relay, an app backend or your agent would.
//   node scripts/send-event.mjs fixtures/coffee-shop/first-order.json
//   node scripts/send-event.mjs file.json --url http://127.0.0.1:3000
// Reads OSLO_PROTOCOL_EVENTS_KEY from app/.env (the launcher creates it). The key is never printed.
// Each event needs a stable id: sending the same file twice is safe and adds nothing the second time.
// Missing fields are filled from the workspace: venue (the connected source) and at (now).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '../lib/env.mjs';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = f => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : null; };
const file = args.find(a => !a.startsWith('--') && a !== opt('--url'));
if (!file) { console.error('Usage: node scripts/send-event.mjs <events.json> [--url http://127.0.0.1:PORT]'); process.exit(1); }
const key = process.env.OSLO_PROTOCOL_EVENTS_KEY || '';
if (key.length < 24) { console.error('No event key yet. Start Oslo once with scripts/launch.mjs; it creates OSLO_PROTOCOL_EVENTS_KEY in app/.env.'); process.exit(1); }

let base = opt('--url');
if (!base) {
  try { base = 'http://127.0.0.1:' + JSON.parse(fs.readFileSync(path.join(APP, '..', '.oslo.pid'), 'utf8')).port; }
  catch { base = 'http://127.0.0.1:' + (process.env.PORT || 3000); }
}
const headers = { 'content-type': 'application/json', 'x-oslo-workspace': 'team' };
const status = await fetch(base + '/api/agent', { headers }).then(r => r.json()).catch(() => null);
if (!status?.oslo) { console.error(`Oslo isn't answering at ${base}. Start it with scripts/launch.mjs.`); process.exit(1); }
if (!status.firstEvent) { console.error('This workspace has no first event yet. Finish setup in the app first (what do you want to keep track of?).'); process.exit(1); }

const body = JSON.parse(fs.readFileSync(file, 'utf8'));
const events = body.events.map(e => ({ venue: status.firstEvent.source, at: new Date().toISOString(), ...e }));
const r = await fetch(base + '/api/protocol-events', { method: 'POST', headers: { ...headers, authorization: 'Bearer ' + key }, body: JSON.stringify({ events }) });
const out = await r.json();
if (!r.ok) { console.error('Oslo refused the events: ' + out.error); process.exit(1); }
console.log(`Sent ${out.received} event(s) to ${status.workspace.name || 'your workspace'}: ${out.written} new, ${out.received - out.written} already saved, ${out.matchedUsers} counted as someone's ${status.firstEvent.event.replaceAll('_', ' ')}.`);
