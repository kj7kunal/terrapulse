# TerraPulse

**The Earth's history, in motion.**

TerraPulse is a map-first web app. It replays large earthquakes worldwide through time.

Live app: <https://terrapulse-navy.vercel.app>

![TerraPulse showing one year of earthquakes on a world map](docs/screenshots/desktop-global-1y.jpg)

<table>
  <tr>
    <td rowspan="2" valign="top" width="300"><img src="docs/screenshots/mobile-1y.jpg" alt="TerraPulse on a phone, one year of M5+ earthquakes" width="300"></td>
    <td valign="top"><img src="docs/screenshots/desktop-tohoku-2011.jpg" alt="March 2011: the Tohoku M9.1 earthquake with its detail panel and a single tall spike on the energy trace" width="520"></td>
  </tr>
  <tr>
    <td valign="top"><img src="docs/screenshots/desktop-japan-10y.jpg" alt="Ten years of M6+ earthquakes around Japan" width="520"></td>
  </tr>
  <tr>
    <td align="center"><sub>Phone, last year</sub></td>
    <td align="center"><sub>Top: March 2011, Tōhoku M9.1 and its energy spike. Bottom: Japan, last 10 years.</sub></td>
  </tr>
</table>

## What it does

- Shows earthquakes on a 2D map. A toggle switches to a globe.
- Sizes each marker by magnitude. Colors each marker by depth band.
- Draws a seismograph-style "pulse" timeline. The height shows the energy released in each time bucket.
- Moves a playhead dot along the trace.
- Plays, pauses and steps through time. You can change the speed and use the keyboard.
- Offers window presets: 24 hours, 7 days, 30 days, 1 year, 10 years and custom.
- Filters events by magnitude and depth.
- Zooms to focus areas, such as Japan and the Ring of Fire subregions.
- Shows event details with a link to the USGS page.
- Shows time in Local, UTC or JST.
- Saves the view in the URL, so you can share it.
- Shows a legend, an About panel and a permanent disclaimer.

## How it works

The browser asks one Vercel Function for earthquakes in a time window. The function asks the USGS. The Vercel CDN keeps the answer.

```
browser --> Vercel CDN --> api/events.ts --> USGS FDSN event service
```

- `api/events.ts` proxies the USGS FDSN event service. The code for the query is in `lib/usgs.ts`.
- The CDN caches a response for 1 hour when the window is recent. It caches for 1 day when the window is older.
- A long window holds too many events. So the API raises the minimum magnitude.
- The floors are 4.0 up to 1 year, 5.0 up to 10 years, 6.0 up to 50 years and 6.5 above that.
- The response gives the requested and the applied magnitude. The UI tells you when it raised the floor.
- The app has no database and no scheduler.
- The browser draws the map, the timeline, the filters and the event detail.

## Run locally

You need Node.js and npm.

```sh
npm install
npm run dev
```

Vite serves the files in `api/*.ts` at `/api/*`. A plugin in `vite.config.ts` does this. You do not need the Vercel CLI.

## Tests and build

```sh
npm test
npm run build
```

`npm test` runs Vitest. `npm run build` checks the types and builds the app.

## Deploy

Merge to `main`. The GitHub-connected Vercel project deploys the change.

You can also deploy by hand with the Vercel CLI:

```sh
vercel
```

## Data, attribution and disclaimer

- Earthquake data comes from the USGS Earthquake Catalog (ComCat). DOI: [10.5066/F7MS3QZH](https://doi.org/10.5066/F7MS3QZH).
- Map tiles come from [OpenFreeMap](https://openfreemap.org). They use OpenMapTiles and data from OpenStreetMap contributors.

TerraPulse uses [Vercel Web Analytics](https://vercel.com/docs/analytics) to count page views. It counts one view per page load. Filter changes do not make new views.

TerraPulse is an educational visualization of catalog data. It is not an earthquake early-warning service. It is not an emergency alert service. It does not predict earthquakes.

## Known limits

- Open tabs do not refresh by themselves. Reload the page to get new data.
- The JavaScript bundle is about 1.35 MB.
- The app has no JMA data. The `poc/` folder only holds early tests.
- The app does not cluster markers.
- Long windows show only larger earthquakes because of the magnitude floors.

## Project docs

| Document | Content |
|---|---|
| [`docs/PRD.md`](docs/PRD.md) | The product brief. |
| [`docs/DATA_SOURCE_AUDIT.md`](docs/DATA_SOURCE_AUDIT.md) | The audit of earthquake data sources. |
| [`docs/audit/`](docs/audit/) | The evidence for the audit. |
| [`docs/ARCHITECTURE_DECISION.md`](docs/ARCHITECTURE_DECISION.md) | The architecture decision. Section 0 explains the v0 simplification. |
| [`docs/architecture/`](docs/architecture/) | The evidence for the architecture decision. |
| [`docs/README.md`](docs/README.md) | The index of the docs folder. |
| [`poc/`](poc/) | Early proof-of-concept scripts for USGS and JMA. The app does not use them. |
| [`skills/README.md`](skills/README.md) | The agent skills for this repository. |
| [`scripts/token-usage.mjs`](scripts/token-usage.mjs) | The script that measures token usage. |

## How this was built

Claude Code built TerraPulse. Every commit and pull request records measured token usage. The [skills](skills/README.md) define the rules. The [`scripts/token-usage.mjs`](scripts/token-usage.mjs) script takes the measurements.

## License

MIT. See [`LICENSE`](LICENSE). Earthquake data and map tiles keep their own terms. See "Data, attribution and disclaimer".
