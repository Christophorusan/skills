# Oslo

Oslo helps crypto teams find prospects, see who actually used their protocol and manage follow-ups in a workspace they own.

## First run

Use Node.js 20 or later with npm. Run these commands from this repository.

```sh
cd skills/oslo
node scripts/launch.mjs --open
node scripts/handoff.mjs check --agent "Local agent"
```

For a ZIP, extract the oslo folder first. The launcher opens one local team with an empty contact list. Public accounts in Discover are external research. Saving one requires review. The fictional Hyperliquid workspace appears in the article only.

Read the [product specification and audit](PRODUCT.md), [interface contract](skills/oslo/references/design.md) and [release handoff](HANDOFF.md).

One local workspace lives in `~/Oslo-Crypto`. Set `--dir` consistently for another installation. Use `--stop` to close a running copy. See [the agent skill](skills/oslo/SKILL.md) for the guided handoff and preview commands. A chat without local tools cannot install or verify Oslo.

## One team, one workspace

Keep the default charcoal interface, editable pipeline, text channels, saved audiences and guide. Use the agent to preview contacts, review overlapping identities, connect an approved feed and test a real first activation. Public market volume and wallet labels alone do not identify a customer. Customer outreach stays with the team.

For shared access follow [the team guide](skills/oslo/references/team-access.md). One private deployment per team uses HTTPS, Postgres and Supabase email codes. Sign-in and invitations have been exercised with a simulated email service. Verify hosted mail, database restore, authorization and protocol coverage before inviting a production team.

## Development

Run `npm ci` and `npm test` from `skills/oslo/app` in an isolated test environment. Run `node site-preview/package.mjs` from the repository root to prepare the local pilot download next to the static overview at `site-preview/oslo/index.html`. Only that static overview and a clean starter bundle are intended for distribution. Keep private settings, databases, exports, keys and logs out of the package.
