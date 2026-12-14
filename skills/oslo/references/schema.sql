-- Oslo starter schema (Postgres). Shared public facts + one private workspace per team.
create schema if not exists oslo;

-- Public layer: facts anyone could read onchain.
create table oslo.wallets (id text primary key, chain text not null, address text not null, unique (chain, address));

-- Latest value per wallet + metric; history only when it moves (see data-health.md).
create table oslo.activity_current (
  venue text, wallet_id text references oslo.wallets(id), metric text,
  value numeric, observed_at timestamptz not null, source text not null,
  hist_value numeric,                      -- last value written to history
  primary key (venue, wallet_id, metric));
create table oslo.activity_history (
  venue text, wallet_id text, metric text, value numeric, observed_at timestamptz, source text,
  primary key (venue, wallet_id, metric, observed_at));

-- Positions with an end date: expiries, market resolutions, closes.
create table oslo.positions (
  venue text, wallet_id text, asset text, kind text,        -- 'option' | 'prediction' | 'perp'
  ends_at timestamptz, notional_usd numeric, side text, observed_at timestamptz,
  primary key (venue, wallet_id, asset, kind, ends_at));

-- Identity routes: every claim keeps its source and status.
create table oslo.routes (
  wallet_id text, kind text,                                -- 'ens' | 'x' | 'telegram' | 'farcaster' | 'label'
  value text, source text not null,
  status text not null default 'unverified' check (status in ('unverified','matched','verified','wrong')),
  checked_at timestamptz, primary key (wallet_id, kind, value));

-- Private layer: one workspace per team.
create table oslo.contacts (
  workspace_id text not null, wallet_id text, x_handle text, name text,
  stage text not null default 'prospect', pic text, notes text, opted_out boolean default false,
  primary key (workspace_id, wallet_id));
create table oslo.stage_events (
  workspace_id text, wallet_id text, from_stage text, to_stage text, by text, at timestamptz default now());
create table oslo.experiments (
  workspace_id text, id text, cohort jsonb, metric text, target text, guardrails text, outcome text,
  written_at timestamptz default now(), primary key (workspace_id, id));
create table oslo.source_runs (source text primary key, last_success timestamptz, last_error timestamptz, error text);

-- The database decides what a workspace can see, not the app.
alter table oslo.contacts enable row level security;
alter table oslo.stage_events enable row level security;
alter table oslo.experiments enable row level security;
create policy workspace_only on oslo.contacts for all
  using (workspace_id = current_setting('oslo.workspace', true))
  with check (workspace_id = current_setting('oslo.workspace', true));
create policy workspace_only on oslo.stage_events for all
  using (workspace_id = current_setting('oslo.workspace', true))
  with check (workspace_id = current_setting('oslo.workspace', true));
create policy workspace_only on oslo.experiments for all
  using (workspace_id = current_setting('oslo.workspace', true))
  with check (workspace_id = current_setting('oslo.workspace', true));
