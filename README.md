# Oslo

Oslo helps crypto teams find prospects, see who actually used their protocol and manage follow-ups in a workspace they own.

## First run

Use Node.js 20 or later with npm. Run these commands from this repository.

```sh
cd skills/oslo
node scripts/launch.mjs --open
node scripts/handoff.mjs check --agent "Local agent"
```

If you received the starter ZIP, unzip it and start in the `oslo` folder. The launcher opens Oslo in your browser. The launcher prints two URLs. The team starts empty. The separate Hyperliquid example has 12 fictional contacts and six users with recorded trades. No endorsement or real customer activity is implied. To open the example directly use `node scripts/launch.mjs --demo --open`.

One local workspace lives in `~/Oslo-Crypto`. Set `--dir` consistently for another installation. Use `--stop` to close a running copy. See [the agent skill](skills/oslo/SKILL.md) for the guided handoff and preview commands. A chat without local tools cannot install or verify Oslo.

## One team, one workspace

Keep the default charcoal interface, editable pipeline, text channels, saved audiences and guide. Use the agent to preview contacts, review overlapping identities, connect an approved feed and test a real first activation. Public market volume and wallet labels alone do not identify a customer. Customer outreach stays with the team.

For shared access follow [the team guide](skills/oslo/references/team-access.md). One private deployment per team uses HTTPS, Postgres and Supabase email codes. Sign-in and invitations have been exercised with a simulated email service. Verify hosted mail, database restore, authorization and protocol coverage before inviting a production team.

## Development

Run `npm ci` and `npm test` from `skills/oslo/app` in an isolated test environment. Run `node site-preview/package.mjs` from the repository root to prepare the local pilot download next to the static overview at `site-preview/oslo/index.html`. Only that static overview and a clean starter bundle are intended for distribution. Keep private settings, databases, exports, keys and logs out of the package.
