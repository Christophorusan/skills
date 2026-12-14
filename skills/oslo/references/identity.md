# Identity

Walk each wallet through a waterfall of public evidence and keep every claim with its source:
ENS / Basenames / Lens names → known labels (e.g. Arkham) → X → Farcaster → Telegram.

- Status is one of `unverified`, `matched`, `verified`, `wrong`. Only `verified` counts for outreach.
- **A failed lookup is not evidence.** Retry, try a second source, and leave the route
  `unverified`. Never delete it. (A lookup service once reported hundreds of real, active X
  accounts as nonexistent; it was failing quietly.)
- Many wallets, one person: link them only with strong evidence (same ENS, funds moved between
  them, or a person confirms). A shared X handle alone is a *candidate*, shown to a human.
