# Connector template

Copy this folder to `lib/connectors/<your-id>/`, rename, and fill in the four parts. Register it in
`lib/connectors/index.mjs`. Run `npm test`: the template test checks your connector against `sample.json`.

| File | What it is |
|---|---|
| `manifest.json` | id, name, kind (activity, balances, enrichment, catalogue), required access, cost, coverage, `needs` (env vars) |
| `sample.json` | one real-looking response from the source, used for the preview and the test (no secrets) |
| `connector.mjs` | `preview(input)` (5 rows, nothing written), `run(db, input)` (writes), `mapEvent(raw)` (field mapping) |

Rules every connector follows:
- **Stable ids** (`<source>:<native id>`) so a repeat sync adds nothing; keep a checkpoint for incremental sync.
- **Coverage**: record what was actually checked (`oslo.coverage`), so "nothing found" never means "not checked".
- **Bounded retries** on rate limits; on failure keep the last good data, record the error, never invent rows.
- **Network first, then writes**; never hold a database transaction open across a network call.
- **Keys** live in `app/.env`, are read server-side only, and never appear in previews, logs or prompts.
- **Evidence, not proof**: labels and social matches are saved as `unverified` routes for a person to review.
