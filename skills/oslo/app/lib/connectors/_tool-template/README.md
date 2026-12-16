# Business tool connector (for your agent)

Use this to connect a tool Oslo doesn't have yet: Stripe, Square, Shopify, Calendly, a form, Gmail, an ads account.

1. Copy this folder to `lib/connectors/custom/<tool-id>/` (lowercase id, e.g. `stripe`). Oslo loads it on restart.
2. `manifest.json`: id, name, kind (`orders`, `bookings`, `signups`, `leads`, `messages`), `about`, and `needs`
   (the env var names for keys, e.g. `["STRIPE_API_KEY"]`). Keys go in `app/.env`, never in chat or code.
3. `sample.json`: one real response from the tool with personal details replaced. It's what the preview shows
   until the key is added.
4. `connector.mjs`: replace `fetchRaw` (call the API, use the checkpoint) and `mapEvent` (who, what, when, amount).
   Identify people by `email`, `phone` or `customer: "<tool-id>:<their id>"` so events land on the right contact.
5. Restart Oslo (`node scripts/launch.mjs --restart`), open **Connect a tool**, preview, then import.
   It counts as connected only when one real event shows on a customer. Importing twice adds nothing.

Ask the user before using a paid API, reading a mailbox or importing. Read only what the user agreed to.
Pause and Disconnect in the app stop syncing. Neither deletes the code or the events already saved.
