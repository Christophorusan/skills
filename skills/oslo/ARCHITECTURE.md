# Oslo architecture\n\n> Design notes for the longer-term toolkit. For the current crypto pilot, use [the skill](SKILL.md), [schema](references/schema.sql) and [access guide](references/team-access.md).

One framework any protocol can set up. Read this before changing the data model, adding a list,
or building a new widget. `SKILL.md` says how to set Oslo up; this file says how it is built.

## The rules

1. **One person, one record.** A follower, a KOL, an imported contact and a wallet that trades
   are all rows in `people`. Never copy a person into another table to show them somewhere else.
2. **Identities hang off people.** Every wallet, X handle, Telegram handle, email or ENS name is a
   row in `identities` that points to one person, with its source and whether it has been checked.
   A wallet nobody has named yet is a person with one wallet identity.
3. **Organisations are separate from people.** Protocols, funds and partners live in `orgs`, with
   their own pipeline. People link to orgs ("works at"). People never use partnership stages.
4. **Channels are views, not storage.** Outreach, Community, KOLs, Followers: each is either a
   saved filter over `people` or a hand-picked list that points to people. Stage, PIC, tags and
   notes always live on the person, so a change shows in every channel at once.
5. **Signals feed people; they are never stored on them.** Onchain activity, holdings, followers,
   mentions and engagements attach to identities. Fit and value are calculated from them.
6. **Settings, not code.** Stages, tags, channels, team, assets and fit weights come from
   `oslo.config.yaml`. Nothing about one product is written into the app.
7. **One write path.** Every change to a person (stage, PIC, tags, note, merge) goes through one
   function that also writes the history row. No screen updates a table directly.
8. **One row everywhere.** Any list of people shows name, value, fit and stage, with columns that
   line up. Everything else is in the card. Team members show a "team" pill, never a stage.

## Layers

```
 sources (indexers, X, imports)
        |
 signals    public facts by identity: activity, holdings, positions, follows, posts, engagements
        |
 identity   identities -> people (with source + status), merges
        |
 people     people, orgs, person_orgs, stage_events            (private, one workspace per team)
        |
 channels   saved filters + hand-picked lists over people
        |
 screens    home widgets, channel lists, the person card       (one row format)
```

Public facts (anything readable onchain or on a public profile) can be shared across workspaces.
Everything a team decides (stage, PIC, notes, channels) is private to its workspace and protected by
row-level security, so the database, not the app, decides what a team can see.

## Data model

```sql
-- Private: one workspace per team
create table oslo.people (
  workspace_id text not null, id uuid not null default gen_random_uuid(),
  name text, stage text not null,                 -- from config: stages.people
  pic text, tags text[] not null default '{}',
  is_team boolean not null default false,         -- the team itself: never a contact
  opted_out boolean not null default false, archived_at timestamptz,
  merged_into uuid,                               -- set when two records turn out to be one person
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key (workspace_id, id));

create table oslo.identities (
  workspace_id text not null, person_id uuid not null,
  kind text not null,                             -- wallet | x | telegram | email | ens | farcaster
  value text not null,                            -- normalised: lowercase handle, '<chain>:<address>'
  source text not null, status text not null default 'unverified'
    check (status in ('unverified','matched','verified','wrong')),
  primary key (workspace_id, kind, value));       -- one identity belongs to one person

create table oslo.orgs (
  workspace_id text not null, id uuid not null default gen_random_uuid(),
  name text not null, kind text,                  -- protocol | fund | desk | media | community
  stage text not null,                            -- from config: stages.orgs
  pic text, tags text[] not null default '{}', x_handle text, notes text,
  primary key (workspace_id, id));
create table oslo.person_orgs (workspace_id text, person_id uuid, org_id uuid, role text,
  primary key (workspace_id, person_id, org_id));

create table oslo.notes (workspace_id text, subject text, subject_id uuid, body text, by text, at timestamptz default now());
create table oslo.stage_events (workspace_id text, subject text,       -- 'person' | 'org'
  subject_id uuid, field text, from_value text, to_value text, by text, at timestamptz default now());

create table oslo.channels (
  workspace_id text not null, id uuid not null default gen_random_uuid(),
  name text not null, kind text not null check (kind in ('filter','list')),
  filter jsonb,                                   -- for kind = filter (see Channels)
  pos double precision not null default 0, primary key (workspace_id, id));
create table oslo.channel_members (workspace_id text, channel_id uuid, person_id uuid,
  added_by text, added_at timestamptz default now(), primary key (workspace_id, channel_id, person_id));

-- Public signals, keyed by identity (kind, value)
--   wallets, activity_current / activity_history, holdings, positions      (see references/indexers.md)
--   social_follows (account, identity, first_seen, gone_at)
--   social_posts (id, author identity, text, metrics, posted_at)
--   engagements (post_id, identity, kind: reply | quote | repost, at)
--   fit (person_id, score, match, readiness, reach, why)                   (see references/fit.md)
```

Row-level security on every private table: `workspace_id = current_setting('oslo.workspace', true)`.
The app connects as a role that does not own the tables.

## Channels

A **filter channel** is a saved query over people. The filter is small JSON, so a team (or its
agent) can add one without code:

```yaml
channels:
  - { name: outreach,  filter: { stage: [contacted, in_conversation] } }
  - { name: community, filter: { stage: [community] } }
  - { name: kols,      filter: { tags: [kol] } }
  - { name: followers, filter: { follows: true } }          # has an X identity that follows the product
  - { name: mine,      filter: { pic: "$me" } }
  - { name: engaged,   filter: { engaged_days: 14 } }        # replied, quoted or reposted in 14 days
```

Supported keys: `stage`, `tags`, `pic`, `has_identity` (wallet | x | telegram), `follows`,
`engaged_days`, `min_fit`, `min_value`, `org_kind`. All keys must match (AND); a list means any of.

A **list channel** is a hand-picked set (`channel_members`), for a campaign or a weekly board.
Dragging someone into it adds a pointer, never a copy.

## Settings file

```yaml
product: { name: "Your product", trades: [covered calls], chains: [solana] }
team:                                  # shown with the team pill, never as contacts
  - { name: Alex, x: alex_handle }
stages:
  people: [prospect, contacted, in_conversation, community]      # the same four everywhere
  orgs:   [prospect, contacted, in_talks, integrating, live, paused]
tags: [kol, desk, trader, community, media]
channels: [...]                        # see Channels
fit: { readiness: { sells: 0.5, tenor: 0.3, recency: 0.2 }, min_holding_usd: 25000 }
assets: [SOL, BTC]
sources: [ ... ]                       # indexers and their freshness targets (references/data-health.md)
```

## API

| Call | Does |
|---|---|
| `GET /people?channel=<id>&q=` | people in a channel, already in the row format (name, value, fit, stage) |
| `GET /people/<id>` | the card: identities, orgs, holdings, fit breakdown, history, notes |
| `POST /people/<id>` `{ stage? pic? tags? note? archived? }` | the one write path; writes history |
| `POST /people` `{ identities: [...] , name? }` | find-or-create by identity; never duplicates |
| `POST /people/merge` `{ keep, drop }` | moves identities, notes and history to `keep`; sets `merged_into` |
| `GET /channels`, `POST /channels` | list and save channels |
| `GET /orgs`, `POST /orgs/<id>` | the same for organisations |

Imports, widgets and indexers all go through `POST /people` (find-or-create by identity), so a person
found twice from two sources ends up as one record with two identities.

## Screens

- **Row:** name, value, fit, stage. Sub line: `@handle · short wallet`, or the name. No status tags.
- **Card:** identities with status, orgs, holdings, positions ending soon, fit breakdown, PIC,
  channels they're in, notes, stage history.
- **Right-click:** stage, PIC, add to channel, open card, archive.
- **Home:** widgets you add, remove and reorder; each widget returns person references and uses the row.

## Done when

- A second product (for example lending) sets up from an empty database with sample data and gets
  useful channels and a ranking by editing `oslo.config.yaml` only, with no code changes.
- Importing the same CSV twice adds nobody new; a person found by wallet and by X is one record.
- Changing a stage in any channel shows in every other channel and in the card, with one history row.
- `npm test` covers the rules above.

## Where the starter app is today

`app/` already follows rules 1, 4 (partly), 7 and 8, but not yet the full model:

| Here | Starter today | Next |
|---|---|---|
| People + identities | `contacts` with `wallets[]` and `x_handle` columns | split into `people` + `identities` |
| Orgs | none | add `orgs` + `person_orgs` |
| Channels | home widgets only | add filter and list channels; widgets become channels on the home screen |
| Stages | seven in the example config | the four people stages above; org stages separate |
| Team | none | `team` in config, team pill |
| Ranking per product | one fit formula | per-product fit rules in config, edited without code |

## Roadmap: as good as Slack, HubSpot and Clay, for crypto

Take each tool's best idea and build it on what none of them has: wallets and onchain activity as part of every person.

| Order | Build | Borrowed from | Done when |
|---|---|---|---|
| 1 | One person, one record (people + identities + orgs, data moved after a dry run) | HubSpot's contact record | every list reads `people`; the same CSV twice adds nobody |
| 2 | **Timeline on the person card**: stage changes, conversations, outreach, posts, follows, channels, onchain events, newest first | HubSpot | one card answers "what happened with this person" |
| 3 | **Team layer**: comments with @mentions on any person (they land in the mentioned person's board), a team activity feed, Cmd+K search, optional Slack/Telegram alerts | Slack | a teammate never has to ask "who talked to them?" |
| 4 | **Columns from sources**: "+ Add column" in a list, pick a source (holdings, X profile, labels, AI summary), see the cost, preview 10 rows, then fill; each cell keeps its source and date | Clay | a new signal is a column, not a code change |
| 5 | **Merge duplicates, custom fields, reports** (stage conversion, time in stage, by PIC) | HubSpot | duplicates merge with history kept; a workspace adds its own fields |

Rules that still apply: Oslo tracks, it doesn't nudge (no daily to-do lists); it never sends a message by itself;
wallet data decides who, never what you say.
