# Triggers

## First use

In your protocol workspace, open **Triggers** and enter your protocol ID and the first action you want to track, such as `mori` and `trade`, or `aave` and `deposit`. Import available history before enabling the rule. The event names must match your connector.

From that point on, Oslo saves one **New users** record per wallet and protocol when it sees a qualifying event and has no earlier matching activity on file. The record includes the actual action, time and source. In the crypto workspace, a qualifying new record creates an anonymous contact at Activated or matches the exact ID on an existing contact. An existing owner, opt-out and manually assigned stage stay intact. Pause the trigger to stop saving new records.

- Scheduled connectors and event CSV imports use the same rule.
- For a live feed, set `OSLO_PROTOCOL_EVENTS_KEY` to a random secret of at least 24 characters in the server environment. Configure your protocol backend or indexer to send confirmed events to `POST /api/protocol-events` with `Authorization: Bearer <secret>` and a JSON body. For a remote sender, use a local worker or a private deployment. Keep the dashboard private. Verify the matching event in the setup guide and check its source and timestamp in the profile. A historical import alone does not establish a live connection.
- Send `{"events":[{"id":"tx-hash:log-index","wallet":"<wallet address>","venue":"mori","kind":"trade","at":"<event time in ISO 8601>","asset":"HYPE"}]}`. Keep the same event ID when retrying. Use the user wallet from the event, such as the deposit beneficiary, and send batches of at most 100 events.

### Wallet connection alerts

Choose **Connects a wallet** in **Triggers**. The event name is `wallet_connected`. Report a successful connection from the app backend.
Use the actual timestamp and a stable unique event ID per connection. Keep the bearer secret server-side.
A wallet connection alone does not prove ownership or identify a person.

```json
{"events":[{"id":"session-42:connected","wallet":"<wallet address>","venue":"mori","kind":"wallet_connected","at":"<ISO 8601 time>"}]}
```

A blockchain indexer cannot see the connection itself. Send later trades and deposits with separate IDs and
their own event types. A wallet with earlier activity on the same protocol counts as returning for this rule.
Other rules, like first trade, check for earlier activity of that specific type. Backfill before enabling.
With incomplete history, “new” means new to Oslo’s records.

The visible team workspace checks every 15 seconds. Select **View activity** to see the saved events, set
a stage and assign a teammate. When the tab is closed the feed still saves events while the server is running.
The local starter listens on loopback. Keep the full app private. For a remote app, use an authenticated
server-side relay or a local connector that reads its events. Do not expose the workspace API publicly.

## When money comes free

Use a separate rule for events that return capital to a wallet.

| Product | Trigger |
|---|---|
| Options | an expiry in the next 7 days |
| Prediction markets | a market they hold resolves |
| Perps | a position closes (take profit, stop, liquidation) |
| Lending | a loan is repaid or a deposit unlocks |

```sql
select wallet_id, venue, asset, kind, ends_at, notional_usd
from oslo.positions
where ends_at between now() and now() + interval '7 days'
  and notional_usd >= :min_notional
order by ends_at;
```

Each row becomes a card: what Oslo suggests, one question with no numbers in it, and buttons
(act, schedule, snooze, dismiss). Nothing is sent automatically.

Check the timing against your own data before trusting it: measure how much settled money goes
back to work within 7 days, and how much of that on the day itself.
