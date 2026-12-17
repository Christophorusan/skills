# Oslo Crypto app

For a private pilot use `node ../scripts/launch.mjs --open` from here. Your working copy and personal database
live under `~/Oslo-Crypto`. For a fictional Hyperliquid walkthrough add `--demo`. The demo data resets on
restart. For a shared deployment follow [team access](../references/team-access.md) before enabling network access.

The browser and local agent use the same API. Follow [the skill](../SKILL.md) to check status, preview imports,
ingest events, set up an audience and verify activation. Run `node ../scripts/handoff.mjs check` against a launched
workspace. Use the URL and actual port it returns. A terminal agent can also use this command with its approved team URL and secret.

## Development

Use Node.js 20+ and npm. In a clean development copy, `npm ci` installs dependencies, `npm start` starts
the local crypto UI on port 3000 by default, and `npm test` runs all seven suites. Use a disposable environment
with no production credentials when testing. The launcher manages a separate working copy. The original
toolkit fixtures remain for regression tests.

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
