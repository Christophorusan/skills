# Oslo modules: one shape for every business

Oslo Mori (oslo-mori.onrender.com) is what Oslo looks like once a crypto protocol has set it up. Every module below is
generic, named in the workspace's sector words (public/sectors.js), and filled by connectors the person's agent builds.
The app shows; the agent changes. Clean, simple, scalable: a module only appears once it has data or a setup step.

| Module | In Mori | For any business | Status |
|---|---|---|---|
| Setup guide | (manual) | Backend → contacts → organize → connectors → triggers → make it yours; each step ticks itself off | Built |
| Contacts + Groups | Contacts → Groups | Built-in groups per sector, plus saved groups suggested from the list (sources, tags, owners, gaps) | Built |
| Ranking | Outreach list (fit, value) | Priority (what matters, chosen in Organize), customers by value/recent/at risk, prospects | Built |
| Signals (Explore) | Explore, Triggers, Signals | Activity elsewhere (trades on other venues, reviews, funding, hiring) + alerts this week | Built |
| This week | Reports → Mori this week | Money, new customers, came back, contacted, added; stage spread | Built |
| Product → Roadmap | Product updates feed | What you're shipping or changing (menu, services, features), posted by the team or the agent | Planned |
| Community | Community | People already onboarded: customers, members, followers on socials | Planned |
| Socials | Socials | Followers, mentions and posts from linked accounts | Planned |
| Reports → Analytics | Reports (token, competitors, tracker, outreach) | The whole funnel: ads (Google, Meta), email (Mailchimp), socials, site, then leads → customers | Planned |
| Outreach → Conversations | Outreach | One inbox for conversations from any app (email, Discord, X, Telegram, WhatsApp), linked to the contact | Planned |

## Rules every module keeps
- Numbers name their timeframe and denominator. Activity elsewhere is a signal, never a purchase.
- Each connector is built by the agent (lib/connectors/custom), previewed, and verified on one real record.
- Oslo never sends a message on its own. Conversations are read and drafted; a person sends.
- A module with no data shows one sentence and one agent task, never an empty dashboard.
