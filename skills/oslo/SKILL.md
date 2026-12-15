---
name: oslo
description: Set up Oslo, a growth tool for a trading product built on onchain data. Use when someone wants to find their best traders or prospects onchain, segment them by behaviour, trigger outreach at the right moment (an expiry, a closed position, a resolved market), check messages before they're sent, measure it as an experiment, and keep the data fresh. Works for options, perps, prediction markets, spot or lending products.
---

# Oslo

Oslo is a growth loop for a trading product, built on public onchain data:
**segment** traders by what they do, **trigger** when someone is ready to act,
**check** every message before it goes out, **measure** it as an experiment, and
**watch the data** so the numbers can be trusted.

The one idea: *wallet data decides who you talk to. It never decides what you say.*

Before changing the data model or adding a list, read `ARCHITECTURE.md`: one person, one record;
channels are views; settings, not code.

## First run: one command

When the user asks to set up Oslo (for example: "Set up Oslo locally. Open the Hyperliquid example, show me five
wallets worth reviewing and explain why. Then help me connect my own protocol."), run:

```
node <this skill>/scripts/launch.mjs
```

It finds the bundled app, makes a working copy in `~/oslo` (or `--dir`), checks Node 20+ and npm, installs locked
dependencies, creates two local databases (the **Hyperliquid** example with 70 synthetic wallets, and the user's own
**My protocol** workspace, empty), checks the server answers, and prints a local URL. Re-running reuses the server;
`--restart` restarts it, `--stop` stops it. User data is never overwritten. No signup, key or real wallet is needed.

Then answer with the URL and the top five for one goal, using the API (same operations as the page):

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

Sources: `hyperliquid` (fills), `ethereum` (Blockscout balances, ENS, discovery of the largest accounts), `solana`
(RPC balances, program-owned flags), `bitcoin` (mempool.space native balances; no discovery), `defillama` (protocols
by TVL), `arkham` (needs `ARKHAM_API_KEY`), `example-lend` (the connector template, sample data). Imports and
schedules only run in the team workspace; the demos stay synthetic. Copy `app/lib/connectors/_template/` to add a source.

Send `x-oslo-workspace: demo`, `lending` or `team` with each call. `lending` is a second synthetic product (same 70
wallets, a deposit as the conversion event) that shows the same wallet ranking differently for another product. The example is labelled **Hyperliquid · Synthetic data**: never present it as real Hyperliquid users, and never say Hyperliquid uses or endorses Oslo.

## Connect my protocol

Ask one question at a time, using what the user already told you: the protocol (name or docs URL) and the outcome
they want; then chains, assets, contracts or programs, venue APIs, the conversion event, useful audiences, exclusions
and team owners. Show proposed sources, five sample rows, the groups and the scoring rules before saving anything.
Save the approved configuration to `app/oslo.config.yaml` (the "My protocol" workspace). Real workspaces start empty:
import contacts (CSV), events (CSV) or connect a source. Show the user one real event changing a group or a rank.
Ask for missing access only when a step needs it; keep keys in `app/.env`, never in chat.

## Start here: the starter app

`app/` is a working Oslo you can run in two minutes, before any interview or real data:

```
cd app && npm install
npm run setup     # creates the tables (local database in .oslo-data/, or DATABASE_URL)
npm run sample    # made-up data, every handle starts with sample_
npm run score     # fit score for every wallet
npm start         # http://localhost:3000
npm test          # the whole flow on a fresh database
```

Run it first and show the user the home screen. Then replace the sample with their data:
`npm run sample -- --remove`, then the steps below. Read `app/README.md` for how it's built.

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
