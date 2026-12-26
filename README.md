# Argowei demo

This repository builds the [interactive Argowei demo](https://argowei.github.io/) from the [product dashboard](https://github.com/argowei/argowei/tree/main/frontend) and a browser-only API simulator. The exact dashboard revision is recorded in [`upstream-frontend.sha`](upstream-frontend.sha). [`demo/`](demo/) holds the simulator and the small patch that integrates it into the dashboard.

The demo uses only synthetic devices, documentation IP addresses (`192.0.2.0/24`) and locally administered MAC addresses. Discovery shows sample interface outcomes. The topology and the inventory live column use the same synthetic devices and local observations. Port scans return simulated results immediately, and schedules can be edited without executing. The static schedule preview supports daily expressions in UTC. The inventory JSON download contains the simulated rows selected by the current filters. Any credentials sign in. Changes stay in the current browser tab and disappear on reload. No API server or network scanner is contacted.

## Explore the simulation

1. Open the [overview](https://argowei.github.io/) and select the rightmost bar. The interval stays fixed while you inspect its events.
2. Follow **Build server** to **Scans**. Compare the simulated results to see when HTTP appeared.
3. Return to the overview and select **Needs review** to see devices with unknown or suspicious trust. Open a device, edit its trust level and return to check how the distribution changes.
4. Switch to **7d** and use **Export report**. The Markdown file contains aggregate counts and timestamps and identifies the synthetic source. The selected period covers the whole chart.

The time series is a fixed scenario relative to the page load. The simulated Wi-Fi interface failure illustrates how the dashboard handles incomplete discovery. Neither the topology nor the event counts say anything about the visitor’s actual network.

## Develop locally

Use Node.js 24, Git, Bash, `tar`, and `rsync`.

```bash
bash scripts/prepare-frontend.sh
cd .build/frontend
npm ci
npm test -- --watch=false
npm run lint
npm run format:check
npm run build
```

`npm start` serves the demo locally. `npm run build` produces `.build/frontend/dist/frontend/browser/` and copies `index.html` to `404.html` for deep links on GitHub Pages. If the pinned commit is already in a local application checkout, pass that checkout to `bash scripts/prepare-frontend.sh ../argowei`.

## Publish

The [Pages workflow](.github/workflows/pages.yml) checks pull requests and deploys pushes to `main`. In this repository's GitHub settings, set **Pages → Build and deployment → Source** to **GitHub Actions** before the first deployment. The workflow uploads only the static build and needs no credentials for the Argowei API.

To update the dashboard, replace the SHA in `upstream-frontend.sha`, run the preparation script, and repeat the checks above. If the patch no longer applies, update `demo/frontend.patch` against the new revision before rebuilding. Make shared dashboard changes in the application repository and simulator changes under `demo/`.
