---
name: oslo
description: Find new users and manage existing ones for a crypto protocol using Oslo. Use for installing or opening the Oslo workspace, ranking wallets by onchain activity, getting first-connection alerts, connecting protocol events, tracking returning users, assigning teammates or reviewing outreach.
---

# Oslo

Open the bundled Oslo interface to find new users and manage existing ones for a crypto protocol.
Use wallet activity to decide who to review. Never reveal someone’s private activity in outreach.
Before changing the data model or adding a list, read `ARCHITECTURE.md`.

## Set up and open Oslo

Run this command from the installed folder containing this file. Use Node 20+ and npm.

```sh
node scripts/launch.mjs
```

The launcher installs locked dependencies and starts a local app in `~/oslo` (or `--dir <path>`). Use
`--restart` after upgrades and `--stop` to stop the same working copy. Keep its data, config and secrets in place.

1. Give the user the clickable **Hyperliquid example** URL printed by the launcher and open it when possible.
   Use the actual port it reports. Use the shipped interface instead of generating another app.
2. Show **Find and manage users**. The six profiles use dated public evidence. **Try a wallet connection**
   uses an unrelated fictional wallet. Simulate a trade, assign a teammate and reconnect to show one record.
3. **Wallet rankings** and **Lending** use the same 70 synthetic wallets with different product goals.
   For a ranking request, explain the top five and any missing data. No key or account is needed for examples.
4. Open the **My protocol** URL for the user's data. A new workspace starts empty. Keep sample data out of it.
   Ask which protocol and outcome matter, then follow **Connect my protocol** below.

Use the same API as the app. Send the workspace header for every request.

| Operation | Call |
|---|---|
| Goals and their rules | `GET /api/goals` |
| Top N for a goal, with reasons | `GET /api/rank?goal=first_trade&limit=5` (`&weights={...}` previews without saving) |
| Explain one wallet | `GET /api/wallet?id=<chain:address>` (status, rank, score parts and reasons for every goal, events, coverage) |
| Groups (saved views) | `GET /api/groups`, `GET /api/group?id=protocols&protocol=Aave&goal=bring_back` |
| Save a decision | `POST /api/settings` `{ key: "goal:<id>:weights" | "goal:<id>:name" | "groups:order" | "groups:pinned" | "groups:names", value }` |
| Stage, PIC, notes | `POST /api/person` `{ key, action: "stage" | "pic" | "note", value }` |
| Sources, status, coverage, cost, missing keys, last run, schedule | `GET /api/connectors` |
| Any source: preview, discover, import | `POST /api/connector` `{ id, action: "preview" | "discover" | "import", input, days? }` |
| Recurring refresh (off by default) | `POST /api/connector` `{ id, action: "schedule", minutes }` (`minutes`: 15, 60, 360 or 1440; `0` pauses) |
| Run a scheduled source now | `POST /api/connector` `{ id, action: "sync" }` |
| Event file (CSV) | `POST /api/connector` `{ id: "events-csv", action: "preview" | "import", input: <csv> }` |
| Protocol catalogue, spotlight wallet | `GET /api/protocols`, `GET /api/spotlight` |
| Latest activity for up to 50 wallets on the selected protocol | `GET /api/users` |
| New users and trigger status | `GET /api/triggers/first-use` |
| Enable or pause first-use tracking | `POST /api/triggers/first-use` with `{ venue, kind }` or `{ active: false }` |
| Receive confirmed protocol events | `POST /api/protocol-events`, using the server's protocol event bearer secret |

Sources: `hyperliquid` (fills), `ethereum` (Blockscout balances, ENS, discovery of the largest accounts), `solana`
(RPC balances, program-owned flags), `bitcoin` (mempool.space native balances; no discovery), `defillama` (protocols
by TVL), `arkham` and `nansen` (labels, each with its own API key), `example-lend` (the connector template, sample data). Imports and
schedules only run in the team workspace; the demos stay synthetic. Copy `app/lib/connectors/_template/` to add a source.

To discover Hyperliquid wallets, open Arkham and choose **Find Hyperliquid wallets**, or preview with
`{ id: "arkham", action: "discover" }`. It samples up to five of the largest recent fills using the user's API plan.
Import saves the candidate addresses and attribution evidence. Check them through the Hyperliquid connector before
ranking them, and review labels before adding contact details.

To set up alerts, import available history first. Ask which action counts. For first wallet connections,
use `wallet_connected` and the app backend’s event feed. A chain indexer can report trades and deposits,
but cannot see an app connection. See `references/triggers.md`. Confirm the first event in **New users**
before reporting a live integration. Alerts appear in the open **My protocol** workspace.

Send `x-oslo-workspace: demo`, `lending` or `team`. The examples are independent of Hyperliquid.
Never attribute synthetic activity to public accounts or imply an endorsement.

## Connect my protocol

Ask one question at a time, using what the user already told you: the protocol (name or docs URL) and the outcome
they want; then chains, assets, contracts or programs, venue APIs, the conversion event, useful audiences, exclusions
and team owners. Show proposed sources, five sample rows, the groups and the scoring rules before saving anything.
Save the approved configuration in the launched working copy at `app/oslo.config.yaml` (the "My protocol" workspace). Real workspaces start empty:
import contacts (CSV), events (CSV) or connect a source. Show the user one real event changing a group or a rank.
Ask for missing access only when a step needs it; keep keys in `app/.env`, never in chat.

Before adding a screen, a widget or a list, or taking screenshots to show anyone, read `references/design.md`:
the Slack-style layout, the one row format, the look, and the rules for presenting Oslo (real screens only, no
backend, synthetic data in public).

## Three things that never change

1. **One contact format.** Anyone shown anywhere (a follower, someone who mentioned you, a wallet
   that's ready, an imported contact) is one row with four things: **name, value, fit, stage**.
   Everything else (PIC, routes, wallets, holdings, history, notes) lives in the card that opens
   on click. Right-click a row for stage, PIC, add or archive. Never add a widget with its own
   row style or its own status labels; pass references to `lib/people.mjs` and use the shared row.
2. **The home screen is the user's.** Widgets are added, removed, resized and reordered like
   apps on a phone. Removing a widget hides it and stops its refresh; its data stays.
3. **Bring your own contacts.** `npm run import -- file.csv` previews first and writes only with
   `--write`. It matches existing people by X handle or wallet, so running it twice never
   duplicates anyone.

## How to work

1. **Interview first.** Before writing code, fill in `oslo.config.yaml` with the
   user (start from the closest file in `examples/`). Ask one question at a time:
   - What does the product let people trade, on which chains?
   - Which venues do their best future users trade on today?
   - What is the "money comes free" moment? (an expiry, a closed perp, a resolved market)
   - What counts as a first trade, and how will we see it?
   - Who on the team owns relationships (the PIC list)?
2. **Show a sample before writing data.** Every step that writes rows shows the
   user ~10 rows first and waits for a yes.
3. **Build in this order**, one small step per pull request. Each step is in
   `references/`:

| Step | Reference | Done when |
|---|---|---|
| 0. Starter app | `app/README.md` | `npm test` passes; the user has seen the home screen on sample data |
| 0b. Their contacts | `app/scripts/import-contacts.mjs` | the user checked the preview; contacts show with stage, value and fit |
| 1. Schema | `references/schema.sql` | tables exist; row-level security on private tables |
| 2. First indexer | `references/indexers.md` | one venue writes rows on a schedule and survives a crash |
| 3. Identity | `references/identity.md` | each wallet has routes (ENS, X, Telegram…) with a source and a status |
| 4. Segments and fit | `references/fit.md` | segments defined in config; a 0–100 fit score anyone can explain |
| 5. Triggers | `references/triggers.md` | the "money comes free" query returns this week's cards |
| 6. Messages | `references/messages.md` + `scripts/check-message.mjs` | drafts fail on numbers, promises and wallet quotes |
| 7. Experiment | `references/experiments.md` | cohort, metric, target, guardrails and outcome written before sending |
| 8. Data health | `references/data-health.md` | every source has a freshness target; failed steps fail the run |

4. **New widgets on request.** "Add a widget for our Telegram group members" means: copy the
   closest folder in `app/widgets/`, write `widget.json` (title, about, needs) and `data.mjs`
   (returns person references, never its own row format), add `fetch.mjs` if it pulls outside
   data, show the user a sample, then add it to the gallery. Run `npm test`.
5. **Fit the product, not the other way round.** Names, segments, triggers and
   message rules come from `oslo.config.yaml`. Nothing about one product is
   hard-coded.

## Rules

- Branch, pull request, tests. Ask before every merge to the live branch.
- Never print a secret. Keys live in env files, never in chat or code.
- Confirm before deleting data; prefer archiving.
- Never send a message automatically. Oslo suggests; a person sends.
- Never quote someone's wallet, balance or trades back to them.
- A failed lookup is not evidence. Mark it *unverified*, never delete the route.
- A job that fails a step must fail the whole run.
- Prefer three factors you can explain over a model you can't.

## When the user corrects you

Add the correction to the matching file in `references/` so the next setup gets it right.
