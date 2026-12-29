# Argowei demo

This repository builds the [interactive Argowei demo](https://argowei.github.io/) from the [product dashboard](https://github.com/argowei/argowei/tree/main/frontend) and a browser-only API simulator. The exact dashboard revision is recorded in [`upstream-frontend.sha`](upstream-frontend.sha). [`demo/`](demo/) holds the simulator and the small patch that integrates it into the dashboard.

The demo uses only synthetic devices, documentation IP addresses (`192.0.2.0/24`) and locally administered MAC addresses. Discovery shows sample interface outcomes. The topology and the inventory live column use the same synthetic devices and local observations. Port scans return simulated results immediately, and schedules can be edited without executing. The static schedule preview supports daily expressions in UTC. The inventory JSON download contains the simulated rows selected by the current filters. Any credentials sign in. Changes stay in the current browser tab and disappear on reload. No API server or network scanner is contacted.

## Explore the simulation

1. Open the [overview](https://argowei.github.io/overview/) and choose **Latest changes → Since last review**. The build server, laptop and printer have changed since the simulated review. Try **Mark as reviewed**, check that open alerts stay visible, then **Undo review**. Select the rightmost chart bar to inspect a fixed interval.
2. Open the [Build server](https://argowei.github.io/devices/2/) and select **Scans**. Compare the simulated results to see when HTTP appeared. In the [Build server timeline](https://argowei.github.io/events/?device=2), choose **warning** under **Severity** to isolate the port change. Switch **Device** to **Office printer**. No warning matches that device. Use **Clear filters** to return to the full timeline.
3. Return to the overview and select **Needs review** to see [devices with unknown or suspicious trust](https://argowei.github.io/devices/?trust=review). Open the Office printer, change **Trust level** to **normal** and choose **Save**. Follow **Needs review** above the profile. The printer has left the review list. Select **Clear filters** to see it in the full inventory.
4. Return to the overview, switch to **7d** and use **Export report**. The Markdown file contains aggregate counts and timestamps and identifies the synthetic source. The selected period covers the whole chart.

In a fresh [Build server profile](https://argowei.github.io/devices/2/), open **Risk** and expand **Rule weights**. The demo uses the four default weights. Compare them with **Contributing signals**. The private MAC excludes the manufacturer rule. Scan #1 recorded TCP port 80 as closed and scan #2 recorded it as open. The change adds 20 points and the saved **trusted** label subtracts 20. Both signals remain visible at zero.

Under **Overview**, save **unknown** as the trust level. The score rises to 40. Run another simulated scan from **Scans** and return to **Risk**. The unchanged pair leaves only 20 points for unknown trust. The weights stay the same throughout. The demo models these rules for its fixed private MACs and documentation addresses. It never evaluates the visitor’s devices.

Expand **Assessment history**. Open **Trust changed** to see how scans #1 and #2 contributed to the earlier score of 40. Open **Scan completed** to compare the later score of 20 using scans #2 and #3. The five existing devices start with empty histories. Each device retains its last 50 assessments in the current tab. Reloading resets the simulation.

On [Discovery](https://argowei.github.io/discovery/), choose **Explore a first discovery** to open the [New lab guest](https://argowei.github.io/devices/6/) in a separate tab. Loading this profile directly simulates a guest joining the network at that instant. Open **Risk** → **Assessment history** → **First discovery**. Only unknown trust adds points (+20). The private MAC excludes vendor scoring and there are no port scans to compare. Set the guest to **trusted** and save. The score drops to zero while the first entry stays intact. The same tab shows the corresponding discovery event and new device alert.

In [Alerts](https://argowei.github.io/alerts/), **Active** includes one open alert and two acknowledged alerts. The sidebar counts only the open one. The demo uses two alerts per page. Choose **Load more** to see the older Build server alert. Automatic list updates pause while you read. Use the keyboard to **Resolve** the Build server alert. The list stays paused and focus returns to the Office printer. Choose **Show latest** to return to the first page, then **Resolved** to see the Test laptop.

Open **Webhook delivery** to see the default disabled state. The public demo has no destination, sends no notifications and rejects test requests in the browser.

Return to **Active** and expand **Unavailable actions** on the Office printer. Choose **Restrict**, then open the printer from **Resolved**. Its simulated trust level is now **restricted**. Network access stays unchanged. The controls under **Alert only** leave trust unchanged.

To try the editor, change the label on the [Office printer](https://argowei.github.io/devices/4/) and follow **All devices**. Choose **Keep editing** or press Escape to return to the draft. **Discard changes** leaves the profile without applying the edits.

On the printer profile, set **Label** to `Atrium printer` and choose **Save**. Open **Topology** from the navigation menu and search for `Atrium`. Select the printer and follow **Open in inventory**. On a phone, use **Details** below the graph to reach the link. The profile keeps the new label in the same tab.

Use browser **Back** to return to the filtered graph with the printer selected. Clear the search, choose **Next** and open the Test laptop. Try changing the window width before going back. The graph finds the laptop on its current page. Open the laptop profile again, then choose **Topology** from the menu to start a fresh view. Reloading or opening a new tab resets the simulation.

Both **Devices** and **Topology** show **Partial** because the simulated server could not read its IPv6 default routes. Its IPv4 routes and TCP observations are still available. In [Topology](https://argowei.github.io/topology/), select **Lab router** to check the gateway label, then **Build server** to see one matching TCP session.

Press **Tab** on first load to reach **Skip to main content**. A new dashboard view starts at the top. In [Devices](https://argowei.github.io/devices/), tab to a device name. The whole row or phone card highlights. Wait for the observation time to change, then press **Enter** to open the focused profile. The demo keeps the same devices across refreshes.

In the [Office printer timeline](https://argowei.github.io/events/?device=4), expand **Offline evidence** on the newest event. Three missed scans met the count minimum exactly. Ten minutes of silence exceeded the 90-second minimum. The two timestamps let you check that interval. These observations explain the decision, but cannot distinguish sleep from disconnection.

You can also open the [topology](https://argowei.github.io/topology/) or [timeline](https://argowei.github.io/events/) directly. Status and trust filters travel with links between the inventory and a device. Search text, type, group and sort order reset when you leave the list. A shared link opens a fresh simulation, so edits made in another tab are absent.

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

`npm start` serves the demo locally. If the pinned commit is already in a local application checkout, pass that checkout to `bash scripts/prepare-frontend.sh ../argowei`.

The production build writes to `.build/frontend/dist/frontend/browser/`. [The postbuild script](scripts/build-pages.mjs) creates a directory index for each dashboard view in the pinned frontend’s `src/app/page-titles.ts` and each seeded device. GitHub Pages can then serve direct visits and reloads with HTTP 200. Only the HTML entry point varies by page. All views load the same JavaScript and CSS assets from the site root. Unknown paths still use the router fallback in `404.html` and return HTTP 404.

## Publish

The [Pages workflow](.github/workflows/pages.yml) checks pull requests and deploys pushes to `main`. In this repository's GitHub settings, set **Pages → Build and deployment → Source** to **GitHub Actions** before the first deployment. The workflow uploads only the static build and needs no credentials for the Argowei API.

To update the dashboard, replace the SHA in `upstream-frontend.sha`, run the preparation script, and repeat the checks above. If the patch no longer applies, update `demo/frontend.patch` against the new revision before rebuilding. Make shared dashboard changes in the application repository and simulator changes under `demo/`.
