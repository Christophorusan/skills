# Oslo starter app

Run `node ../scripts/launch.mjs --open` from this folder with Node 20+ and npm. On a Mac, double-click
**Open Oslo.command** in `~/oslo` instead: it starts Oslo (or reuses the running one) and opens your saved
workspace. Name it, add your website if you like, and say what to keep track of (orders, bookings, signups,
campaign leads, wallet activity or something else). You can change it later in **Workspace setup**.

- **Your agent** is the remote control: pick a task (bring in contacts, connect a tool, change stages, add a channel,
  find leads, draft follow-ups, back up) and paste it into Claude Code or Codex. It walks you through, previews every
  change and the result shows here.
- **Follow-ups**, **What's working** and **Find new leads** are the daily pages. Empty? Try the sample data first.
- **Where's your data?** lists tools your agent can connect. **Your data** says where everything lives, what an agent
  can see, how to disconnect, and downloads a backup.
- Try it with a fictional coffee shop: import `fixtures/coffee-shop/contacts.csv`, then
  `node scripts/send-event.mjs fixtures/coffee-shop/first-order.json`. The order appears on Sample Leo Brandt.
  Sending it again adds nothing.

- **Add a connector** to preview a source. Pinning it only adds a shortcut. Import and refresh are separate choices.
- **Import data** accepts contacts or protocol activity. Contacts can include names, emails, phones, X or Telegram handles,
  wallets, tags, stages, owners and notes. Preview the first five new rows. The browser skips matches
  on X, Telegram or any wallet, and uses a name for name-only contacts. Existing records stay unchanged.
- **Connect your protocol** sets the event your team wants to watch. Your agent can help wire the
  backend using the instructions in the panel. Check for a matching event before relying on alerts.

The second link opens an independent Hyperliquid example. Try a simulated wallet connection
or choose Wallet rankings. Use the workspace menu to compare Lending or return to your team.

## The Hyperliquid example

| Group | Wallets | What it shows |
|---|---:|---|
| Top HYPE traders | 5 | highest 30-day HYPE fill volume; one is slowing down |
| ETH / SOL / BTC holders | 5 each | native balances (BTC is native, not wrapped) |
| Other protocols | 50 | 5 active wallets for each of 10 example protocols |

Goals (`examples/hyperliquid.yaml`): **First trade** (active elsewhere, no Hyperliquid fill in the checked window),
**Bring traders back** (traded here before, quiet 30+ days, active elsewhere in the last 7), **Active HYPE traders**.
The same wallet can be excluded for one and #1 for another; its card shows the events, dates and rule behind it.
Wallets Oslo can't check on the venue (Solana, Bitcoin) are **Unknown**, never "no fill".

**Workspaces:** Hyperliquid, Lending (a second product over the same 70 synthetic wallets) and My protocol
(yours, empty). Each has its own local database.

**Connectors** (Connectors button, or `POST /api/connector`): Hyperliquid fills, Ethereum (Blockscout), Solana (RPC),
Bitcoin (mempool.space), DefiLlama catalogue, Arkham and Nansen labels, event CSV, and the lending connector
template. Each shows coverage, required access, cost, last success, errors and its schedule. Preview five rows before
importing; repeat syncs add nothing (stable ids and checkpoints); failures keep the last good data. Recurring refresh
is off until you pick an interval and can be paused. Missing keys show as unavailable, never as sample data.

`npm test` runs the starter checks, the showcase checks and the connector checks.

The Home screen starts with a Slack-style channel rail. Add, rename or remove channels, choose profiles or an activity rule for each channel, then add, remove and reorder cards on Home. The team layout is stored with the workspace in Postgres so coworkers see the same setup. The Hyperliquid article example stores its custom layout in the browser.

A home screen of widgets on your own Postgres. Every person, in every widget, shows the same
four things: **name, value, fit, stage**. Click for the card; right-click for stage, PIC, add or archive.

## Track new users

In your workspace, open **Triggers**. Set the protocol ID and the action that counts as first use.
Use `wallet_connected` for a successful connection reported by your app backend. The open workspace checks every
15 seconds. The alert opens the wallet’s recorded activity, with controls for stage and teammate. Each saved
wallet appears once per protocol in **New users**. Later visits add to its history. **Recent users**
shows the latest event, stage, owner and connection count for the 50 most recently active wallets on the
selected protocol. To change teammate names, set `team` in your working copy of `app/oslo.config.yaml`
and restart the launcher.
See [the first-use trigger guide](../references/triggers.md#first-use) for the live endpoint and event format.

## Run from the source folder for development

```
npm ci
npm start                       # http://localhost:3000
```

No account needed: with `DATABASE_URL` empty, Oslo runs a real Postgres locally in `.oslo-data/`.
For a team, create a free Supabase project, copy `.env.example` to `.env` and paste the
connection string into `DATABASE_URL`, then `npm run setup` again.

## Merge contacts from the terminal

Use the browser preview for an additive import. The CLI below can also update existing records.

```
npm run import -- my-contacts.csv           # preview: columns matched, 5 sample rows, problems
npm run import -- my-contacts.csv --write   # write
npm run score
```

Any CSV works. Columns are matched by name: `name`, `x` (or twitter, handle), `telegram`,
`wallets` (one or more, separated by `;`), `stage`, `pic` (or owner), `tags`, `notes`.
Start from `contacts-template.csv`. Existing people are matched by X handle or wallet and
updated, never duplicated. Stages and the PIC list come from `oslo.config.yaml`.

## Widgets

| Widget | Shows | Needs |
|---|---|---|
| Ready this week | wallets whose positions end soon (your trigger) | an indexer writing `oslo.positions` |
| Followers on X | followers, new this week, who left | X API token + `x_handle` |
| What people are saying | posts mentioning you, with each author's stage, value, fit | X API token + `x_handle` |
| Weekly | people per stage, who moved this week | — |
| Best fit, not yet contacts | top wallets nobody tracks yet | `npm run score` |
| Contacts | everyone you track | — |
| Data health | when each source last succeeded | — |

Add, remove, resize (S / M / L) and drag to reorder from the page. Each workspace keeps its own layout
in `oslo.widgets`. `npm run refresh` runs every widget's `fetch.mjs` (schedule it with cron or GitHub
Actions); a failed widget is recorded in Data health and fails the run.

The X widgets' `fetch.mjs` use the X API v2 and have not been run against a live token in this repo;
the sample data shows what they produce.

### Make a widget

```
widgets/telegram-members/
  widget.json   { "title": "...", "about": "...", "view": "people", "needs": [{ "label": "...", "env": "TG_TOKEN" }] }
  data.mjs      export async function data(db, settings, config) { return { summary, rows: [{ ref: { x | wallet | contact }, meta }] } }
  fetch.mjs     export async function fetchData(db, config) { ...; return rowsWritten }   (optional)
```

`data.mjs` returns **references**, not rows to draw. The server turns each reference into the shared
person (stage, PIC, holdings, fit) in `lib/people.mjs`, so a new widget can't drift from the format.
Views: `people`, `feed` (posts with an author), `pipeline`, `health`.

## Files

```
server.mjs              static page + JSON API (no framework)
lib/people.mjs          the one contact format
lib/widgets.mjs         widget catalogue and home-screen layout
lib/db.mjs              your Postgres, or a local one
public/                 the page (plain HTML, CSS, JS)
widgets/                one folder per widget
scripts/                setup, sample, import, score, refresh, smoke test
```

Row-level security keeps workspaces apart for roles that don't own the tables. In production,
connect the app as a separate role, not the table owner.
