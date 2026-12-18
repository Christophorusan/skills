# Oslo workspace UI

Open **Open playground.html** in the UI kit ZIP, or visit **UI kit** in Oslo. The playground runs with fictional data in memory. It makes no API requests. Switch products, compare themes, select a chart bar and check the resulting activity. The Rules tab gives each product its own example request.

## Build with the kit

Use the local package with Node or a bundler, or serve this folder over HTTP. Import styles.css once and set data-theme="pop" on the HTML element for charcoal or "light" for ivory. Use an .os-desk container. The base styles target the whole page, so embed the playground in an iframe on unrelated sites.

```js
import { workspaceFrame, pageHeader, metrics } from './kit/index.js';
const root = document.querySelector('.os-desk');
root.innerHTML = workspaceFrame('Example');
root.querySelector('.os-main').innerHTML = pageHeader('Analytics') +
  metrics([['Active accounts', 42], ['Trade volume', '$200,000']]);
```

Use workspaceBrand and navigationItem in .os-rail. Listen for data-os actions. Wire data-open on contactTable and signalFeed to one profile with renderActivity. Keep data-stage filters and data-ch setup controls keyboard accessible. See playground.js for complete handlers. String data is escaped. Supply trusted markup only to arguments ending in Html.

## Extend an example

Start from the closest scenario in examples.js. Define one measurable event, its unit and source, the time window, a decision the team can make and a check for false positives. Give every scenario an original request. Keep fixture records outside production workspaces. Review a fresh install, populated examples, narrow screens, both themes and keyboard navigation before release.

In the Oslo repository, run node site-preview/package.mjs to rebuild the article demo and release packages from these files. Never edit the generated page by hand.
