# Experiments

Write it down before the first message goes out, in `oslo.experiments`:

```
cohort      who, how many, which segments
metric      the one number that decides it
target      the bar, set before starting
guardrails  what must not get worse (opt-outs, complaints, follow-ups after the last touch)
outcome     what success means downstream (e.g. a first trade within 14 days)
```

- Small cohorts read whether a message lands. They don't prove cause.
- To claim contact *causes* trading, keep a **holdout**: similar people you deliberately don't contact.
- Before comparing two groups, check what else differs between them (size, tenor, strike distance,
  time to expiry). A real number compared the wrong way is still wrong.
- If the outcome data isn't there yet, show *awaiting data*, never a guess.
