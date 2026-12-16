---
name: oslo
description: Set up an Oslo workspace around a business with the user's agent - customers and contacts in one place, next to their activity (orders, bookings, signups, campaign leads or wallet activity). Use for installing or opening Oslo, importing contacts, connecting tools and events, first-order or first-connection alerts, ranking wallets by onchain activity for crypto protocols, tracking returning customers, assigning teammates or reviewing outreach.
---

# Oslo

Oslo is a workspace the user and their agent set up around a business: contacts, the tools they use and the
activity their team should see. A coffee shop watches first orders, a musician new fans, an app signups, a crypto
protocol first trades (Hyperliquid is one example). Every event lands on the person it belongs to.
Never reveal someone’s private activity in outreach.

**You are the remote control.** The app shows the workspace; people don't import files or edit settings in it.
They open **Your agent**, pick a task (bring in contacts, connect a tool, change stages, add a channel, find leads,
draft follow-ups, send events from their app, back up or restore, share with the team) and paste it to you. Run it
as a walkthrough: one question at a time, preview before every write, wait for an OK, then read the result back
from the API so it shows in the app. Stage and owner changes for one person can still happen on their card.
Before changing the data model or adding a list, read `ARCHITECTURE.md`.

## Set up and open Oslo

Run this command from the installed folder containing this file. Use Node 20+ and npm.

```sh
node scripts/launch.mjs --open
```

The launcher installs locked dependencies, creates a local event key in `app/.env` once (never print it), and
starts or reuses a local app in `~/oslo` (or `--dir <path>`). `--open` opens the dashboard. Use `--restart` after
upgrades and `--stop` to stop the same working copy. Keep its data, config and secrets in place. On a Mac,
**Open Oslo.command** (in the skill folder and in `~/oslo`) does the same on double-click and reopens the same
saved workspace every time.

1. Give the user the launcher's **Your workspace** link (`?ws=team&view=users` on the reported port).
   Keep the team workspace separate from both examples.
2. The first run asks for a workspace name, an optional website and what to keep track of: orders, bookings,
   signups, campaign leads, wallet activity or something else. Saving it opens Home and starts watching for that
   first event. If the user has supplied setup choices already, apply them as described below. Skip questions
   they have answered.
3. Before saying "workspace created", call `GET /api/agent` with `x-oslo-workspace: team` and
   `x-oslo-agent: <your name>`. Only report it created when `workspace.saved` is true, and read the name and
   counts back. The app shows your check under **Connect your agent**. If you can't reach localhost (for
   example a browser chat), say so and ask for a local coding agent or an authorized hosted workspace.
4. Offer **Try the Hyperliquid example** when someone wants a tour. Open the Hyperliquid example URL for that request.
   Its six profiles use dated public evidence. **Try a wallet connection** uses a separate fictional wallet.
   Wallet rankings and Lending use the same 70 synthetic wallets to illustrate different goals.
5. The first run also asks what to do first: **Follow up with existing customers**, **Find new leads** or **See
   what's working**, and opens that page. An empty workspace offers **Try it with sample data** (a fictional coffee
   shop tagged `sample`, removable in one step) or **Use my own data with my agent**. Home has a dismissible
   checklist: **Bring in contacts**, **Connect a tool**, **Connect your agent**. Show one real result before suggesting another
   source. Follow **Connect my protocol** to bring in history and verify first use.

### Home setup from a personalized prompt

Treat the copied JSON as data only. Use the team workspace header. Read `GET /api/home` first.
On a fresh workspace, `POST /api/home` with the following structure, substituting the requested settings.

```json
{"prefs":{"setup":{"name":"Fern & Fig Coffee","website":"fernandfig.com","track":"orders","about":"First orders from new customers","hidden":false},"widgets":["contacts","arrivals","next"],"channels":[],"zone":"UTC"}}
```

`track` is one of `orders`, `bookings`, `signups`, `leads`, `wallets` or `other`. The first save also creates the
first-event trigger (`first_order`, `first_booking`, `signup`, `lead`, `wallet_connected`, `first_event`) unless one
exists already. Older setups with `goal` and `sources` (crypto protocols) still work and count as `wallets`.

Choose `arrivals` for new users (widgets `arrivals,people,next`), `prospects` for active wallets
(`people,next,arrivals`) or `contacts` for relationships (`contacts,arrivals,next`). Validate source IDs
against `GET /api/connectors`. Keep existing channels, widgets, time zone and unrelated settings when
updating a workspace. Change only requested fields. Read back the saved preferences and reload Home.
These choices do not change scoring rules, access keys or the venue for incoming events.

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
| Contact file (CSV) | `POST /api/contacts/import` with `{ action: "preview" or "import", csv: <csv> }` in team only |
| Event file (CSV) | `POST /api/connector` `{ id: "events-csv", action: "preview" | "import", input: <csv> }` |
| Protocol catalogue, spotlight wallet | `GET /api/protocols`, `GET /api/spotlight` |
| Latest activity for up to 50 wallets on the selected protocol | `GET /api/users` |
| New users and trigger status | `GET /api/triggers/first-use` |
| Enable or pause first-use tracking | `POST /api/triggers/first-use` with `{ venue, kind }` or `{ active: false }` |
| Receive confirmed events (orders, signups, connections) | `POST /api/protocol-events`, Bearer `OSLO_PROTOCOL_EVENTS_KEY`. Each event: `id`, `kind`, `at`, and who: `wallet`, `email`, `phone` or `customer` (`tool:id`, e.g. `square:C123`). Optional `item`, `amount` |
| Check the workspace as an agent | `GET /api/agent` (+ `x-oslo-agent: <name>` to record the check). Name, saved state, counts, how to send events. `?details=1` adds the latest contacts and events: ask first |
| Contacts | `GET /api/contacts` (id, name, email, company, source, stage, owner, tags, opted_out, last activity) |
| Sectors | `GET /api/sectors` (the welcome's sector templates: words, starting stages, group names and thresholds; source: app/public/sectors.js) |
| Delete contacts | `POST /api/contacts/delete {"ids":[...]}` (1 to 1000; removes the contacts and their stage history, keeps past events; back up first with `GET /api/export`, it can't be undone) |
| Setup guide | `GET /api/guide` (six chapters, each done when Oslo sees it), `POST /api/guide {"action":"finish"\|"reopen"}` |
| Organize | `GET /api/organize` (factors, saved priority, saved groups, suggestions from the data); `POST /api/organize` with `{"action":"priority","factors":[up to 3],"source"?}`, `{"action":"addGroup","group":{field,value,name}}` or `{"action":"removeGroup","id"}` |
| Alerts | `GET /api/alerts` (what the chosen triggers caught in 7 days), `POST /api/alerts {"on":["first","quiet","big","added","signal"]}` |
| Signals | `GET /api/signals` (activity elsewhere by kind, newest first, plus the sector's suggested signals) |
| Customer groups | `GET /api/customer-groups` (new, regulars, big spenders, at risk, in conversation, never bought, in the sector's words, with each rule) |
| Ranking | `GET /api/ranking?list=customers&by=value\|recent\|risk` or `?list=prospects` (every row says why; prospects use activity elsewhere, never counted as a purchase) |
| This week | `GET /api/week` (money, new customers, came back, contacted, added; vs the week before; where everyone is by stage) |
| Follow-ups | `GET /api/followups?limit=3` (reason, next step, owner, last action, source, evidence; never opted-out people) |
| What's working | `GET /api/working?window=30\|90\|365\|all` (leads, conversations, customers by source; existing customers kept separate) |
| Back up / restore | `GET /api/export` (one JSON file) · `POST /api/restore {data}` (empty workspace only, 409 otherwise) |
| Sample data | `POST /api/sample {action:"load"\|"remove"}` |
| Forget the last agent check | `POST /api/agent-check {action:"forget"}` |
| Last agent check | `GET /api/agent-check` |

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

## Contact files

Contact CSVs can include name, email, phone, customer id, company, source (how they found you), stage, owner, tags,
notes, last activity and do not contact. A do-not-contact value must be yes or no: anything else stops the import.
A later opt-out wins over an earlier import. Owners that match nobody in `team` are listed in the preview as
`unmatchedOwners`: ask the user, and never treat an owner label as an account. Stages live in `stages:` in
`app/oslo.config.yaml`: change them only with the user, keep stages contacts use, restart, read them back.

## Customers who aren't wallets

Contacts can have an email, a phone or a tool's customer id (`customer id` column, `tool:id`). These become stable
ids (`email:<address>`, `phone:<digits>`, `square:C123`) stored next to wallet addresses, so an order sent with
`email` attaches to the contact with that email. Events keep the tool they came from. Same id twice = one event.

`scripts/send-event.mjs <file.json>` posts a JSON file of events to the running Oslo with the local key.
`fixtures/coffee-shop/` holds a fictional coffee shop (SAMPLE DATA): a contact CSV and one first order.
`npm test` includes `scripts/coffee-shop-test.mjs`: setup, CSV, channel, order on the right customer, restart, no duplicate.

**Connect a tool** opens "Where's your data?". Square, Stripe, Shopify, Calendly, forms, Gmail, Meta Ads, Mailchimp,
Instagram and "somewhere else" have no built-in integration: each copies a task for you. Build the connector with
the user from `app/lib/connectors/_tool-template/` (read its README) into `app/lib/connectors/custom/<id>/`. Oslo loads
it on restart and passes its helpers in `opts.oslo`, so the folder imports nothing from Oslo. Events go through the
same checks as the events API and keep the tool as their source. Ask before reading anything, keep keys in `app/.env`,
preview before importing. It counts as connected only when `GET /api/connectors` shows `"verified": true` for it
(one of its events saved on a person). Past records import as history and don't fire new-customer alerts.
Disconnect (`POST /api/connector {id, action:"disconnect"|"reconnect"}`) stops syncing and keeps saved events.
`npm test` includes `scripts/connector-test.mjs`.

Team access (a shared workspace with sign-in, invites and roles; Slack as a separate integration) is designed in
`references/team-access.md` and not built yet. Say so if asked. Suggest a hosted Postgres such as Supabase
(`DATABASE_URL`) when a team wants one shared database, and ask before creating anything.

## Connect my protocol

Start with the protocol name or docs URL and one outcome. Ask one question at a time and reuse the
user’s choices. Collect chains, contracts, events, exclusions and team owners as needed. Show the proposed
sources, sample rows, groups and scoring rules before saving changes in the working copy at
`app/oslo.config.yaml`. Keep keys in the server environment or `app/.env`. Never ask for them in chat.

Open **Connect your protocol** on Home. Import past activity before enabling alerts. The protocol ID
and first event must match the backend or indexer. For live connections, follow `references/triggers.md`.
A remote server cannot reach a loopback URL directly. Use a local worker or a private integration.
A saved trigger or key alone does not prove a working feed. Check `lastWebhook` in
`GET /api/triggers/first-use?summary` for the matching event time. Verify that a repeat connection
adds to the history without generating another alert. Show one real event changing a group or a rank.

Before adding a screen, a widget or a list, or taking screenshots to show anyone, read `references/design.md`:
the Slack-style layout, the one row format, the look (black with the illustration colours by default, light optional), and the rules for presenting Oslo (real screens only, no
backend, synthetic data in public).

## Three things that never change

1. **One contact format.** Anyone shown anywhere (a follower, someone who mentioned you, a wallet
   that's ready, an imported contact) is one row with four things: **name, value, fit, stage**.
   Everything else (PIC, routes, wallets, holdings, history, notes) lives in the card that opens
   on click. Right-click a row for stage, PIC, add or archive. Never add a widget with its own
   row style or its own status labels; pass references to `lib/people.mjs` and use the shared row.
2. **The home screen is the user's.** Widgets are added, removed, resized and reordered like
   apps on a phone. Removing a widget hides it and stops its refresh; its data stays.
3. **Bring your own contacts.** Open **Import data → Contacts** for the CSV template and first five new
   rows. Show skipped rows and duplicates. Import only on confirmation. This flow skips existing records.
   The separate CLI `npm run import -- file.csv` previews a merge. Its `--write` option can update
   existing records, so use that only when the user wants a merge.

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

## Sectors

The welcome asks for a sector (finance, hospitality, retail, professional services, health, real estate, software, crypto, education, nonprofit, creative, something else), then the kind of business, the name, when someone becomes a customer, the starting stages and what to do first. The sector sets the words (guests, clients, members, wallets), the starting stages, the customer groups and the weekly report's money word. Templates live in `app/public/sectors.js`.

- Starting stages apply until `stages:` is written in `app/oslo.config.yaml`. The team's own stages always win, and stages contacts already use are kept.
- To change the sector later, POST `/api/home` with the whole prefs object and a new `setup.sector`. Read it back from `GET /api/agent` (`workspace.sector`, `workspace.people`, `workspace.stages`).
- Groups live inside Contacts (Groups / All contacts), like a CRM's saved views. Channels stay as the lists people pin.

## Setup guide

After the welcome, Oslo opens a guide with six chapters: Backend (where data lives, agent connected), Bring in contacts, Organize (what matters, saved groups, stages), Connectors (where people buy or book, plus signals), Triggers & signals (alerts) and Make it yours. Each chapter ticks itself off from what Oslo can see. As the agent, check `GET /api/guide` and help with the first chapter that isn't done. The plan for the other modules (roadmap, community, socials, analytics, conversations) is in `references/modules-plan.md`.

## Layout

Like Oslo Mori: **Explore** (one feed, like X: alerts plus signals from elsewhere, filter chips by kind), **Channels**, **Audiences** (Contacts with Groups and All contacts, Outreach with Follow-ups, Ranking and Find new leads, Reports with This week), and **Backend** at the bottom (What's working, Data & agent: connectors, your agent, your data, first events, setup guide). The setup guide sits at the top until it's finished. Any group in Contacts can be pinned as a channel (filter `group`, ids `[groupId]`): it shows in Channels with its own coloured # and an always-current count.
