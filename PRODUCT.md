# Oslo · Product specification and implementation audit

17 December 2026 · Review candidate based on 1079dcb · Private working tree

Oslo is a skill that helps your agent build and run a growth workspace for your company. The first audience is crypto teams. An account can also be a finance product’s customer ID. Teams should be able to explain why a relationship matters, who owns the next action and how the product benefits over time.

## Release boundary

This is a synthesis of the interview by decision range. It records the product direction and the narrower behavior verified in the code. Use the test record in HANDOFF.md for evidence. A design decision alone never makes an integration available.

| Decisions | Product commitment | Candidate and remaining work |
|---|---|---|
| 01–08 | Install an owned web workspace through an external coding agent. Start locally, then move to private infrastructure. One organization can offer several products. Review the proposed product, activation and recurring value. | Local PGlite, shared Postgres configuration and a single primary activation rule exist. The skill can use an approved public URL for context. Multiple product dashboards and independent scores need storage changes. |
| 09–14 | Choose complementary sources. Keep identity evidence, freshness and confidence. Provide a searchable Explore feed, team channels, outreach and configurable views. | Connectors, dated public research, filters, channel creation, source notes and saved groups exist. Build cross-source conflict review, search across external news, chat and visibility controls. |
| 15–21 | Bring approved conversation context and commitments into follow-ups. Connect marketing, product, revenue and competitor signals. Keep the coding agent primary. | Notes, assignment, stages, alerts, follow-ups and reports exist. Add authorized inbox sync, private briefings, calendar, brand guidance and measured recommendations. Exclude automatic content generation. |
| 22–27 | Role-limited agents, shared decisions and budgets, separate organizations, progressive onboarding with pause and resume. | Team access and per-install separation exist. Local agent can focus an approved page. Design scoped grants, per-agent revocation, spend limits, logs and organization switching. |
| 28–35 | Open the same shell every time. Personalize groups and channels after approval. Keep the relationship pipeline apart from the first observed product event. | Guide, layout and editable stages persist. New default is Prospect → Contacted → Replied → In talks → Converted. Preserve legacy stages in use. Add drag controls and source-specific automatic stage rules only by choice. |
| 36–44 | Keep sparse wallet or email records. Match new activity, suggest additional evidence, classify primary and secondary roles and assign an owner. | Discovery saves reviewed prospects with notes. First-use events and contact imports are separate. Add governed automatic prospect creation, KOL, partner, investor, market maker, affiliate and provider roles, dated employment links, company cards and authorized conversation history. |
| 45–50 | Agree on goals before reporting. Ask for missing scope. Keep last good data, surface outages and pause dependent automations. | Local reports and connector status exist. Add dependency-based pauses and completeness checks. Keep the starter open source. |
| 51–60 | Public Hyperliquid walkthrough only. Fresh workspace opens empty. Agent can guide setup, accept an authorized team invitation and request admin changes. | No fictional CRM in the crypto launcher. Discover contains dated reference records. Local navigation can be paused. Verify actual shared mail, pairing, rollback and upgrade paths before rollout. |
| 61–63 | Multiple agents work on isolated branches with synthetic fixtures and shared task ownership. | Use the handoff protocol. Concurrent edits, scoped production reads and automatic merge checks need enforcement. |
| 64–73 | Editorial public guide, one setup link, animated opening, 18 chapters, gallery and recognizable profile examples. | The article shows Borsa, NMTD and Kirby with fictional team decisions. Treat profile images, aliases, addresses and reachability as separate claims. Recheck attribution and usage permissions before publication. |
| 74–79 | Stable sidebar, + creates a channel. Offer feed, analytics, chat, table, pipeline, calendar and custom views. Keep Explore, Audiences, Products and settings predictable. | Existing filtered channels and new # Analytics show real workspace records. Full tab composition, discussions and product navigation remain open. Hyperliquid example products include Perps, Spot, Prediction Markets and HyperEVM. |
| 80–90 | Let users approve suggested static or dynamic groups. Open a profile drawer from a contact. Prioritize activity, social links, language, products, verified holdings and history. | List, groups, wallet detail, source evidence and notes exist. Add profile modules, network filters, company membership and position-aware portfolio totals. Avoid double counting receipt tokens, LP components and shared custody. |
| 91–100 | Deliver tracking, discovery and analytics together. User chooses sources and budgets. Mobile access, masking, access history and independent setup verification gate release. | Candidate covers three narrow paths below. PWA notifications, policy controls, production-scale history and independent agent trials remain pending. |

## What counts as working

1. **User tracking.** Choose a first action. Import historical events before live events. Send a stable ID twice. One matching account should appear once in first use. A later event updates its history. Compare the current venue and coverage before calling it new. A wallet connection requires the website to report it.
2. **Discovery.** Review a public fill or vault leader. Check date, amount, identity caveat and source. Cancel without writing. Save once as Prospect. Repeating the import must avoid duplicates. External activity alone never proves adoption. Teams can also preview an organization shortlist via DefiLlama.
3. **Analytics.** Pick 7 or 30 rolling days. Count distinct account identifiers with events at the primary venue. Count trade and fill rows and sum their supplied USD amounts. Show the latest event and excluded unpriced trades. Inspect the top 20 accounts. Source integrations must avoid sending both an order and its fills as equivalent volume. Do not infer fees, unique humans or total protocol activity.

## Product rules for the next phases

- One shared relationship can have several product histories. Scope events by workspace, source, product and stable native ID. Retain occurred time, observed time, units, coverage and provenance. Keep unverified links reversible. Show verified, likely, unconfirmed, conflicting or unknown with evidence and dates. Give human overrides precedence. Never inherit a company’s assets onto an employee.
- Start with long-run net revenue where available. Define gross fees, rebates, incentives, refunds, reporting currency and horizon before computing it. Track retention, acquisition fit and relationship priority separately. Show missing inputs. Compare proposed weights against later outcomes before changing production rules.
- Let teams choose a goal, sources and budget before enrichment. Suggest relevant APIs, approved files, read-only SQL, indexers or webhooks. Arkham, Nansen, X and other providers require their own permissions. Check contradictory records before merging. Never send outreach or post to Slack from a discovery action.
- Marketing reports should separate impressions, organic reach, visits, signups, activation, returning accounts, DAU, WAU, MAU and net contribution. State attribution window, cohort denominator and data gaps. Measure newsletter opens, clicks and in-app conversion separately. Compare paid and organic results. Separate observed correlation from incrementality.
- Competitor channels need timestamped comparable fees, product activity and roadmap changes. Separate announcements from shipped changes. Route alerts only to approved channels. Stop dependent recommendations when a feed falls behind.
- Target roles include admin, growth, marketing, partnerships, analyst and guest. Enforce scopes at the server including channel membership, exports, masking, invitations and agent changes. Local owner access assumes a trusted machine. An agent operating with shell access can read local files. Use restricted credentials for shared systems.

## Build sequence

1. Local release candidate and article. Validate setup, review flow, event replay and dashboard before inviting testers.
2. Product and relationship model. Add migrations with reversible backups, mutually isolated product views, linked company records, owner history and identity review. Test one wallet on two products with different activation and rank.
3. Team operations. Add scoped agent grants, channel tabs, discussions, reminders, granular roles, audit and controlled Slack routing. Test private-channel leakage, revoked agents and simultaneous edits.
4. Growth measurement. Add approved external feeds, evidence-based discovery rules, attribution, funnel cohorts and monitoring. Verify one real source per integration and publish coverage limits.
5. Distribution. Verify mobile, accessibility, private cloud restore, independent first-time agents and upgrade rollback. Require owner review before public release.
