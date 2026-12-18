# Set up Oslo with a coding agent

This link installs a skill and a private browser workspace for crypto teams. The Hyperliquid walkthrough lives on the public page.

If the user sent only this link, offer to set up Oslo on their computer and confirm intent before executing downloaded code. For an explicit setup request, proceed within the user's permissions. For questions or review, answer without installing.

When customizing, follow references/design.md in the installed skill. Use the shared UI kit and keep fictional examples in the playground. Adapt every task to the product and the current setup step. Ask for missing definitions one at a time and check the outcome against the source.

## What running it does

Tell the user this in a few lines when you ask for their go-ahead, so one yes is enough:

- **Local only.** The app listens on 127.0.0.1. No account, no API keys, no sign-up. Nothing leaves the computer unless the user later turns on a connector.
- **One folder.** It installs into `~/Oslo-Crypto` (or a folder chosen with `--dir`) and installs three npm packages from the bundled lockfile: an embedded Postgres (`@electric-sql/pglite`), the Postgres client (`pg`) and `yaml`.
- **Easy to undo.** Stop it with `node scripts/launch.mjs --stop`. Uninstall by deleting the folder.
- **Empty workspace.** Contacts and events start empty. A dated public research directory is available in Discover.


## Installation

1. Use a coding agent on the user's computer with file, terminal and browser access, Node.js 20+ and npm. A chat-only session or a remote sandbox cannot open an app on their computer. In that case, give them this same link to open in a local coding agent.
2. For an existing team ask for its approved HTTPS workspace URL and use the team access guide. For an existing local install, use its SKILL.md and resume without replacing files. Otherwise fetch [the Oslo release](./Oslo-Crypto.zip) from the same directory as this setup.md. Verify its SHA-256 against the value below. Stop on mismatch. Extract into a fresh directory, inspect the bundle and read oslo/SKILL.md.
3. In the extracted oslo directory follow the skill. For local setup run `node scripts/launch.mjs --open` and `node scripts/handoff.mjs check --agent "YOUR_AGENT_NAME"` using your actual name. Give the user the verified browser URL. Do not claim setup from a screenshot or a preview.
4. Learn the product and first meaningful event one question at a time. Confirm the proposal and follow SKILL.md to run `init` locally. Use `focus guide` after changes. Keep the existing setup when resuming.
5. Guide the user through storage, workspace identity, importing contacts, audiences, protocol events and team access. Use the verified next step after each change. Ask one relevant question at a time. Never request credentials in chat.
6. `handoff.mjs check` lists each unfinished step with the exact command that finishes it. The agent commands are `contacts <csv>` and `events <json>` (preview first, then `--apply <review>`), `organize`, `priority <factors>`, `group <field[:value]> "<name>"`, `alerts <ids>` and `finish`. Owners who aren't on the team yet and opt-outs written in a stage or note show up as warnings in the preview; only blocking rows stop an import.

SHA-256: 8b0809175f257ab0f3d377eed386d2734233545b74d87d8f37e4873bdd320030
