# karst-net.github.io

The public Karst website, served by GitHub Pages from the root of this
repository at <https://karst-net.github.io>.

It is a static site with no build step — edit the files and push.

| Path | What it is |
|---|---|
| `index.html` | The landing page |
| `scenarios.html` | Non-technical scenario hooks, sourced from `docs/CUSTOMER-SCENARIOS.md` in the [karst](https://github.com/karst-net/karst) repository |
| `performance.html` | Karst vs. WireGuard/Nebula/Headscale/Tailscale throughput and latency, sourced from `docs/measurements/vpn-comparison-2026-09-30.md` in the [karst](https://github.com/karst-net/karst) repository |
| `coverage.html`, `coverage.js` | Cross-cloud estavelle reach map: how much of the US population sits within a round-trip budget of the AWS, Azure and GCP locations in `server/management/internals/karst/cloudcatalog` in the [karst](https://github.com/karst-net/karst) repository. The location list is copied into `coverage.js`; update it when the catalog changes |
| `data/coverage/` | Map inputs: `us-states.json` (US state outlines, TopoJSON from US Census cartographic boundaries) and `population-grid.json` (2020 Census tract population centres grouped into quarter-degree cells, as `[lat, lon, people]`) |
| `vendor/` | d3-array, d3-geo and topojson-client builds used by `coverage.js`, with their licence files, so the site still needs no build step or third-party script host |
| `quickstart.html` | The enrolment quickstart |
| `install.html` | Per-platform install and admin-console configuration steps |
| `styles.css` | All styling for the site |
| `assets/` | Logo and mascot artwork |

The admin console ships its own copy of the quickstart at
`web/console/public/docs/quickstart.html`, and the portal ships its own copy of
the install guide at `web/portal/public/docs/install.html`, both in the
[karst](https://github.com/karst-net/karst) repository, which serve them
in-product at `/docs/quickstart.html` and `/docs/install.html` respectively.
Each pair is independent: a change to the wording in one copy should be made in
the other as well.
