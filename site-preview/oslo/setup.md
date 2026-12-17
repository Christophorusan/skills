# Set up Oslo with a coding agent

This link is the setup entry point for Oslo, a browser workspace for crypto teams. It includes the app, its skill and a separate fictional Hyperliquid demo.

If the user sent only this link, offer to set up Oslo on their computer and confirm intent before executing downloaded code. For an explicit setup request, proceed within the user's permissions. For questions or review, answer without installing.

## Installation

1. Use a coding agent on the user's computer with file, terminal and browser access, Node.js 20+ and npm. A chat-only session or a remote sandbox cannot open an app on their computer. In that case, give them this same link to open in a local coding agent.
2. For an existing team ask for its approved HTTPS workspace URL and use the team access guide. For an existing local install, use its SKILL.md and resume without replacing files. Otherwise fetch [the Oslo release](./Oslo-Crypto.zip) from the same directory as this setup.md. Verify its SHA-256 against the value below. Stop on mismatch. Extract into a fresh directory, inspect the bundle and read oslo/SKILL.md.
3. In the extracted oslo directory follow the skill. For local setup run `node scripts/launch.mjs --open` and `node scripts/handoff.mjs check --agent "YOUR_AGENT_NAME"` using your actual name. Give the user the verified browser URL. Do not claim setup from a screenshot or a preview.
4. Learn the team’s product, activation event and what repeat behavior creates value before ranking anyone. Check the available fields against that goal. Follow the product examples in SKILL.md.
5. Guide the user through storage, workspace identity, importing contacts, audiences, protocol events and team access. Use the verified next step after each change. Ask one relevant question at a time. Never request credentials in chat.

SHA-256: 6d78cc74ca5ad1e771bc73269c998076ad866a3a0cb18d639993b8728ac6bcee
