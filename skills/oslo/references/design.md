# Design: how Oslo looks

Read this before adding a screen, a widget or a list, and before taking screenshots to show anyone.
Oslo should look like one product for every team that installs it.

## Layout (like Slack)
- **Left sidebar:** the workspace name at the top (click to switch workspaces), then **Goals**, **Groups** with
  counts, **Data** (Connectors, Connect my protocol), the team at the bottom. Hidden on phones, where the top bar
  keeps the workspace switcher.
- The Hyperliquid workspace opens the same example as the article. Keep the public snapshot, simulated wallet and synthetic rankings separate.
- A new team workspace opens a name and goal picker, followed by optional connector pins. Home includes the setup steps, recent wallets and contacts. The sidebar stays text-only.
- **Wallet rankings** shows the current goal, its question, its rule, the counts (eligible · unknown · excluded), the top five
  with the evidence behind each, then the home widgets.
- **Right panel:** opens over the page for a wallet card, a group, or a connector. Never a new page.

## One row for every person
Name, value, fit, stage. The sub line is `@handle · short wallet` or the evidence in one line ("Last fill 45 days
ago · Deposit on Aave, $149k, 2 days ago"). No status tags in rows; everything else (PIC, routes, coverage, history,
notes) lives in the card. Columns line up. Right-click a row (or tap its stage) for stage, PIC, add, archive.

## The wallet card
Summary (stage, PIC, holds) → **Where they stand** (each goal: status, rank, score parts, reasons with dates, rule) →
activity → coverage → holdings. A goal Oslo couldn't check says **Unknown**, never "no activity".

## Look
- Dark and light follow the system. Colours are tokens in `app/public/style.css` (`--bg`, `--card`, `--ink`,
  `--muted`, `--line`, `--soft`, `--accent`, `--good`, `--warn`); never hard-code a colour in a new screen.
- System sans (Inter if present), 13–14px body, 15px card titles. Rounded 8–14px. Quiet borders, no shadows on rows.
- Wallet rows use initials or an anonymous wallet icon. Protocol and chain marks sit next to their activity and groups.
- Use `app/public/marks.js` and `app/public/logos/` for protocol assets.
- Numbers: `$175k`, `$2.2M`, `83` (fit), dates `Oct 30` or `2 days ago`.

## Make it yours
Product name, labels, team and stages come from `oslo.config.yaml` (and `app/config` presets). A team's workspace
shows its own name and protocol marks, not the example's. The examples are labelled `· Synthetic data` and say
they're unaffiliated with the protocol they imitate.

## Showing Oslo to people (pages, decks, posts)
- **Only real screens.** Take screenshots of the running app; don't draw mock windows of screens Oslo doesn't have.
- **No backend in visuals:** no settings, health internals, keys, logs, terminals or localhost URLs.
- App screenshots use the synthetic datasets. The public walkthrough can show independently sourced profiles with dated attribution and transaction links. Keep private workspace contacts and their data out of public materials.
- Good first screenshot: the sidebar, one goal's top five, and one wallet card open with a stage and PIC set.
- Lead with a few sentences on what it does and how to use it, then the real interface (like Benji Taylor's pages).
