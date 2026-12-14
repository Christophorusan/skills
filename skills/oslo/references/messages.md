# Messages

Journey: warm up → first message → nudge (day 6) → last touch (day 12) → silence.

Every draft runs `scripts/check-message.mjs` as it's written. Default checks:

1. **No figures.** Never quote someone's trading back to them. "I saw you traded $13M" reads as surveillance.
2. **No promised returns.** No APY, "guaranteed", "risk-free".
3. **One question.** Ask how they trade; don't pitch.
4. **Short.** Under ~300 characters for a DM.

Add product-specific rules in `oslo.config.yaml` under `messages.rules`.
