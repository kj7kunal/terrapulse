# Architecture decision

- **Status:** accepted. The owner merged this document in PR #4 on 2026-11-30. Section 0 records the later v0 simplification.
- **Date:** 2026-11-30.
- **Inputs:** [`PRD.md`](PRD.md), [`DATA_SOURCE_AUDIT.md`](DATA_SOURCE_AUDIT.md) (signed off in PR #3), [`audit/vercel-platform.md`](audit/vercel-platform.md).
- **Evidence:** [`architecture/evidence-frontend.md`](architecture/evidence-frontend.md), [`architecture/evidence-backend.md`](architecture/evidence-backend.md).
- **Versions:** the coordinator checked each package version in section 2 with `npm view` on 2026-11-30. The `@vercel/schedules` data comes from that check only. It is not in an evidence file.

## 0. v0 simplification (2026-11-30)

The owner changed the scope. TerraPulse is a hobby project. A working v0 comes first. Hourly data updates are enough.

**v0 design:**

1. One Vercel Function, `api/events.ts`, gets the selected time window from the USGS FDSN service. It converts the response to the column format in `shared/contract.ts`.
2. The CDN keeps each response for 1 hour (windows that end in the last 2 days) or 1 day (older windows).
3. USGS applies its own revisions, merges and deletions. Thus the data is correct within 1 hour without a local copy.
4. The browser does the rest: map, timeline, filters, regions, event detail and URL state.

**Not in v0:** the database, QStash, Vercel Schedules, the backfill script, the revision audit, JMA enrichment and clustering. Sections 5.1, 6, 8 and 13 describe the full design. They stay valid for a later version if the owner wants it.

**Magnitude floors:** a long window can contain too many events. The API raises the minimum magnitude: 4.0 for windows up to 1 year, 5.0 up to 10 years, 6.0 up to 50 years and 6.5 for longer windows. The response gives both values, and the UI shows them.

**Owner actions for v0:** none. v0 needs no account other than Vercel.

## 1. Fixed decisions

These decisions are not open in this document.

1. Vercel hosts TerraPulse. The account is on the Hobby plan.
2. GitHub repository `kj7kunal/terrapulse` holds the code.
3. The data design in `DATA_SOURCE_AUDIT.md` section 8 is binding:
   - Upstash QStash calls the USGS live poll every 2 minutes.
   - A Vercel Schedule runs the reconciliation every 15 minutes.
   - Supabase Free is the database.
   - The freshness targets are 3 minutes to the database and 5 minutes to the browser.

**One change to the audit design:** the audit diagram (section 8.1) shows "Supabase Postgres + PostGIS". This document removes PostGIS from the MVP. Section 5 gives the reason.

## 2. Decision summary

| Area | Decision | Version (npm, 2026-11-30) |
|---|---|---|
| Language | TypeScript, client and server | |
| App shape | Vite + React single-page app, with plain `api/*.ts` Vercel Functions on Node.js | `vite` 8.4.0, `react` 19.3.1 |
| Map renderer | MapLibre GL JS. 2D map by default, globe as an option. | `maplibre-gl` 6.20.0 (BSD-3-Clause) |
| Basemap | OpenFreeMap vector tiles. No API key. | Service |
| Clustering | MapLibre built-in GeoJSON clustering | Fallback: `supercluster` 9.1.0 (ISC) |
| Timeline and histogram | Own React component with `d3-scale` and `d3-array` | 4.0.3, 3.2.5 (ISC) |
| State | URL query for shareable state (`nuqs`), `zustand` for playback state | 2.10.3, 5.1.0 (MIT) |
| Time display | Built-in `Intl.DateTimeFormat`. No date library. | Browser |
| Database | Supabase Free Postgres. **No PostGIS in the MVP.** | Service |
| DB access | `postgres` (postgres.js) with plain SQL and numbered SQL migration files. No ORM. | 4.2.0 (Unlicense) |
| Live scheduler | Upstash QStash, every 2 minutes, signed requests, no retries | `@upstash/qstash` 2.13.0 (MIT) |
| Backstop scheduler | Vercel Schedules (Beta), every 15 minutes, function target | `@vercel/schedules` 0.0.3 (npm shows no licence) |
| Tests | Vitest for units, Playwright for end-to-end tests | `vitest` 5.1.2, `@playwright/test` 1.65.1 |

## 3. Stack options compared

The PRD requires at least two viable approaches. We compared three.

| Criterion | **A. Vite + React SPA + `api/*.ts`** (chosen) | B. Next.js 16 App Router | C. SvelteKit 3 + adapter-vercel |
|---|---|---|---|
| Vercel Schedules function target | Documented pattern. The docs example is `api/cleanup.ts`. | Not documented for Route Handlers | Not documented |
| Fit for a map canvas | Good. The map renders on the client. | Server rendering gives little value for a WebGL canvas. | Good |
| Moving parts | Fewest: a static build and a few functions | Router, server components, framework cache layers | Framework router and adapter |
| CDN cache control | The function sets `Cache-Control` directly | Framework cache behavior was not verified | Not verified |
| Version (evidence) | `vite` 8.4.0 | `next` 16.4.6 | SvelteKit 3.4.1, adapter-vercel 7.0.5 |

**Reason for A:** the backstop needs a Vercel Schedules function target. Plain `api/*.ts` functions are the only documented pattern. A also has the fewest moving parts.

**Rejected B:** the schedule integration is not documented. Server rendering does not help a map-first page.

**Rejected C:** the same schedule uncertainty. It gives no advantage that compensates for it.

## 4. Map and visual layer

### 4.1 Renderer

| Option | Result |
|---|---|
| **MapLibre GL JS 6.20.0** (chosen) | Globe projection since 5.0.0. Built-in clustering. One library for 2D and globe. BSD-3-Clause. |
| deck.gl 9.4.2 | The docs label `GlobeView` "Experimental". |
| CesiumJS | Large package (about 80 MB unpacked). The need for an ion token was not verified. Too heavy for the MVP. |

Decisions:

1. **2D is the default view.** The start view is a world map centered on the Pacific (about 160°E). Thus Japan and the Americas are both visible.
2. **Globe is an option.** The user selects it. The app does not select globe when the user prefers reduced motion. This satisfies the PRD rule "globe with a 2D fallback".
3. **Marker size** uses a non-linear scale on magnitude. The legend shows the scale. Milestone 4 fixes the exact formula.
4. **Depth** uses a second visual cue (color band plus outline style). Color is never the only cue.

### 4.2 Basemap

| Option | Key | Free use | Decision |
|---|---|---|---|
| **OpenFreeMap** | No | No request limit. Commercial use allowed. MIT. | **Chosen.** `https://tiles.openfreemap.org/styles/liberty` returned HTTP 200 on 2026-11-30. |
| Protomaps PMTiles, self-hosted | No | Our own files | **Fallback.** Host a low-zoom world extract. The file size for zoom 0–6 is not measured. |
| MapTiler Cloud Free | Yes | Non-commercial only | Rejected |
| Stadia Maps Free | Yes | Commercial use not allowed | Rejected |

OpenFreeMap has no service guarantee. If it fails, the earthquake layer still works on a plain background. Milestone 5 measures the Protomaps fallback.

### 4.3 Timeline

The timeline is an own React component. `d3-scale` maps time to pixels. `d3-array` makes the histogram bins.

- The events of the selected window are sorted by origin time. The playhead position finds the visible events with a binary search. Thus playback is deterministic.
- The scrubber is a keyboard-operable control. Arrow keys step the playhead. Space starts and stops playback.
- With reduced motion, playback does not animate markers. The user steps the playhead.

`uplot` 1.6.32 also fits, but its last release was in 2025-03. An own component gives full control of keyboard access.

### 4.4 State

- **URL state (`nuqs`):** region, time window, magnitude filter, depth filter, selected event, view mode, time zone. A shared link recreates the view.
- **Playback state (`zustand`):** playhead time, play or pause, speed. This state changes many times each second. It does not go in the URL.
- The `nuqs` adapter for a plain React SPA is not verified. Milestone 1 checks it. If it does not exist, a small own hook replaces `nuqs`.

### 4.5 Time display (PRD criterion 6)

- The database and the API use UTC only.
- The UI has three display modes: **Local** (the browser time zone), **UTC** and **JST** (`Asia/Tokyo`). Local is the default.
- Each displayed time has a time zone label. Example: "2011-03-11 14:46 JST".
- One control changes the mode. The URL keeps the mode.
- Tests run with fixed time zones. They check that the stored time does not change.

### 4.6 Regions (PRD criterion 2)

- Region focus areas are curated bounding polygons, not official boundaries. `docs/REGION_DEFINITIONS.md` defines them in Milestone 3.
- Areas: Global, Japan, Western Pacific, North Pacific, Americas, and Ring of Fire. Ring of Fire has the eight subregions of PRD section 7.
- The UI labels them as "focus areas". It does not suggest a scientific boundary.
- Plate boundaries are optional. Milestone 3 selects a documented dataset and checks its licence before use. The candidate is the PB2002 model (Bird, 2003). Its licence is not verified.

### 4.7 Attribution and disclaimer (PRD criterion 10)

- A persistent footer shows the short disclaimer from PRD section 11 and the credit "Data: USGS".
- The JMA block in the event detail shows the JMA credit text from the audit section 6.
- The MapLibre attribution control shows the basemap credit from the OpenFreeMap style.
- An About/Data page shows the full disclaimer, all credits, the USGS citation and the catalog limits.

## 5. Data delivery to the browser

**Decision:** the browser gets events for the selected time window and magnitude threshold in one cached response. By default the response covers the whole world. The browser filters by region and viewport.

Reasons:

1. Global M5+ is about 1,660 events per year (89,739 events from 1973 to 2026, audit section 3). Ten years is about 16,600 events.
2. Responses have no free viewport parameter. Thus the set of cache keys stays small.
3. While the response is complete (not reduced, see below), a change of region needs no new request. The timeline state stays the same.
4. PostGIS is not necessary for these queries. Thus gap G10 (PostGIS on Supabase Free) does not block the MVP. Turso stays a usable fallback.

**Format:** compact column arrays in JSON (for example `t[]`, `lat[]`, `lon[]`, `depth[]`, `mag[]`, `id[]`), with gzip from the CDN.

**Dataset budget:** 4 MB of uncompressed JSON for each response. This is about 80,000 events at an estimated 50 bytes for each event. The budget is below the 10 MB limit for a CDN-cacheable response. The Vercel limit for a function response is not verified. Milestone 1 verifies it.

**Above the budget:**

1. The API raises the magnitude threshold until the response fits.
2. The response contains `requested_minmag` and `effective_minmag`. The UI shows both. The UI must not suggest that smaller events do not exist.
3. The API also accepts `region=<id>`. The value is one of the fixed focus areas in section 4.6. A region request uses the requested threshold inside that area. Thus a reduced global response does not make the Japan view thin.
4. When the response is reduced, a change to a focus area makes a new `region` request.

### 5.1 Cache and refresh rules

| Window | `Cache-Control` on `/api/events` | Time quantization |
|---|---|---|
| The window ends in the last 30 days | `public, s-maxage=30, stale-while-revalidate=30` | Round the end time up to the next minute |
| The window ends before that | `public, s-maxage=3600, stale-while-revalidate=3600` | Round to whole UTC days |

- **Client refresh:** when the window ends at "now", the browser requests `/api/events` and `/api/status` again every 60 s. It stops while the tab is hidden.
- **Recent freshness chain:** 3 min (database target) + 30 s (`s-maxage`) + 30 s (stale copy) + 60 s (client refresh) = 5 min. This meets the audit browser target of 5 minutes.
- **Old windows:** USGS revises old events (audit section 4.2). A revision of an old event shows in about 2 hours or less (1 hour cache + 1 hour stale copy).
- The 30-day boundary covers the period with the most revisions.

## 6. Server design

### 6.1 Functions

| Path | Trigger | Job |
|---|---|---|
| `api/ingest/live.ts` | QStash, every 2 minutes | Verify the QStash signature on the raw body with `Receiver`. Poll the USGS feed (and the JMA feed from Milestone 3). Upsert. |
| `api/ingest/reconcile.ts` | Vercel Schedule, every 15 minutes (function target, `handleSchedule`) | FDSN `updatedafter` reconciliation, `eventid` lookups, retention cleanup, and the live poll as a backstop |
| `api/events.ts` | Browser, through the CDN | Events for a time window, magnitude threshold and optional `region` |
| `api/event.ts` | Browser | One event with its source records, revisions and JMA block |
| `api/status.ts` | Browser and owner | `last_successful_fetch_at`, `last_attempt_at`, provider state, newest event age. `s-maxage=30`. |

### 6.2 Ingest rules

1. Accept only `POST`. Send `Cache-Control: no-store`.
2. **Fetch first. Lock only the write.** The function fetches and parses the provider data before it opens a database transaction. Thus no transaction stays open during network requests.
3. **One lock key for each job:** `live`, `reconcile` and `backfill`. The write transaction takes its key with `pg_try_advisory_xact_lock`. A session-level lock is not safe through the Supabase transaction pooler.
4. If the lock key is taken, the run stops and records "skipped".
   - A skipped `reconcile` run does not move its cursor. The next run covers the same period.
   - Different jobs do not block each other. The upsert rules (item 5) make concurrent writes safe.
5. Each upsert is idempotent on `(provider, provider_event_id)`. It ignores a record that is older than the stored record. An alias merge locks the affected event rows with `SELECT ... FOR UPDATE`.
6. **No QStash retries.** The QStash schedule uses `retries: 0`. If USGS fails, `live.ts` records the failure in `sync_run` and returns HTTP 200. Thus an upstream outage does not use extra QStash messages. The next run 2 minutes later is the retry.
7. Each run writes one `sync_run` row.

### 6.3 Vercel Schedules configuration

From the evidence (Vercel docs, 2026-11-30):

- `vercel.json` declares the schedule with a `schedules.<name>.function` entry.
- The function declares `"experimentalTriggers": [{ "type": "schedule/v1beta" }]`. It must be the only trigger.
- The handler is `export const POST = handleSchedule(async (metadata, request) => {...})` from `@vercel/schedules`.
- A function target has no public URL. Vercel does not retry a failed run.

Risk: `@vercel/schedules` is version 0.0.3, and npm shows no licence for it. Schedules is Beta. If the API changes, the backstop stops. QStash still runs the live poll.

### 6.4 Database access

- Driver: `postgres` 4.2.0 with `prepare: false` and `max: 1`. Connect to the Supabase transaction pooler on port 6543. Prepared statements do not work through the transaction pooler.
- No ORM. TerraPulse needs few queries. Plain SQL keeps the dependency count low. `drizzle-orm` 0.45.4 stays an option if the schema grows.
- Migrations: numbered SQL files in `db/migrations/`. `scripts/migrate.mjs` applies them in order and records them in a `schema_migrations` table.
- Indexes: `event (origin_time)`, `event (mag, origin_time)`, `event_alias (provider, alias_id)` as primary key.
- Supabase Free allows 60 direct connections and 200 pooler clients. One connection for each function call is far below these limits.
- **Region:** the functions and the database must be in the same region. Each request makes several database round trips. Milestone 1 checks if Hobby allows a function region near Tokyo. If yes, use Tokyo for both. If no, put the Supabase project in the region of the Vercel functions.

### 6.5 QStash schedule as code

`scripts/qstash-schedule.mjs` creates the schedule with `client.schedules.create`, a fixed `scheduleId` and `retries: 0`. Thus the schedule configuration is in the repository. Running the script again updates the same schedule.

### 6.6 Historical backfill (PRD criterion 9)

- `scripts/backfill.mjs` runs on a developer computer, not in a Vercel function. A function has a 300 s limit. The full Phase A import takes longer.
- It follows the audit section 8.3: yearly chunks, `/count` first, `orderby=time-asc&limit=1000` paging, 1 s between requests.
- A `backfill_checkpoint` table stores the last completed chunk and page. A restart continues from the checkpoint.
- The script takes the `backfill` lock key for each write.
- At the end, the script writes the covered date range and threshold to a `coverage` table. The UI reads it.

### 6.7 Retention

| Table | Rule | Reason |
|---|---|---|
| `event`, `event_alias`, `source_record` | Keep all | Core data |
| `revision` | Keep all. About 20 MB per year (audit section 8.4). | Provenance |
| `sync_run` | Keep 30 days. Keep one summary row for each day after that. | Storage limit |
| `quarantine` | Keep 30 days and at most 1,000 rows | Storage limit |

The reconcile job deletes old rows one time each day.

## 7. Repository layout

```
api/                Vercel Functions (Node.js)
  ingest/live.ts
  ingest/reconcile.ts
  events.ts
  event.ts
  status.ts
lib/                Server code shared by the functions and scripts
  sources/usgs.ts   Feed and FDSN clients, parsing (from poc/usgs)
  sources/jma.ts    Feed client, VXSE parser (from poc/jma)
  normalize.ts      Normalization, alias merge, revision detection
  db.ts             postgres.js client
src/                React SPA
  map/  timeline/  filters/  detail/  state/  i18n/
db/migrations/      Numbered SQL files
scripts/            token-usage.mjs, migrate.mjs, backfill.mjs, qstash-schedule.mjs
tests/              Vitest units with fixtures from docs/audit/samples, Playwright tests
```

UI strings go in `src/i18n/en.json`. A small `t()` function reads them. Japanese is a later file with the same keys.

## 8. Cost, quotas and failure behavior

| Service | Free quota that applies | TerraPulse use (estimate) | When the quota is exceeded | First paid step |
|---|---|---|---|---|
| Vercel Hobby | 1M invocations, 4 h Active CPU, 100 GB Fast Data Transfer per month | About 27,000 ingest invocations per month. Each CDN miss on `/api/events` also uses CPU. Active CPU is **not measured**. | **All deployments pause with HTTP 503.** They do not resume by themselves. | Pro, $20 per month |
| Upstash QStash | 1,000 messages per day | 720 per day. No retries. 280 per day stay free for manual runs. | Live polls stop. The 15-minute backstop continues. | Pay-as-you-go, $1 per 100,000 messages |
| Vercel Schedules | 5,000 runs per billing period, 15-minute minimum | 2,880 to 2,976 runs per month | The backstop stops. QStash continues. | Pro |
| Supabase Free | 500 MB database | About 82 MB plus unmeasured overhead in year one (audit section 8.4) | Writes fail. The API serves the stored data. `/api/status` shows the error. | Pro, $25 per month |
| OpenFreeMap | No published limit | All basemap tiles | No basemap. Events still show on a plain background. | Self-host Protomaps |

**Biggest risk:** a Vercel Hobby overrun stops the whole site. Controls:

1. CDN caching on all read endpoints (section 5.1).
2. Milestone 1 measures Active CPU for one ingest run and for one `/api/events` cache miss at 16,600 and at 80,000 events.
3. If the measured use is more than 50 % of the monthly Active CPU, the agent reports it to the owner. A slower poll (every 3 minutes) breaks the 5-minute browser target. Thus that change needs an owner decision.
4. The owner checks the Vercel Usage page each week until the measured trend is stable.

## 9. Monitoring

- `sync_run` rows are the main log. Vercel Hobby keeps runtime logs for 1 hour only.
- `/api/status` reports data age and provider state. The UI uses it for the freshness message.
- A malformed payload goes to the `quarantine` table with the provider, the time and the error.

## 10. Release scope

| Release | Contents |
|---|---|
| **MVP (first public release)** | All 11 "must ship" items of PRD section 4. The activity histogram (it is part of the timeline). JMA enrichment in the event detail, if Milestone 3 validates the matching rule. |
| **Later** | Event list synced with the map, search by place or date, compare two ranges, plate boundaries (if Milestone 3 does not add them), validation sources (EMSC first), Phase B backfill (M4.5 to M5.0 from 1973), Japanese UI. |

## 11. Owner actions before Milestone 1 can run end to end

The agent does not create accounts. The owner does these steps.

1. Create a Supabase Free project. Section 6.4 gives the region rule. Give the pooler connection string to Vercel as `DATABASE_URL`.
2. Create an Upstash account. Give `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY` and `QSTASH_NEXT_SIGNING_KEY` to Vercel.
3. Approve the link between the GitHub repository and a new Vercel project.

The agent can build and test Milestone 1 locally without these accounts. The tests use the fixtures in `docs/audit/samples`.

## 12. Open items

| Item | Effect | When |
|---|---|---|
| Vercel function response size limit | The 4 MB budget can change | Milestone 1 |
| Function region on Hobby | Database region choice | Milestone 1 |
| `nuqs` adapter for a plain React SPA | Possible own URL hook | Milestone 1 |
| Response size, render time and Active CPU for 16,600 and 80,000 events, with a dense Japan view | Dataset budget and poll interval can change | Milestone 1, then Milestone 5 |
| Schedules function target in production | Backstop configuration can need changes | Milestone 5 |
| Protomaps zoom 0–6 file size | Basemap fallback cost | Milestone 5 |
| `supercluster` in a Web Worker | Only if built-in clustering is too slow | Milestone 2 |
| MapLibre globe: recent releases still contain globe fixes | Globe stays an option, not the default | Milestone 2 |
| PB2002 plate boundary licence | Plate boundaries can stay out of the MVP | Milestone 3 |
| Supabase "activity" for the 7-day pause | A 2-minute write loop probably prevents a pause. Not verified. | Milestone 1 |

## 13. Milestone 1 scope (vertical slice)

1. Scaffold the Vite + React app and the `api/` folder. Add Vitest.
2. Write the first SQL migration: `event`, `event_alias`, `source_record`, `revision`, `sync_run`, `quarantine`, `coverage`.
3. Move the USGS parser and normalization from `poc/usgs` to `lib/`, with tests.
4. Build `api/ingest/live.ts` for USGS only, with QStash verification.
5. Build `api/events.ts` and `api/status.ts`.
6. Show events as markers on a MapLibre map with the OpenFreeMap basemap.
7. Prove that one revised event updates and does not make a duplicate.
8. Measure the items in section 12 that are marked "Milestone 1".

The reconcile function and the Vercel Schedule come in Milestone 5 with the deployment. JMA comes in Milestone 3. The timeline comes in Milestone 2. This order follows the PRD.
