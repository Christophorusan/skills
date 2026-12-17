# Oslo first trade

This is an illustrated interaction for the product page, adapted from the Stageshow 0.1.0 dark-hero example and its assignment patterns. The surrounding page also contains screenshots from the installed fictional workspace. The live app uses contact controls for assignments. The illustration shortens that interaction to one menu.

The first trade creates a row for Lyra. The pointer opens Assign, chooses Nia and leaves the result on the row. Playback holds on the result until Replay. The reduced-motion poster shows the assigned row. All names and figures are invented.

## Checks

- Captured the source at widths 1130 and 390, then checked the integrated page at widths 320, 390, 768 and 1280 or wider. Verified a compact layout and a reduced-motion finish in Chromium.
- The first rehearsal exposed a narrow crop, unequal margins and a vertical jump in the previous rows. Adjusted the window edges and moved the prior rows together on one layer. Both revised films passed the Stageshow gate. The field reserved for the moving list is below the visible crop.
- Some film samples were separated by more than 27 ms. A separate continuous motion check of the assembled page covered 691 frames over 11.5 seconds, largest gap 21.4 ms, with no jump warnings. Reviewed representative desktop and mobile frames, the menu and the MP4 contact sheet. The phone layout leaves room for the owner picker by omitting the value and stage columns.
- The page-level layout checks passed at 390 and 1280. The offline file loaded without network requests. Verified copy, screenshot switching and matching downloaded ZIP checksums. Actual installation still requires Node, npm and initial dependency access.
- Only Chromium was exercised. No physical device test, independent human review or production customer feed was used.

## Regenerate

Use `node site-preview/walkthrough/build.mjs /path/to/stageshow` with the MIT-licensed Stageshow 0.1.0 dependencies installed. The scene uses the kit directly at build time. The generated demo.js and demo.css run locally. Rebuild the starter with `node site-preview/package.mjs` and the portable page with `node site-preview/portable.mjs /path/to/Oslo-Preview.html`. Distribute the portable preview separately from private workspaces.
