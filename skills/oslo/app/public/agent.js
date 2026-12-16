// "Connect your agent": instructions for this exact Oslo, on this computer. The agent proves it can see the workspace
// by calling /api/agent, which records the check so this panel (and the Home checklist) can show it.
export async function showAgent({ panel, api, esc, toast, onCheck }) {
  const [info, check] = await Promise.all([api('/api/agent'), api('/api/agent-check')]);
  const origin = location.origin;
  const name = info.workspace.name || 'my Oslo workspace';
  const prompt = `Connect to my Oslo workspace "${name}", running on this computer at ${origin}.
1. Check it: curl -s ${origin}/api/agent -H "x-oslo-workspace: team" -H "x-oslo-agent: <your name>"
   It returns the workspace, its saved state, record counts, the latest contacts and events, and how to send events.
2. Read back to me the workspace name, the counts and one real contact or event from that response, so I know you're looking at the right one. Don't call the workspace created or connected unless workspace.saved is true.
3. Oslo's code and data live in ${info.workspace.storage.dir ? info.workspace.storage.dir.replace(/\/app\/\.oslo-data$/, '') : 'its Postgres database'}. The skill's SKILL.md explains imports, events and widgets.
4. To add activity, POST to ${info.send.endpoint} with "Authorization: Bearer $OSLO_PROTOCOL_EVENTS_KEY" (read it from app/.env, never print it or paste it in chat). Give each event a stable id and identify the person by email, phone, customer (tool:id) or wallet. scripts/send-event.mjs does this for a JSON file.
5. Ask me before importing contacts, connecting a tool, using paid APIs or changing settings.
${origin} only works on this computer. If you can't run commands or reach localhost from where you are (for example a chat in the browser), tell me to open a local coding agent such as Claude Code or Codex, or to connect you to a hosted Oslo workspace I've authorized.`;
  const when = check ? new Date(check.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : null;
  panel(`<h3>Connect your agent</h3>
    <p class="muted">Paste this into a coding agent on this computer, such as Claude Code or Codex. It checks this workspace and reads real records back to you.</p>
    <div class="os-check ${check ? 'ok' : ''}">${check ? `<b>Checked by ${esc(check.agent)}</b> · ${esc(when)} · saw ${check.contacts} ${check.contacts === 1 ? 'contact' : 'contacts'} and ${check.events} ${check.events === 1 ? 'event' : 'events'}` : '<b>Not checked yet.</b> When your agent runs step 1, it shows up here.'}</div>
    <textarea class="os-prompt" readonly aria-label="Agent instructions">${esc(prompt)}</textarea>
    <p><button class="btn primary" data-copy>Copy instructions</button> <button class="btn" data-recheck>Check again</button></p>
    <h4>This workspace</h4>
    <div class="os-kv"><span>Name</span><span>${esc(info.workspace.name || 'Not set up yet')}</span>
      <span>Address</span><span><code>${esc(origin)}</code></span>
      <span>Saved</span><span>${info.workspace.storage.kind === 'local' ? 'On this computer' : 'Postgres'} · ${info.counts.contacts} ${info.counts.contacts === 1 ? 'contact' : 'contacts'} · ${info.counts.events} ${info.counts.events === 1 ? 'event' : 'events'}</span>
      <span>Watching for</span><span>${info.firstEvent ? esc(info.firstEvent.event.replaceAll('_', ' ')) : 'Nothing yet'}</span></div>`);
  const root = document.querySelector('#panel');
  root.querySelector('[data-copy]').onclick = async e => {
    try { await navigator.clipboard.writeText(prompt); e.target.textContent = 'Copied ✓'; }
    catch { const t = root.querySelector('.os-prompt'); t.focus(); t.select(); toast('Selected. Press Cmd+C to copy.'); }
  };
  root.querySelector('[data-recheck]').onclick = async () => { await showAgent({ panel, api, esc, toast, onCheck }); onCheck?.(); };
}
