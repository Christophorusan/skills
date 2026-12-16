// "Your agent": the remote control. Oslo shows the workspace; changes go through a coding agent on this computer
// that uses Oslo's own API. Each task is a walkthrough the agent runs with the person, one question at a time.
export const TASKS = [
  ['contacts', 'Bring in your contacts', 'From a spreadsheet, Google Sheets, a CRM export or your phone. Your agent maps the columns, shows you the first rows and imports with your OK.'],
  ['tool', 'Connect a source', 'Your own API or database, a query, or a tool like Stripe or Calendly. Your agent connects to it, sends the data into Oslo and tests it on one real record.'],
  ['stages', 'Change your stages', 'Rename, add or reorder the steps people move through, for example lead, tasting booked, regular.'],
  ['channel', 'Add a channel or change Home', 'A list for a group you care about, such as first orders this week or VIPs, or a different Home layout.'],
  ['leads', 'Find new leads', 'Your agent researches public businesses that match your ideal customer and adds them as unverified prospects, with a source for each.'],
  ['drafts', 'Draft follow-ups', 'Your agent writes replies for the people in Follow-ups. You review and send them yourself. Oslo never sends.'],
  ['events', 'Send events from your app', 'Your website, app or checkout tells Oslo about each order or signup as it happens.'],
  ['backup', 'Back up or restore', 'Save everything to one file, or restore a backup into a fresh workspace.'],
  ['cloud', 'Share with your team', 'Move the workspace to shared storage such as Supabase so teammates see the same data. Sign-in and invites aren\'t built yet.']
];

export function taskPrompt(id, info, extra = {}) {
  const origin = location.origin;
  const name = info?.workspace?.name || 'my Oslo workspace';
  const dir = info?.workspace?.storage?.dir ? info.workspace.storage.dir.replace(/\/app\/\.oslo-data$/, '') : '<the Oslo folder>';
  const H = '-H "x-oslo-workspace: team"';
  const head = `You're the remote control for my Oslo workspace "${name}", running on this computer at ${origin} (code and data in ${dir}).
First check it: curl -s ${origin}/api/agent ${H} -H "x-oslo-agent: <your name>". Tell me the workspace name and counts. Read ${dir}/SKILL.md for the API.`;
  const rules = `Rules: ask one question at a time. Show me what will change before writing anything and wait for my OK. Keys go in ${dir}/app/.env, which I edit myself; never ask for a key in chat or print one. Don't contact anyone or use paid APIs without asking. When done, read the result back from the API so I can see it in the app.
${origin} only works on this computer. If you can't run commands here, tell me to open Claude Code or Codex on this computer.`;
  const body = {
    contacts: `Task: bring my contacts into Oslo.
1. Ask where they are now (a spreadsheet, Google Sheets, a CRM such as HubSpot, my phone, an email list) and help me export them to a CSV file.
2. Preview: POST ${origin}/api/contacts/import ${H} with {"action":"preview","csv":"<file contents>"}. Show me the matched columns, the first rows, duplicates, people marked do-not-contact, owners that match nobody, and any problems. Useful columns: name, email, phone, company, source (how they found us), stage, owner, tags, notes, last activity, do not contact.
3. Fix problems with me (a do-not-contact value that isn't yes or no stops the import). Then import with {"action":"import",...} and read back how many were added.`,
    tool: `Task: connect a tool I use to Oslo. Ask which one, then connect to it yourself (an API, database, query or tool; I add any key to ${dir}/app/.env, never in chat): copy ${dir}/app/lib/connectors/_tool-template into ${dir}/app/lib/connectors/custom/<tool-id>/, follow its README, restart with node scripts/launch.mjs --restart, preview, then import with my OK. It only counts as connected when GET ${origin}/api/connectors shows "verified": true for it.`,
    stages: `Task: change the stages people move through.
1. Show me the current stages: GET ${origin}/api/config ${H} (field "stages").
2. Ask what I want instead. Stage ids are lowercase_with_underscores. Keep "customer" if I sell anything, and keep every stage that contacts already use (GET ${origin}/api/contacts ${H}), or move those contacts first with POST ${origin}/api/person {"key":"<contact id>","action":"stage","value":"<new stage>"}.
3. Edit "stages:" in ${dir}/app/oslo.config.yaml (create it from ${dir}/examples/my-protocol.yaml if missing), restart with node scripts/launch.mjs --restart, and read the stages back.`,
    channel: `Task: add a channel or change my Home.
1. Read GET ${origin}/api/home ${H}. Ask what I want to see (for example "first orders this week" or "VIPs").
2. Channels have {id:"ch-<letters>", name, filter, ids}. filter is one of all, first, assigned, unassigned, manual (with contact or wallet ids in ids)${info?.firstEvent ? '' : ', and more for wallet workspaces'}. To show it on Home, add its id to widgets.
3. POST ${origin}/api/home ${H} with {"prefs": <the whole object, changed>}. Keep every other field exactly as it was. Read it back.`,
    leads: `Task: find new leads like my ideal customer: "${extra.ideal || '<ask me to describe them>'}".
1. Ask me where (city or area), how many (start with 10) and anything to exclude.
2. Search the public web for organizations that match. For each, note the evidence, the source URL and the date you saw it. Never guess emails or personal details. Use a public contact page or leave contact fields empty.
3. Show me the list first. With my OK, import them as a CSV via POST ${origin}/api/contacts/import ${H} (preview, then import) with columns: name, company, source = research, stage = prospect, tags = research, notes = "UNVERIFIED · <evidence> · <url> · seen <date>".
4. They stay unverified prospects until I check them. Never contact anyone.`,
    drafts: `Task: draft follow-ups.
1. GET ${origin}/api/followups?limit=10 ${H}. For each person, read the reason, next step, last action and evidence.
2. Draft a short, friendly message for each, in my voice (ask me for one example first). Use only what's in Oslo, never anything private from their activity.
3. Show me the drafts. I send them myself. Don't send anything, and skip anyone marked opted out.`,
    events: `Task: have my website, app or checkout send each ${info?.firstEvent ? info.firstEvent.event.replaceAll('_', ' ') : 'order or signup'} to Oslo as it happens.
1. Ask what I use (Shopify, a booking page, my own code, a form) and whether it can call a webhook.
2. Events go to POST ${origin}/api/protocol-events with "Authorization: Bearer $OSLO_PROTOCOL_EVENTS_KEY" (from ${dir}/app/.env, never printed). Each event: id (stable), kind, at, and who (email, phone, customer "tool:id" or wallet), plus optional item, amount and source (the tool's name). Example: ${JSON.stringify(info?.send?.example?.events?.[0] || {})}.
3. ${origin} only works on this computer, so a hosted tool can't reach it directly. Suggest a small local relay or a hosted Oslo, and ask first.
4. Send one test event with node scripts/send-event.mjs <file.json>, then show me it landed on the right person.`,
    backup: `Task: back up or restore my workspace.
- Back up: GET ${origin}/api/export ${H} > oslo-backup-<date>.json, saved where I choose. Tell me the counts inside.
- Restore: only into an empty workspace (for example node scripts/launch.mjs --dir ~/oslo-restore). POST ${origin.replace(/:\d+$/, ':<new port>')}/api/restore ${H} with {"data": <the backup>}, then compare its counts with the backup.`,
    cloud: `Task: help me share this workspace with my team.
1. Explain the options: Oslo runs on any Postgres via DATABASE_URL in ${dir}/app/.env. A hosted Postgres such as Supabase or Neon lets several computers use the same data.
2. Ask before creating any account or project. I create it and paste the connection string into .env myself.
3. Back up first (GET /api/export), set DATABASE_URL, restart, restore the backup into the new database, and compare counts.
4. Be clear: sign-in, invitations and roles for teammates aren't built yet (see ${dir}/references/team-access.md). Until then, only people who can reach this Oslo can see it.`
  }[id];
  return `${head}\n\n${body}\n\n${rules}`;
}

export async function showAgent({ panel, api, esc, toast, onCheck, openTool }, focus = null) {
  const [info, check] = await Promise.all([api('/api/agent'), api('/api/agent-check')]);
  if (focus) return showTask({ panel, api, esc, toast, onCheck, openTool }, focus, info);
  const when = check ? new Date(check.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : null;
  panel(`<h3>Your agent</h3>
    <p class="muted">Oslo shows your workspace. Your agent changes it: Claude Code or Codex on this computer, using Oslo's API, step by step with you. Pick what you want to do and copy the task.</p>
    <div class="os-check ${check ? 'ok' : ''}">${check ? `<b>Connected: ${esc(check.agent)}</b> · last check ${esc(when)} · saw ${check.contacts} ${check.contacts === 1 ? 'contact' : 'contacts'} and ${check.events} ${check.events === 1 ? 'event' : 'events'}` : '<b>No agent has checked in yet.</b> Any task below starts with a check, and it shows up here.'}</div>
    ${TASKS.map(([id, title, about]) => `<button class="os-tool" data-task="${id}"><span><b>${esc(title)}</b><small>${esc(about)}</small></span><span class="os-tag">Walk me through</span></button>`).join('')}
    <p class="muted">Changes still show here right away, and every import is previewed first. You can also change a person's stage or owner from their card.</p>`);
  document.querySelectorAll('#panel [data-task]').forEach(b => b.onclick = () => showTask({ panel, api, esc, toast, onCheck, openTool }, b.dataset.task, info));
}

export function showTask(ctx, id, info, extra = {}) {
  const { panel, esc, toast } = ctx;
  if (id === 'tool' && ctx.openTool) return ctx.openTool();
  const t = TASKS.find(x => x[0] === id) || TASKS[0];
  panel(`<h3>${esc(t[1])}</h3>
    <p class="muted">${esc(t[2])}</p>
    <ol class="os-steps muted"><li>Copy this task.</li><li>Paste it into Claude Code or Codex on this computer.</li><li>Answer its questions. It shows you every change before making it, and the result appears here.</li></ol>
    <textarea class="os-prompt" readonly aria-label="Task for your agent">${esc(taskPrompt(id, info, extra))}</textarea>
    <p><button class="btn primary" data-copy>Copy task for my agent</button> <button class="btn" data-all>All tasks</button></p>`);
  const root = document.querySelector('#panel'), box = root.querySelector('.os-prompt');
  root.querySelector('[data-copy]').onclick = async e => {
    try { await navigator.clipboard.writeText(box.value); e.target.textContent = 'Copied'; }
    catch { box.focus(); box.select(); toast('Selected. Press Cmd+C to copy.'); }
  };
  root.querySelector('[data-all]').onclick = () => showAgent(ctx);
}
