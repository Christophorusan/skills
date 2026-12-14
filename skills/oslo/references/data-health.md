# Data health

**"The job ran" is not "the data is fresh."** Give every source a freshness target and judge it by
time since its last success.

```js
// [id, name, minutes between runs]
const SOURCES = [["trades", "Venue trades", 10], ["positions", "Open positions", 20], ["daily", "Daily snapshot", 1440]];
// stale  = no success for 3 runs (frequent jobs) or 1.5 intervals (daily jobs)
// failing = last error newer than last success
```

- **Failed steps fail the run.** A job that catches its own error and finishes green looks healthy while broken.
- **Store current state, not daily copies.** One current row per wallet + metric; write history only when
  the value moves more than 20% (or the wallet is new). Keep full history for the activity you care about most.

```
keep_history = is_core_activity or is_new or abs(value - last_saved) > 0.20 * max(abs(last_saved), 1)
```

- **Known-answer tests.** For anything that answers questions in plain English, keep a set of fixed questions
  with known answers and run them after every change.
