# Triggers

A trigger is the moment someone's money comes free. That's when a message helps instead of interrupts.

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
