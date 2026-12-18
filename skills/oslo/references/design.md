# The Oslo starting point

Ship the same app from `app/public`. A fresh install starts at Setup guide. The coding agent gathers the decisions and updates the app. Keep manual setup as a fallback. Public walkthroughs stay on the article. Discover is a separate read-only research view until the user saves a prospect.

## Layout

- Keep the sidebar narrow, text-only and free of brand logos. Put the workspace switcher first, then Home, Set up Oslo and Explore. Channels use a colored hash, a label and a count. Audiences contains Contacts, Outreach and Reports. Keep the agent, backend, team and display controls within reach.
- Keep the charcoal canvas, slightly lighter panels, white type, subtle gray dividers and single yellow selection. Mint shows completed steps. Blue and lavender distinguish selected factors. Use the tokens in `app/public/kit/pop.css`. Keep keyboard focus visible and label status in words.
- Use one progress bar and six expandable steps. Count a connection only when the app reads evidence. The sample banner must stay visible. On phones, collapse navigation behind the menu and preserve useful controls without horizontal page overflow.
- Use the same profile, owner and pipeline everywhere. A row shows the name, fit, value and stage. Distinguish activity on your protocol from outside activity. Click for details and provide an accessible way to edit the owner and stage. Avoid implying a public wallet is a verified person.
- Offer editable channels, ordering, groups, display theme and stages after setup. Keep existing settings across restarts. A channel is a filtered workspace view. It does not send Slack or Discord messages.

For each UI change check both a blank installation and the fictional example, desktop and phone. Recheck viewer access and keyboard navigation. Use only the fictional example for public screenshots.

## Interaction contract

The article uses a 600px reading column with wider examples, a desktop chapter rail and a phone chapter picker. Keep the animated introduction passive. Show the end state when reduced motion is enabled. Use labeled controls for interactive galleries. Show a date and distinguish modeled audiences from sourced activity. Never screenshot a customer installation.

Use charcoal #1b1c1f, panel #222327, text #f6f5ff, divider #34363c, yellow #ffd23f for selection, green #2ec28b for completion, lavender #a99eea for Prospect, blue #4a86e8 for Contacted and orange #ff7344 for In talks. Pair colors with text. Keep the default left rail at roughly 248px on desktop. Collapse it on phones. Keep the next setup action and progress visible. Hide long storage paths until requested.

A fresh install opens Setup guide. Let the local agent move between approved screens. Preserve manual setup, dismissible notices, pause and keyboard access. Treat personal identity, product activity and relationship status as separate facts. Each analytics view should name its window, scope, unit, currency, last observation and missing data. Reserve dashes for unknowns and zeros for observed zero values.

## Use the shared kit

1. Open the app’s UI kit link. Pick the example closest to the user's decision. Hyperliquid shows first fills, OKX focuses on repeat swaps and North on repeat borrowing. See the Rules tab for distinct requests.
2. Read app/public/kit/README.md, examples.js and playground.js. Import from kit/index.js and load kit/styles.css once. Reuse the shell, navigation, profile activity, feed, table, stages, setup progress and metrics. Keep product-specific rules and data fetching outside the components.
3. Give a new request its own business question, evidence, unit, time window and validation. Confirm ambiguous requirements one at a time. Keep the user's chosen stages, access rules, overrides and approval gates.
4. Test an empty team and the chosen example separately. Verify keyboard navigation, narrow screens, both themes, escaped user fields and one drill-down against the source. Ensure duplicate events cannot inflate totals. Report what was tested and any missing inputs.
