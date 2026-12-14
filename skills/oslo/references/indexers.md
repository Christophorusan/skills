# Indexers

One venue first. Get it running on a schedule before adding a second.

## The pattern

```python
for window in windows(since=cursor, until=now, size=hours(6)):
    rows = venue.fetch(window)
    upsert(rows)               # primary keys make it safe to run twice
    save_cursor(window.end)    # progress survives a crash or a timeout
```

- **Save progress after every window, never only at the end.** A scanner that saves at
  the end will, once a backlog builds up, time out before the end on every run and start
  over from the same place, forever, while looking busy.
- **Overlap windows a little** (e.g. one hour) and rely on upserts to drop duplicates.
- **Normalise addresses** (lowercase EVM addresses) before they become keys. Mixed case
  creates duplicates that break upserts later.
- Record `last_success` in `oslo.source_runs` at the end of every successful run.

## Where the data usually is

| Product | Venues to index first |
|---|---|
| Options | the options venues your users trade today (events or trade APIs) |
| Perps | perp DEX trade/position APIs or fills |
| Prediction markets | market resolution events and positions |
| Spot / memes | DEX swaps for the assets you list |
