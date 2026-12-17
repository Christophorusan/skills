# Segments and fit

The following is a reference model for customization. The workspace has its own saved groups and priorities. Verify the active scoring code before interpreting a score.

Example segments can be defined in `oslo.config.yaml` (e.g. "options sellers, 90 days",
"holders of a listed asset with no options yet", "power users: 20+ trades in 90 days").

**Fit** multiplies three factors, each 0–1, so a zero anywhere sinks it:

```
fit = 100 × match × (0.5 + 0.5 × readiness) × reach
```

- **match**: how much of what they trade is what the product lists (percentile against all traders seen).
- **readiness**: do they already do the thing (e.g. sell options), at your rhythm (weekly), recently.
- **reach**: can we get to them (a verified route). Kept soft (the example assumes a 0.5 floor, which the caller must apply) so wallet-only traders aren't buried.

Weights and definitions are in config. Show the user the top 10 and bottom 10 before shipping a change to the score.
`scripts/fit.mjs` is a reference implementation.
