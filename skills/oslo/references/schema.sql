-- Oslo schema (Postgres). Safe to run more than once.
-- Public layer: facts anyone could read onchain. Private layer: one workspace per team.
create schema if not exists oslo;

-- ---------- Public layer ----------
create table if not exists oslo.wallets (
  id text primary key,                       -- '<chain>:<address>'
  chain text not null, address text not null, label text,
  unique (chain, address));

-- Latest value per wallet + metric; history only when it moves (see data-health.md).
create table if not exists oslo.activity_current (
  venue text, wallet_id text references oslo.wallets(id), metric text,
  value numeric, observed_at timestamptz not null, source text not null,
  hist_value numeric,                        -- last value written to history
  primary key (venue, wallet_id, metric));
create table if not exists oslo.activity_history (
  venue text, wallet_id text, metric text, value numeric, observed_at timestamptz, source text,
  primary key (venue, wallet_id, metric, observed_at));

-- What each wallet holds right now, in USD.
create table if not exists oslo.holdings (
  wallet_id text references oslo.wallets(id), asset text,
  amount numeric, usd numeric, observed_at timestamptz not null default now(), source text not null,
  primary key (wallet_id, asset));

-- Positions with an end date: expiries, market resolutions, closes.
create table if not exists oslo.positions (
  venue text, wallet_id text, asset text, kind text,        -- 'option' | 'prediction' | 'perp'
  ends_at timestamptz, notional_usd numeric, side text, observed_at timestamptz,
  primary key (venue, wallet_id, asset, kind, ends_at));

-- Identity routes: every claim keeps its source and status.
create table if not exists oslo.routes (
  wallet_id text, kind text,                                -- 'ens' | 'x' | 'telegram' | 'farcaster' | 'label'
  value text, source text not null,
  status text not null default 'unverified' check (status in ('unverified','matched','verified','wrong')),
  checked_at timestamptz, primary key (wallet_id, kind, value));

-- Fit score per wallet (scripts/score.mjs writes it; see fit.md).
create table if not exists oslo.fit (
  wallet_id text primary key references oslo.wallets(id),
  score int, match numeric, readiness numeric, reach numeric, why text,
  computed_at timestamptz default now());

create table if not exists oslo.source_runs (
  source text primary key, last_success timestamptz, last_error timestamptz, error text, rows int);

-- ---------- Private layer (one workspace per team) ----------
-- One contact = one person. Followers, mentions, wallets and imports all point here.
create table if not exists oslo.contacts (
  workspace_id text not null, id text not null,
  name text, x_handle text, telegram text,
  wallets text[] not null default '{}',      -- oslo.wallets ids
  stage text not null default 'prospect', pic text,
  tags text[] not null default '{}', notes text,
  opted_out boolean not null default false, added_from text,
  created_at timestamptz not null default now(),
  primary key (workspace_id, id));
create unique index if not exists contacts_x on oslo.contacts (workspace_id, lower(x_handle)) where x_handle is not null;
-- Customers who aren't wallets: email and phone, from a payment tool, a booking app or a spreadsheet.
-- Their stable ids ('email:<address>', 'phone:<digits>', '<tool>:<customer id>') live in wallets[] next to
-- wallet addresses, so events, new users and the contact card resolve the same way for every kind of business.
alter table oslo.contacts add column if not exists email text;
alter table oslo.contacts add column if not exists phone text;
-- Kept from imports so follow-ups and "what's working" have something real to stand on.
alter table oslo.contacts add column if not exists company text;
alter table oslo.contacts add column if not exists source text;            -- how they found you: ads, referral, website
alter table oslo.contacts add column if not exists last_activity_at timestamptz;

create table if not exists oslo.stage_events (
  workspace_id text not null, contact_id text, from_stage text, to_stage text, by text,
  at timestamptz not null default now());
create table if not exists oslo.experiments (
  workspace_id text not null, id text, cohort jsonb, metric text, target text, guardrails text, outcome text,
  written_at timestamptz default now(), primary key (workspace_id, id));

-- Widget data that belongs to a team (their X account, their mentions).
create table if not exists oslo.x_followers (
  workspace_id text not null, handle text not null,         -- lowercase
  name text, followers int, first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(), gone_at timestamptz,
  primary key (workspace_id, handle));
create table if not exists oslo.mentions (
  workspace_id text not null, id text not null, handle text, name text, text text,
  likes int, views int, url text, posted_at timestamptz,
  primary key (workspace_id, id));

-- The home screen: which widgets a workspace shows, in what order and size.
create table if not exists oslo.widgets (
  workspace_id text not null, widget_id text not null,
  position int not null default 0, size text not null default 'm' check (size in ('s','m','l')),
  settings jsonb not null default '{}',
  primary key (workspace_id, widget_id));

-- The database decides what a workspace can see, not the app.
-- (Row-level security applies to roles that don't own the tables: connect the app as one in production.)
do $$
declare t text;
begin
  foreach t in array array['contacts','stage_events','experiments','x_followers','mentions','widgets'] loop
    execute format('alter table oslo.%I enable row level security', t);
    execute format('drop policy if exists workspace_only on oslo.%I', t);
    execute format($p$create policy workspace_only on oslo.%I for all
      using (workspace_id = current_setting('oslo.workspace', true))
      with check (workspace_id = current_setting('oslo.workspace', true))$p$, t);
  end loop;
end $$;

-- ---------- Activity events and coverage (Hyperliquid showcase, connectors) ----------
-- One row per observed event, with a stable id so repeat syncs never double count.
create table if not exists oslo.events (
  event_id text primary key,                -- '<source>:<native id>'
  wallet_id text not null references oslo.wallets(id),
  venue text not null,                      -- 'hyperliquid', 'aave', ...
  kind text not null,                       -- 'fill', 'swap', 'deposit', 'borrow', 'stake', ...
  asset text, usd numeric,
  at timestamptz not null,                  -- when it happened onchain
  source text not null,                     -- 'fixture', 'hyperliquid-api', 'csv import'
  fetched_at timestamptz not null default now());
create index if not exists events_wallet on oslo.events (wallet_id, venue, at desc);

-- What each source has actually looked at, so "no fill" is never confused with "not checked".
create table if not exists oslo.coverage (
  venue text not null, wallet_id text not null, checked_from timestamptz, checked_to timestamptz,
  source text not null, primary key (venue, wallet_id));

-- Workspace settings an agent or a person can change without code: goal weights, group order, names.
create table if not exists oslo.settings (
  workspace_id text not null, key text not null, value jsonb not null, updated_at timestamptz not null default now(),
  primary key (workspace_id, key));
alter table oslo.settings enable row level security;
drop policy if exists workspace_only on oslo.settings;
create policy workspace_only on oslo.settings for all
  using (workspace_id = current_setting('oslo.workspace', true))
  with check (workspace_id = current_setting('oslo.workspace', true));

-- Sync bookkeeping per connector (checkpoint, last success, last error).
create table if not exists oslo.connector_runs (
  connector text primary key, checkpoint jsonb, last_success timestamptz, last_error timestamptz, error text, rows int);

-- First-use rules and their saved results. An observed wallet is an activity record.
create table if not exists oslo.first_use_rules (
  workspace_id text primary key,
  venue text not null,
  kind text not null,
  enabled_at timestamptz not null,
  active boolean not null default true
);
create table if not exists oslo.new_users (
  workspace_id text not null,
  venue text not null,
  wallet_id text not null references oslo.wallets(id),
  event_id text not null references oslo.events(event_id) on delete cascade,
  saved_at timestamptz not null default now(),
  primary key (workspace_id, venue, wallet_id)
);
create index if not exists new_users_latest on oslo.new_users (workspace_id, saved_at desc);
create index if not exists events_first_use on oslo.events (wallet_id, lower(venue), lower(kind), at);

do $$
declare t text;
begin
  foreach t in array array['first_use_rules','new_users'] loop
    execute format('alter table oslo.%I enable row level security', t);
    execute format('drop policy if exists workspace_only on oslo.%I', t);
    execute format($p$create policy workspace_only on oslo.%I for all
      using (workspace_id = current_setting('oslo.workspace', true))
      with check (workspace_id = current_setting('oslo.workspace', true))$p$, t);
  end loop;
end $$;

create or replace function oslo.capture_first_use() returns trigger language plpgsql as $$
declare rule oslo.first_use_rules%rowtype;
begin
  if new.source = 'fixture' then return new; end if;

  select * into rule from oslo.first_use_rules
  where workspace_id = current_setting('oslo.workspace', true)
    and active and venue = lower(new.venue) and kind = lower(new.kind);
  if not found or new.at < rule.enabled_at then return new; end if;

  insert into oslo.new_users (workspace_id, venue, wallet_id, event_id)
    select rule.workspace_id, rule.venue, new.wallet_id, new.event_id
    where not exists (
      select 1 from oslo.events prior
      where prior.wallet_id = new.wallet_id and lower(prior.venue) = rule.venue
        and (rule.kind = 'wallet_connected' or lower(prior.kind) = rule.kind)
        and prior.source <> 'fixture'
        and prior.event_id <> new.event_id and prior.at <= new.at
    )
    on conflict (workspace_id, venue, wallet_id) do nothing;
  -- For a crypto team a new activation enters the CRM once. Preserve imported stages,
  -- owners and opt-outs. Never infer a real name, address link or permission to contact.
  if found and exists(select 1 from oslo.settings where workspace_id=rule.workspace_id
        and key='home:layout' and value->'setup'->>'sector'='crypto')
      and not exists(select 1 from oslo.contacts c where c.workspace_id=rule.workspace_id
        and new.wallet_id=any(c.wallets)) then
    insert into oslo.contacts(workspace_id,id,wallets,stage,added_from,source)
      values(rule.workspace_id,'event-'||md5(new.wallet_id),array[new.wallet_id],'activated','first-use',new.venue)
      on conflict do nothing;
    if found then
      insert into oslo.stage_events(workspace_id,contact_id,to_stage,by)
        values(rule.workspace_id,'event-'||md5(new.wallet_id),'activated','protocol');
    end if;
  end if;
  return new;
end $$;

drop trigger if exists capture_first_use on oslo.events;
create trigger capture_first_use after insert on oslo.events
  for each row execute function oslo.capture_first_use();
