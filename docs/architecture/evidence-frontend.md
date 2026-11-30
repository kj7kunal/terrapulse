# Frontend evidence for the TerraPulse architecture decision

Date of check: 2026-11-30. Registry facts come from `npm view <pkg> version license time.modified`.
Saved pages are in the session scratchpad folder `arch-fe/`. "Not verified" means the fact was not confirmed within the research budget.

## 1. MapLibre GL JS

| Fact | Value | Source | Date |
|---|---|---|---|
| Latest stable version | 6.20.0 (modified 2026-11-27). Dist-tag `latest-5` is 5.24.1. | https://registry.npmjs.org/maplibre-gl (npm view) | 2026-11-30 |
| Licence | BSD-3-Clause | npm view maplibre-gl | 2026-11-30 |
| Globe projection | The changelog lists "Support globe mode" under 5.0.0. Version 5.0.0 was published 2024-12-31. | https://raw.githubusercontent.com/maplibre/maplibre-gl-js/main/CHANGELOG.md | 2026-11-30 |
| Globe maturity | Globe fixes still appear in recent releases (pole centring, custom-layer transition). The word "stable" is not stated in the sources read. | same changelog | 2026-11-30 |
| Built-in GeoJSON clustering | Yes. The GeoJSON source takes `cluster`, `clusterRadius`, `clusterMaxZoom`. The docs have a "Create and style clusters" example. | https://maplibre.org/maplibre-gl-js/docs/examples/create-and-style-clusters/ | 2026-11-30 |
| Large GeoJSON performance guidance | Not verified. No official guidance page was found. | none | 2026-11-30 |

## 2. Alternatives

| Library | Version | Licence | Note | Source | Date |
|---|---|---|---|---|---|
| deck.gl | 9.4.2 | MIT | The GlobeView doc page is titled "GlobeView (Experimental)". The page says experimental classes lack the usual stability guarantees. | npm view deck.gl; https://deck.gl/docs/api-reference/core/globe-view | 2026-11-30 |
| CesiumJS (`cesium`) | 1.147.0 | Apache-2.0 | Unpacked npm size is about 80 MB. Browser bundle size is not verified. Whether ion token is required is not verified. | npm view cesium | 2026-11-30 |
| globe.gl | 2.46.2 | MIT | Three.js wrapper. Last modified 2026-08-22. | npm view globe.gl | 2026-11-30 |
| three | 0.187.0 | MIT | Low-level WebGL library. | npm view three | 2026-11-30 |

## 3. Free basemap tiles

| Provider | API key | Free quota | Terms | Attribution | Hard cap | Source | Date |
|---|---|---|---|---|---|---|---|
| OpenFreeMap | No. No registration, no cookies. | No limit on views or requests. | Commercial use allowed. MIT licence. Donation funded. | "OpenFreeMap © OpenMapTiles Data from OpenStreetMap". MapLibre adds it automatically. The "OpenFreeMap" part is optional. | None stated. Service has no SLA in the text read. | https://openfreemap.org/ ; https://openfreemap.org/quick_start/ | 2026-11-30 |
| Protomaps PMTiles | No key for self-hosted files. | Not applicable. | Self-hosted. ODbL data. | Not verified. | Vercel static limits not checked. | https://docs.protomaps.com/basemaps/downloads | 2026-11-30 |
| MapTiler Cloud Free | Yes (API key). | The pricing page shows "100k/month" for API requests. The plan column for that figure is not certain. | Free plan is for "testing, PoC, prototyping, personal, or non-commercial use". Commercial use needs the Flex plan at $30 per month. | Free plan shows the MapTiler logo on the map. Attribution text not verified. | Usage limits apply. Exact cap not verified. | https://www.maptiler.com/cloud/pricing/ | 2026-11-30 |
| Stadia Maps Free | Yes (API key or domain-based auth). | 200,000 credits per month. | "Commercial use not allowed" on Free. Starter is $20 per month. | Attribution page exists ("Required Attribution"). Text not verified. | 200,000 credits. No additional usage. | https://stadiamaps.com/pricing/ | 2026-11-30 |

Protomaps size notes:

| Fact | Value | Source | Date |
|---|---|---|---|
| Full basemap zoom range | z0 to z15 | https://docs.protomaps.com/basemaps/downloads | 2026-11-30 |
| Effect of `--maxzoom` | Each extra zoom level roughly doubles file size. | same page | 2026-11-30 |
| Size of a z0-z6 world extract | Not verified. Run `pmtiles extract --maxzoom=6` to measure it. | none | 2026-11-30 |

## 4. Clustering

| Fact | Value | Source | Date |
|---|---|---|---|
| `supercluster` version and licence | 9.1.0, ISC | npm view supercluster | 2026-11-30 |
| API | `load(points)`, `getClusters(bbox, zoom)`, `getLeaves(...)`. Options `radius` (40), `maxZoom` (16), `nodeSize` (64). | https://github.com/mapbox/supercluster | 2026-11-30 |
| Web Worker use | The README does not mention workers. The library is plain JavaScript with no DOM API in the documented calls. Worker use is not verified. | same README | 2026-11-30 |

## 5. Timeline and histogram

| Package | Version | Licence | Fit for a custom scrubber | Date |
|---|---|---|---|---|
| d3-scale | 4.0.3 | ISC | Good. Maps time to pixels and back with `scaleTime`. | 2026-11-30 |
| d3-array | 3.2.5 | ISC | Good. `bin` builds histogram buckets. | 2026-11-30 |
| uplot | 1.6.32 (last modified 2025-03-14) | MIT | Fast canvas charts. A bar histogram is possible. Keyboard and screen-reader support must be added by hand. | 2026-11-30 |

Source for all three rows: npm view. Fit notes are the author's judgement, not from the docs.

## 6. App framework

| Package | Version | Licence | Fit | Date |
|---|---|---|---|---|
| Next.js | 16.4.6 | MIT | Supports App Router and Route Handlers on Vercel. Cache-header behaviour for GET handlers is not verified. Heavier than needed for a client-rendered map. | 2026-11-30 |
| Vite | 8.4.0 | MIT | Fits a client-only SPA well. Serverless routes need a separate `api/` folder. | 2026-11-30 |
| React | 19.3.1 | MIT | UI library for either option above. | 2026-11-30 |
| SvelteKit | 3.4.1. Peer deps: vite ^8, svelte ^5.57.1. | MIT | Fits SPA plus API routes in one project. | 2026-11-30 |
| `@sveltejs/adapter-vercel` | 7.0.5. Peer dep: `@sveltejs/kit` ^3.0.0-next.0. | MIT | Official Vercel adapter. | 2026-11-30 |

Source: npm view. Docs pages for Route Handlers: https://nextjs.org/docs/app/api-reference/file-conventions/route

## 7. URL state

| Package | Version | Licence | Date |
|---|---|---|---|
| nuqs | 2.10.3 | MIT | 2026-11-30 |
| zustand | 5.1.0 | MIT | 2026-11-30 |

Source: npm view.

## Recommendation

| Area | Pick | Reason |
|---|---|---|
| Renderer | MapLibre GL JS 6.x | BSD licence, built-in globe and clustering, and no token. deck.gl GlobeView is experimental. |
| Basemap | OpenFreeMap (liberty style) | No key, no quota, and commercial use allowed. Keep a Protomaps self-hosted fallback as a later step. |
| Clustering | MapLibre built-in GeoJSON clustering | It already runs in a worker inside MapLibre. Add `supercluster` only if custom cluster logic is needed. |
| Timeline library | `d3-scale` and `d3-array` with a custom accessible scrubber | Small, ISC licensed, and gives full control of keyboard and reduced-motion behaviour. |
| Framework | Vite with React and a few Vercel `api/` functions | Map is fully client-rendered, so SSR adds little. Next.js remains an acceptable alternative. |

Open items: the Protomaps z0-z6 size, the Supercluster worker test, MapLibre large-source guidance, Cesium bundle size and ion token, MapTiler and Stadia attribution text, and Next.js GET cache headers.
