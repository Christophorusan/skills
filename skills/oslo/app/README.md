# Oslo starter app

**Fastest start:** `node ../scripts/launch.mjs` (or `npm run demo` from this folder) starts Oslo with two workspaces:
the **Hyperliquid demo** (Illustrative demo · Synthetic data: 70 made-up wallets, three goals, five groups) and
**My protocol** (your own data, empty). Switch between them at the top of the page.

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

**Connectors:** Hyperliquid fills (read-only public API: preview 5 rows, then import; stable ids, coverage window,
bounded retries) and event import (CSV: `wallet,venue,kind,asset,usd,at`). An imported first fill moves a wallet out
of "First trade" and into "Active". `npm test` runs both the starter checks and the showcase checks.

A home screen of widgets on your own Postgres. Every person, in every widget, shows the same
four things: **name, value, fit, stage**. Click for the card; right-click for stage, PIC, add or archive.

## Run it

```
npm install
npm run setup && npm run sample && npm run score
npm start                       # http://localhost:3000
```

No account needed: with `DATABASE_URL` empty, Oslo runs a real Postgres locally in `.oslo-data/`.
For a team, create a free Supabase project, copy `.env.example` to `.env` and paste the
connection string into `DATABASE_URL`, then `npm run setup` again.

## Bring your contacts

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
