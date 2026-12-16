# Team access (next milestone, not built)

Status: design only. Nothing here is implemented or verified. Don't tell a user that invitations, hosted
sign-in or Slack work until the checks at the end pass with a real second user.

## What a team gets

One shared workspace that every teammate opens from their own computer, signed in with their email.
The owner keeps using the local app they built with their agent. It connects to the same shared data.

```
 owner's Mac                     shared workspace                    teammates
 Oslo (local app) ──DATABASE_URL──▶ Postgres (e.g. Supabase) ◀── hosted Oslo ◀── browser, email sign-in
 agent (Claude Code, Codex)         auth: email magic link        roles: owner / admin / member / viewer
                                    events API (public URL)  ◀── payment / booking tools, relays
                                                              ──▶ Slack (separate integration)
```

## Steps, in the order the agent suggests them

1. **Move the data to a shared database.** The app already runs on any Postgres via `DATABASE_URL`
   (`app/lib/db.mjs`). The agent suggests a hosted option such as Supabase or Neon, asks before creating a
   project, copies the local workspace across (contacts, events, settings) and points the owner's local app
   at it. The local app keeps working the same way, now on shared data. Keys stay in `app/.env`.
2. **Host the dashboard.** The same `server.mjs` behind HTTPS (Render, Fly, a VPS) with `OSLO_HOST=0.0.0.0`.
   Hosting is off until sign-in is on. The local app stays on `127.0.0.1`.
3. **Email sign-in.** Use the database provider's auth (Supabase Auth magic links) or any OIDC provider.
   The server checks the session on every `/api/*` call and sets `oslo.workspace` from the membership,
   never from a header. The row-level security policies in `schema.sql` already scope every private table to
   `current_setting('oslo.workspace')`.
4. **Invites and roles.** New tables:
   - `oslo.members (workspace_id, user_id, email, role, added_by, added_at)`, with role one of
     `owner`, `admin`, `member` or `viewer`.
   - `oslo.invites (workspace_id, email, role, token_hash, invited_by, expires_at, accepted_at)`.
   An invite email links to `/invite/<token>`. Signing in with the invited address accepts it. The token is
   single-use and expires in 7 days. Only owners and admins invite. Viewers can't change stages, owners or
   notes. Members can. Admins manage tools and invites. The owner can transfer ownership.
5. **Events from the internet.** With a public URL, payment and booking tools post straight to
   `/api/protocol-events` using the bearer key. Locally, a relay forwards them.

## Slack is separate from access

Being in a Slack channel never grants access to Oslo, and access to Oslo never posts anything to Slack.
A workspace admin installs the Oslo Slack app (OAuth, `chat:write` and `links:unfurl` only) and chooses:
- which channel gets alerts (for example first orders or new users), and how often,
- whether Oslo links unfurl with a preview, which shows only names and stages to people who can already see them.
The Slack token is stored server-side per workspace. Uninstalling removes it. Install only with the
workspace admin's explicit go-ahead, in a test Slack workspace first.

## Done means

- A second person, on another computer, receives an invite, signs in with that email and sees the
  same contacts and events as the owner. A third, uninvited email is refused.
- A viewer can't change a stage. A member can. Each role is checked in the server and in the database.
- The owner's local app and the hosted dashboard show the same new event within one refresh.
- Slack: with the app installed in a test workspace, one first order posts to the chosen channel.
  Removing the app stops it. Access to Oslo is unchanged either way.
