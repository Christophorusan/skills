# Give a team access to Oslo

**Pilot status.** The product includes owner setup, email codes, invitations and role checks. Tests use simulated email delivery and a temporary database. Before real users join, verify identity, mail, HTTPS and database recovery with the team's own infrastructure. Every deployment serves **one** private team. Keep separate teams in separate apps, databases, authentication projects and secret stores.

## Choose where to run

- **Preview or personal use.** Run `node scripts/launch.mjs --open`. Only a browser on that computer can access the loopback server. The computer account is the trust boundary. Local apps can access records. Do not expose the port or send a localhost link to a colleague.
- **First team.** Start with an approved Supabase project for Postgres and email authentication, plus one persistent Node server behind HTTPS. The owner can invite coworkers to the shared URL. There is no public self-serve provisioning or cross-company admin console.
- **Existing infrastructure.** A dedicated, compatible PostgreSQL database such as Amazon RDS can replace the database. Supabase Auth still supplies email verification. Keep compliance, network and backup policies with the host organization. Oslo does not provision cloud resources.

## Set up one shared deployment

1. Approve the hosting boundary, administrators, costs, retention, geographic region and data categories. Start with an empty database. Use a server-only database role with permission to create the `oslo` schema and run its migrations. Keep the schema private and out of exposed APIs. Use a direct or session connection with verified TLS. Avoid transaction pooling because Oslo sets a session variable. See [Supabase connections](https://supabase.com/docs/guides/database/connecting-to-postgres). Use the correct CA certificate on the host if needed. Never disable certificate validation.
2. Set the Supabase Auth site URL to the exact HTTPS origin. Enable email signup with verification. In both **Confirm signup** and **Magic Link** templates, include `{{ .Token }}` for the code and `{{ .SiteURL }}` to open the team. Set up an approved sender and [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) for external delivery. See [email OTP setup](https://supabase.com/docs/guides/auth/auth-email-passwordless). The app checks the workspace membership list independently. Direct Auth signup grants no Oslo access.
3. Deploy the full skill folder from a clean distribution. Keep credentials out of the bundle. Set these as server environment variables, replacing placeholders privately.

```dotenv
OSLO_ACCESS=team
OSLO_HOST=0.0.0.0
OSLO_PUBLIC_URL=https://oslo.example.org
OSLO_OWNER_EMAIL=owner@example.org
SUPABASE_URL=https://PROJECT.supabase.co
SUPABASE_PUBLISHABLE_KEY=REPLACE_WITH_PUBLISHABLE_KEY
DATABASE_URL=REPLACE_WITH_DEDICATED_POSTGRES_CONNECTION
OSLO_PROTOCOL_EVENTS_KEY=REPLACE_WITH_UNIQUE_RANDOM_SECRET
```

Use an origin without path or trailing slash. Use only the publishable key for Auth. Keep `OSLO_DATA_DIR` unset. Choose at least 32 random bytes per server secret. Only enable `OSLO_AGENT_KEY` if owner-level agent access is approved. Generate it separately from the event secret. Set `PORT` if required. Never paste real values into chat.

4. From `app/` run `npm ci --omit=dev` then `npm start` with Node.js 20+. The server initializes the schema on startup. Terminate TLS at the host and restrict direct access to the server port. Run one persistent instance. Sessions and some rate limits are held in memory. Restarting signs everyone out. Put rate limits on the public endpoint and exclude request bodies, credentials, codes and cookies from logs.
5. Sign in with the configured owner email. Complete setup, or restore an approved private export into the empty target before entering data. Verify the workspace name, activation rule and counts. Open **Team & access** and choose a viewer or member. Sending an invitation triggers a real email. A recipient can use **Already have a code?**, or request a fresh code at the same URL. Invitations expire after seven days. Expired codes and expired invitations are separate. Revoke and re-invite to change a role.

| Access | Scope |
| --- | --- |
| Owner | Configure data sources, change settings, manage people, export and restore. The signed-in owner manages invitations. |
| Member | Read workspace data and add contacts, change stage, assign and edit notes. Joined members are eligible for assignments. |
| Viewer | Read workspace data, including contact details. No edits or backup endpoint. |
| Agent key | Broad owner API rights including customer data and exports, except invitations. Restrict to the owner's trusted environment. |
| Event key | Send authenticated batches to the event endpoint only. Keep it on the backend. |

## Verify before inviting a wider team

- With permission, test the owner and two separate test inboxes in separate browsers. Check delivery outside the project team. Check denied access for a stranger, a viewer edit and a revoked session. Confirm member edits refresh in the owner browser and the owner can assign an accepted member.
- Verify the first genuine protocol event end to end, then retry with the same ID. Review freshness, failed refreshes, opt-outs and source permissions. Record the earliest history available and avoid inferring identity from an address.
- Test owner backup and restore with a disposable empty target. Review schedules before enabling credentials. Set up provider snapshots, recovery tests, employee departure procedures, necessary audit logs and retention limits. Reassign contacts before revoking a teammate. Document the support owner and recovery route.
- For an authorized agent, set `OSLO_TEAM_URL` to the exact origin and `OSLO_AGENT_KEY` in a protected client environment. Run `node scripts/handoff.mjs check --agent "agent name"`. The CLI uses `x-oslo-agent-key` for team API requests. Sending events requires `OSLO_PROTOCOL_EVENTS_KEY` separately. Remove credentials from the client after use and rotate them on handoff.
- Email login and invitation delivery are separate from inbox sync, Slack, newsletters and customer outreach. Those services need their own integration and permission.
