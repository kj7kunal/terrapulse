# TerraPulse
## Product Requirements Document

**Working tagline:** The Earth's history, in motion.  
**Document status:** Build brief / v1.0  
**Prepared:** 30 November 2026  
**Product type:** Public, map-first web application for exploring large earthquakes through time

---

# BUILD ORDER — READ THIS BEFORE WRITING CODE

## The primary agent must verify earthquake data sources and the update pipeline first

**Do not begin application implementation, choose a final technology stack, or commit to a data model until this gate is complete.** The first task is a short, evidence-backed data feasibility investigation. This is a hard sequencing requirement, not an optional research task.

The primary agent must:

1. **Inspect the original provider documentation and live endpoints.** Start with the candidate sources in Section 5, but do not assume they are suitable just because they are listed here. Test representative requests and inspect real responses.
2. **Prove global coverage and Japan coverage.** Verify that the proposed primary catalog includes large earthquakes around the world, including Japan, the Kuril-Kamchatka arc, Aleutians/Alaska, the west coasts of North and South America, Central America, Indonesia, the Philippines, Tonga-Kermadec, and New Zealand. Check historical depth as well as recent coverage.
3. **Prove how updates are fetched.** For each proposed source, document the endpoint/feed, supported filters, published update cadence, practical polling cadence, authentication needs, rate limits, cache validators, pagination/chunking behavior, and what happens when a provider is unavailable. Distinguish provider publication frequency from TerraPulse's own polling frequency.
4. **Test event revisions.** Establish how a preliminary magnitude/location is updated, how deletions or merged event IDs are represented, and how to detect changed records. Confirm whether a feed's `updated` timestamp or an equivalent field is reliable enough for incremental sync. Do not treat a first magnitude estimate as immutable.
5. **Verify rights and operational terms.** Record attribution requirements, licence/reuse terms, acceptable caching and redistribution, API usage restrictions, CORS behavior, and any provider disclaimer. Do not scrape undocumented web pages or assume that publicly viewable data is automatically reusable in the intended way.
6. **Run a small proof of concept.** Fetch representative Japan and global events, at least one large historical event, a recent event whose values may be revised, and a historical date range. Save sanitized sample responses and demonstrate parsing, deduplication, and update detection.
7. **Make a source decision.** Produce `docs/DATA_SOURCE_AUDIT.md` with a comparison table, links to primary documentation, test date, sample queries, evidence, known gaps, and a clear recommendation for: (a) MVP live source, (b) historical source, (c) Japan-specific enrichment, and (d) optional validation sources.
8. **Propose and justify the sync design.** Produce a data-ingestion sequence diagram or concise flow, target freshness, retry/backoff policy, reconciliation/backfill strategy, and expected storage/usage footprint. Identify which source is authoritative for each field.
9. **Only then choose the stack and UI.** The primary agent owns the final architecture, programming language/framework, map/globe renderer, chart/timeline library, storage, caching, deployment platform, and visual design. Evaluate at least two viable approaches against the verified data constraints. Do not treat any stack suggestion in this PRD as a mandate.

**Gate exit criteria:** The audit demonstrates that the chosen sources can support a global historical map and a dependable update loop, explains how source revisions are preserved, and identifies any regional limitations. If the data plan cannot be verified, stop and report the gap plus a practical alternative before implementation. Do not silently substitute an unverified source.

---

# 1. Executive summary

TerraPulse is an interactive global earthquake atlas that lets people watch significant earthquakes unfold across the planet and explore how seismic activity changes over hours, days, years, and decades. Its signature experience is a map or 3D globe paired with a Windy-like time scrubber: users choose a time window, press play, and see earthquake events appear in their correct locations as the timeline advances.

The product is global by design, with special emphasis on Japan and the Pacific Ring of Fire. It should make the Pacific basin easy to explore without hiding the rest of the world. The first release should prioritize large earthquakes and a fast, visually legible experience over exhaustive seismological analysis.

TerraPulse is an educational and exploratory visualization, **not** an earthquake early-warning service, an emergency alert system, a hazard forecast, or a prediction tool.

# 2. Product vision and outcomes

## Vision

Make the movement of the Earth understandable at a glance: where large earthquakes happen, when they happen, how deep they are, and how activity changes across the globe over time.

## Primary user outcomes

- Understand where large earthquakes have occurred in a selected time period.
- Play through a timeline and see events appear in geographic context.
- Quickly focus on Japan and Pacific Ring of Fire subregions while retaining a global perspective.
- Compare activity across different time windows and magnitude thresholds.
- Open an event to inspect its magnitude, depth, origin time, location, source, revision status, and source record.
- Share a link that recreates a selected view, time range, and filter state.

## Success measures for the MVP

- A first-time visitor can start playback and understand the map without instructions.
- A user can navigate from a global view to Japan and back without losing the selected timeline state.
- Major events are discoverable by date, region, and magnitude.
- Event details make source and update status clear.
- The application remains responsive with the largest supported dataset in the current viewport and time range.
- Data freshness and source outages are visible rather than silently hidden.

# 3. Audience and use cases

**Curious public:** Wants to see where big earthquakes happen and replay notable periods.  
**Japan-focused observer:** Wants to inspect seismic activity near Japan, the Ryukyu Islands, Kurils, and surrounding western Pacific.  
**Student, educator, or journalist:** Wants to explore a date range, select a major event, and cite the originating data source.  
**Earth-science enthusiast:** Wants to compare magnitudes, depths, and activity across tectonically active regions.

Representative use cases:

- “Show me every M6+ earthquake around Japan over the last 30 days.”
- “Play the sequence of large earthquakes around the Pacific over the last 10 years.”
- “Where were the largest earthquakes in 2011?”
- “Compare the last 7 days with the same period last year.”
- “Open this event and see whether its magnitude or location was revised.”

# 4. Scope and priorities

## MVP — must ship

1. Global map view with 2D map and/or globe presentation selected by the primary agent after a visual and performance spike.
2. Japan and Pacific Ring of Fire quick-focus controls.
3. Time range selection, draggable timeline, play/pause, and playback speed.
4. Earthquake event markers sized and styled by magnitude, with an accessible legend.
5. Minimum-magnitude filter, date-range filter, region filter, and depth filter.
6. Event detail panel with provenance and source links.
7. Global historical query support for the verified time span and minimum magnitude.
8. Automated ingestion of recent events, revision-aware upserts, and visible freshness/error state.
9. Responsive desktop and mobile layouts; keyboard-operable playback and filters.
10. Shareable URL state for region, time range, filters, and selected event where practical.
11. Source attribution, data limitations, and clear safety disclaimer.

## Should ship if the verified sources and free-tier budget permit

- JMA-derived Japan-specific context such as local seismic intensity (Shindo) or official earthquake information, clearly separated from magnitude and only shown when reliably linked to the same event.
- A small “activity over time” histogram below the map.
- Search by place or event date.
- Event list synchronized with the map and timeline.
- Compare two date ranges or saved views.

## Later / out of scope for MVP

- Push notifications, SMS, or email alerts.
- Earthquake prediction, probability forecasts, or hazard scoring.
- Tsunami forecast/warning interpretation.
- Shake intensity simulation or damage estimation unless using a suitable authoritative product with explicit methodology.
- User accounts, comments, social features, or user-generated event data.
- Detailed seismic waveform analysis, focal mechanisms, station traces, or scientific research tooling.
- Native mobile applications.

# 5. Data-source discovery and verification

The following are **candidate sources to investigate**, not pre-approved dependencies. The primary agent must verify current endpoints, data rights, coverage, and behavior directly before adopting them.

| Candidate | Potential role | What must be verified |
|---|---|---|
| USGS ComCat real-time GeoJSON feeds | Candidate global near-real-time source for recent events | Current feed URLs, update cadence, feed lifecycle policy, field semantics, usage/reuse terms, cache headers, revision and deletion behavior, coverage and latency for Japan and global events |
| USGS FDSN Event Web Service | Candidate historical and filtered catalog query source | Supported time/magnitude/region filters, maximum response size, chunking strategy, pagination or result limits, catalog coverage, query limits, event detail semantics, and how revised records are retrieved |
| Japan Meteorological Agency (JMA) Disaster Prevention Information XML | Candidate Japan-specific official context and enrichment | Current XML feed index and event message types, retrieval cadence, schemas/codes, official use terms, event identifiers, magnitude/depth/coordinates, local intensity and tsunami-related fields, and reliable matching to global catalog events |
| International Seismological Centre (ISC) Bulletin / web services | Candidate archival cross-check and scientific validation | Access conditions, data citation requirements, reviewed vs. automatic status, actual time lag, export limits, and field definitions |
| GeoNet New Zealand API | Optional New Zealand-specific supplementary source | Regional scope, current endpoint version, documented event cap/window, attribution, and whether its records can be safely cross-referenced without duplicating global events |

## Source-handling rules

- Preserve the original source record and its source identifier. Never discard provenance when normalizing data.
- Do not assume two records are the same event because their time and coordinates are close. Use provider cross-reference IDs where available; otherwise use a documented, conservative matching method and retain both source records.
- Do not average magnitudes from different agencies or magnitude scales. Display the source's preferred magnitude and type, with alternative agency values only where clearly labelled and useful.
- Do not equate magnitude with JMA seismic intensity (Shindo), Modified Mercalli Intensity (MMI), or felt reports. They describe different things and must have separate labels and legends.
- Preserve event origin time separately from source publication time and record update time.
- Treat event information as revisable. Keep a `source_updated_at` timestamp and, where feasible, a revision history or audit trail.
- Mark deleted, superseded, or merged records according to documented provider behavior; do not leave stale duplicate markers on the map.
- If a regional source does not cover the globe, use it as labelled enrichment, not as a silent replacement for the global catalog.
- The Ring of Fire should be represented as an understandable geographic focus made from documented subregions or sourced tectonic boundaries. Do not imply that a hand-drawn corridor is an official scientific boundary.

## Required output from the discovery gate

`docs/DATA_SOURCE_AUDIT.md` must include source links, test timestamp, sample requests/responses, coverage, cadence, rate limits, legal/reuse notes, field mapping, revision behavior, failure handling, and a clear go/no-go decision. Include a data dictionary and explain how an event is reconciled when two agencies report it.

# 6. Proposed update and ingestion behavior

The implementation must be chosen after the discovery gate. The following is the expected behavior, not a fixed vendor-specific design.

## Recent-event sync

- Poll official real-time feeds from a server-side scheduled job or another verified provider-supported mechanism. Do not make every browser session independently poll every upstream source.
- A sensible initial target is approximately one-minute polling for a feed documented as updating every minute, subject to provider terms, caching guidance, and free-tier limits. Use a slower cadence for sources that publish less frequently (for example, the JMA long feed currently described in the government data catalogue as hourly). The agent must document the final cadence and why it is appropriate.
- Use conditional requests (`ETag`, `If-Modified-Since`) when the provider supports them. Respect cache headers and avoid unnecessary refetches.
- Fetch a rolling overlap window so delayed arrivals and revisions are not missed. Upsert idempotently using `(source, source_event_id)` or an equivalent stable key.
- Compare source update timestamps and meaningful fields. Update changed records; retain a revision audit where feasible.
- Do not assume that an event disappears from a short rolling feed because it was deleted. Reconcile against detail endpoints or provider change/deletion semantics discovered in Stage 0.
- Expose `last_successful_fetch_at`, `last_attempt_at`, provider status, and the age of the newest known event to the UI.

## Historical backfill and query

- Backfill historical events in bounded time slices (for example, by month or quarter) and magnitude threshold, based on tested API response limits.
- Make backfill resumable, rate-limited, idempotent, and checkpointed. A failed slice must be retried without restarting the entire import.
- Verify the event count, response size, date coverage, and storage footprint before choosing how much history to pre-ingest.
- Avoid downloading the full global catalog to the browser. Request data for the selected time window and geographic viewport, or serve cached/clustered representations.
- Record the date range and magnitude threshold actually covered. The interface must not imply that events below the ingestion threshold or outside the verified catalog coverage do not exist.

## Failure and freshness behavior

- Retry transient network/server failures with exponential backoff and jitter; do not retry invalid requests indefinitely.
- Keep serving the last successful snapshot if an upstream provider is temporarily unavailable.
- Show a non-alarming status such as “Data last checked 8 minutes ago” when stale. Distinguish source delay from TerraPulse sync failure where the evidence supports that distinction.
- Log malformed records and schema changes. Quarantine unexpected payloads instead of silently corrupting stored data.
- Add a simple provider health view or admin-only status endpoint for debugging.

# 7. Core product experience

## Main screen hierarchy

The map/globe is the hero surface. The timeline is permanently associated with the map and should remain usable while the map is panned or zoomed. Filters and event details should be available without obscuring the geographic context. On mobile, the agent should design a compact map-first layout with accessible bottom sheets or drawers.

The primary agent decides the final UI, layout, framework, and visual system. The following describes product behavior and design intent, not a pixel-perfect mockup.

## Map / globe

- Initial state: global view that gives the Pacific basin and Japan strong visual presence while still showing the entire world. Do not crop out the Americas or other active regions.
- Quick focus choices: Global, Japan, Western Pacific, North Pacific, Americas, and Ring of Fire. “Ring of Fire” should expose understandable subregions such as Japan/Kurils, Kamchatka/Aleutians/Alaska, Cascadia/California, Mexico/Central America, Andes, Indonesia/Philippines, Tonga-Kermadec, and New Zealand.
- Markers encode magnitude consistently. Use a perceptually legible, non-linear size mapping; earthquake magnitude is logarithmic, so do not use a naive linear diameter scale.
- Provide clustering or aggregation at low zoom levels. Selecting a cluster should zoom in or reveal a meaningful event list.
- Use color or a secondary visual cue for depth bands only if the legend makes the encoding understandable and remains accessible.
- Marker animation should be restrained. A marker may briefly pulse when its event enters the playback window; it must not imply ongoing shaking or predict future activity.
- Clearly label depth units, magnitude type, and the current selected time window.
- Where a globe mode is offered, ensure it is usable on lower-powered devices and has a 2D fallback.

## Timeline and playback

- Provide common windows: past hour, 24 hours, 7 days, 30 days, 1 year, 5 years, 10 years, and custom range. The exact list may be tuned after source coverage and performance tests.
- Include a draggable scrubber with start/end labels and a visible current playback time.
- Include play/pause, step backward/forward, restart, and speed options (for example 0.5×, 1×, 2×, 5×, 10×). The agent may adjust the set after usability testing.
- Playback must be deterministic: the same filters and time range produce the same sequence.
- Events appear when their origin time is reached by the playhead. Do not interpolate earthquake motion, animate a wavefront, or imply causal propagation unless a future feature has a scientifically defensible source and method.
- A histogram or density strip should show event counts per time bucket and use the active filters. Selecting a bucket moves the playhead or narrows the range in a predictable way.
- Playback should pause when the user opens an event detail panel if that is the least surprising behavior; document the chosen interaction.
- Keep UTC as the canonical stored time. Display local time with an explicit timezone label and provide a one-click UTC/Japan Standard Time (JST) display toggle.

## Default filters

- Default minimum magnitude: M5.0, adjustable. This is a product default, not a claim that M5.0 is the threshold for a dangerous earthquake.
- Suggested magnitude thresholds: M4+, M5+, M6+, M7+, M8+, plus a custom value.
- Region: Global by default, with Japan and Ring of Fire shortcuts.
- Depth: All, shallow, intermediate, deep, and custom range. Define cutoffs in the UI/help text and verify conventional boundaries before implementation.
- Include/exclude events with missing magnitude or depth through an explicit filter behavior; do not silently map missing values to zero.
- Allow a significant-event filter only if the source defines the field and its semantics are documented.

## Event details

Selecting a marker or list item opens an event detail view containing, when provided by the source:

- Preferred magnitude and magnitude type (for example, Mw or ML), with source attribution.
- Origin date/time in UTC and the selected display timezone.
- Latitude, longitude, depth in km, and human-readable place/region.
- Source/network and source event identifier.
- Last source update time and a preliminary/reviewed/automatic status if the source exposes it.
- Tsunami-related flag or product link only when provided by the source; do not turn a flag into an interpreted warning.
- Alternative magnitude estimates only if they are meaningfully sourced and individually labelled.
- Direct link to the provider's event page or detail record.
- A short note that catalog values can change as more data are analysed.

## Region and Japan emphasis

Japan and the western Pacific should be first-class browsing paths, not the only areas emphasized. Include relevant subregions around the Japanese arc and nearby plate boundaries. Use authoritative or well-documented GIS data for tectonic plate boundaries if shown. A named Ring of Fire focus may be a curated set of regions or corridor; clearly label its basis and avoid drawing a false precision boundary.

Japan-specific additions should be opt-in enrichment in the event detail view: e.g. JMA local intensity or official bulletin context. Do not put Shindo on the same scale or legend as magnitude. Do not assume JMA and global catalog event IDs match; build and test a matching method, and expose the agency/source for each value.

# 8. Data model requirements

The primary agent selects the database and schema after proving source semantics. At minimum, the logical model must support:

**Earthquake event (normalized view):** canonical internal ID; origin time; latitude; longitude; depth; preferred magnitude value and magnitude type; place; significant flag where available; tsunami metadata where available; review/status fields; created/first-seen time; last-seen time; and source update time.

**Source record:** provider name; provider event ID; provider URL; raw or reproducible source payload reference; source origin time; source update time; source magnitude and type; source coordinates/depth; source status; and ingestion timestamp.

**Event-source relationship:** links multiple provider records to one normalized event only when the match is defensible; store match method and confidence. Preserve unmatched records.

**Sync run:** provider; started/completed timestamps; status; request URL or query parameters; records fetched/created/updated/ignored; cursor/checkpoint; error summary; and next retry time.

Store timestamps in UTC and coordinates in WGS84 decimal degrees unless the chosen provider format requires a documented transformation. Retain enough provenance to reproduce what the user saw.

# 9. Performance, scale, and reliability requirements

- Target a usable first render on a typical modern mobile connection without waiting for the full historical catalog.
- Load an appropriate recent/default dataset first, then fetch the rest for the selected time range and viewport.
- Cluster or aggregate dense point collections at regional and global zoom levels.
- Keep timeline scrubbing smooth; avoid rerendering the entire map on every pointer movement if the selected architecture permits more efficient updates.
- Use caching for common queries and map/time combinations.
- Set an explicit supported dataset budget (events per query, response size, and render budget) after benchmarking realistic Japan and global data samples.
- Handle empty ranges, failed requests, missing fields, duplicate reports, revised events, and offline/stale states gracefully.
- The application must not claim “live” or “real time” when the latest verified feed or successful sync is older than the displayed freshness threshold.

# 10. Accessibility, usability, and localization

- Support keyboard operation for play/pause, timeline movement, region selection, filters, and event selection.
- Provide accessible names and visible focus states for controls.
- Do not rely on color alone to communicate magnitude, depth, source, or status.
- Keep marker sizes and contrast legible without obscuring dense areas.
- Respect reduced-motion preferences; offer a non-animated mode.
- Use explicit date and time formats with timezone labels. Default formatting may follow browser locale; keep UTC/JST easy to access.
- English is required for MVP. Keep UI strings externalized so Japanese localization can be added without redesign.

# 11. Trust, safety, and transparency

Display a persistent, concise disclaimer in the app and a fuller About/Data page:

> TerraPulse is an educational visualization of earthquake catalog data. It is not an earthquake early-warning or emergency alert service, and it does not predict earthquakes. Catalog information may be delayed, incomplete, or revised. For urgent information, follow official local authorities and the relevant national agency.

Also:

- Attribute each dataset close to where it is used and list provider links in an About/Data page.
- Explain that magnitude is logarithmic and that magnitude, intensity, and shaking reports are different measures.
- Explain source update times and known catalog limitations.
- Do not infer danger or damage from magnitude alone.
- Do not convert a tsunami flag into a warning statement. Link to the competent authority for authoritative current warnings.
- Avoid alarming copy, sound effects, flashing red treatments, or sensational claims.

# 12. Deployment and operating-cost guidance

The primary agent must compare current free-tier options and make a recommendation in `docs/ARCHITECTURE_DECISION.md`. Check pricing and quotas on the day of implementation; free plans change and often have hard caps.

**Provisional free-first candidate to evaluate:** Cloudflare Pages for the static frontend, Cloudflare Workers for API/proxy and scheduled ingestion, and Cloudflare D1 for a compact normalized event store. This is a suggestion for evaluation, not a required stack.

Why it is a plausible starting point based on the provider documentation checked for this PRD:

- Cloudflare Pages Free currently documents up to 500 builds per month and one concurrent build.
- Workers Free currently documents 100,000 requests per day, 10 ms CPU per invocation, and five Cron Triggers per account; Cron Triggers support a one-minute expression.
- D1 Free currently documents 5 million rows read per day, 100,000 rows written per day, and 500 MB maximum size per database. Free-tier query limits are enforced, so usage can fail until quota resets if exceeded.

These ceilings make a small public visualization plausible, but they are not a guarantee that a large historical ingestion or high-traffic public launch will remain free. In particular, benchmark scheduled parsing and database writes against the Worker CPU and D1 daily quotas. Use bounded backfills, indexes, batching, cached responses, and usage monitoring. Set budget alerts or hard spending controls where available. Clearly document what happens if a free quota is exceeded.

The agent should also compare alternatives such as Vercel, Netlify, or another platform only after reviewing current free-tier limits, scheduled-job constraints, storage/database limits, bandwidth, and acceptable commercial/personal-use terms. Do not choose a platform solely because static hosting is free; TerraPulse needs a dependable update mechanism and a plan for historical queries.

# 13. Agentic implementation workflow and required deliverables

The primary agent should work in small verifiable increments and keep decisions documented.

## Required planning artifacts

- `docs/DATA_SOURCE_AUDIT.md` — mandatory first deliverable; source verification and update plan.
- `docs/ARCHITECTURE_DECISION.md` — selected stack, alternatives considered, deployment recommendation, cost/quota estimate, data flow, and reasons.
- `docs/DATA_DICTIONARY.md` — normalized field definitions, units, source mappings, nullability, and provenance.
- `docs/REGION_DEFINITIONS.md` — Japan and Ring of Fire focus areas, geometry source, and caveats.
- `README.md` — local setup, environment variables, data sources, sync operations, tests, deployment, and limitations.

## Suggested delivery milestones

**Milestone 0 — Data feasibility:** Complete the mandatory verification gate and source audit. No app feature coding before sign-off.

**Milestone 1 — Vertical slice:** Ingest a small sample, normalize it, persist it, query it, and render it as markers on a basic map. Prove one revised event updates correctly.

**Milestone 2 — Timeline:** Add date-range selection, play/pause, stepping, speed, and event counts. Ensure map and timeline remain synchronized.

**Milestone 3 — Japan and Ring of Fire:** Add focus regions, subregion definitions, appropriate map framing, and optional verified JMA enrichment.

**Milestone 4 — Product quality:** Add event detail, filters, deep links, mobile usability, accessible controls, attribution, and stale/error states.

**Milestone 5 — Backfill, performance, and deployment:** Complete resumable historical import, load/performance tests, source outage tests, quotas/monitoring, and production deployment.

The agent may reorder or combine milestones if its architecture warrants it, but it must keep the data verification gate first and preserve the acceptance criteria.

# 14. Acceptance criteria

The MVP is acceptable only when all of the following are demonstrated:

1. A global map can display verified earthquake events for a selected time window and minimum magnitude.
2. Users can focus on Japan and the documented Ring of Fire subregions without losing the global view or current timeline state.
3. The timeline can be scrubbed and played in both directions or stepped through deterministically; the playhead and event set stay synchronized.
4. Marker size and every legend entry have documented, understandable semantics.
5. Selecting an event opens accurate details with magnitude type, units, origin time, source, and a direct provider link when available.
6. UTC and JST are displayed unambiguously; the stored event time is not shifted by client timezone.
7. A revised source record updates the existing event rather than creating a duplicate, and the update is visible in the audit/logging path.
8. A failed source poll does not erase the last good data; the UI or status endpoint indicates staleness.
9. Historical imports are resumable and do not silently truncate data at an API cap.
10. Source attribution, limitations, and the non-warning disclaimer are visible.
11. The interface works on desktop and mobile, supports keyboard controls, and respects reduced-motion preferences.
12. Performance tests cover a dense Japan viewport and a global view at the largest supported query size.
13. Deployment uses a verified free tier or clearly states the first expected paid threshold and the fallback behavior.
14. Automated tests cover parsing, normalization, deduplication, revision handling, timezones, filters, timeline playback, and upstream failure behavior.

# 15. Testing expectations

**Data tests:** sample fixture per source; malformed payload; missing magnitude/depth; duplicate reports; changed magnitude/location; deleted or superseded event; UTC parsing; coordinate order; unit conversion; JMA intensity not conflated with magnitude; and cross-agency event matching.

**Timeline tests:** exact event inclusion at playhead boundaries; start/end inclusivity; playback speed; pause/resume; step controls; filter changes during playback; timezone display; and empty time windows.

**Map tests:** marker scale/legend; cluster expansion; region presets; date/filter synchronization; dense Japan cluster; globe/2D fallback if applicable; and mobile viewport.

**Operational tests:** provider timeout, 429/rate limit, 5xx, invalid JSON/XML, schema change, delayed feed, stale cached snapshot, failed backfill chunk, retry behavior, quota exhaustion, and scheduled job observability.

# 16. Decisions the primary agent must make

The primary agent must explicitly decide and justify:

- Final primary, historical, and supplemental data sources.
- Source polling frequencies, backfill schedule, cache policy, and revision reconciliation rules.
- Whether to use 2D only, 3D globe only, or both.
- Frontend framework, language, mapping/globe renderer, timeline/chart implementation, and state management.
- Backend/API and ingestion architecture.
- Database, indexes, retention, and archival strategy.
- Region geometries and tectonic boundary dataset, if shown.
- Free deployment platform and the expected free-tier headroom.
- Which features are essential for the first public release versus a later iteration.

Do not ask the product owner to choose technologies or libraries unless a decision genuinely requires a product preference. Make a reasoned recommendation, document trade-offs, and keep the product requirements intact.

# 17. Source references checked while preparing this PRD

These links are initial research leads for the implementation agent to re-check. They are not a substitute for the mandatory live audit.

1. **USGS Earthquake Feeds & Notifications** — real-time feed types and feed lifecycle references: https://earthquake.usgs.gov/earthquakes/feed/v1.0/
2. **USGS GeoJSON Summary Format** — schema overview and published feed update intervals: https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php
3. **USGS Earthquake Catalog API** — FDSN Event Web Service documentation; USGS recommends real-time GeoJSON feeds for automated applications that need current events: https://earthquake.usgs.gov/fdsnws/event/1/
4. **USGS Developer Resources & Software** — ComCat, event products, feeds, catalog queries, and data availability: https://earthquake.usgs.gov/data/software/
5. **USGS: Why/when does USGS update earthquake magnitude?** — explains why early magnitude/location estimates can be revised as more data arrive: https://www.usgs.gov/faqs/whywhen-does-usgs-update-magnitude-earthquake
6. **JMA Disaster Prevention Information XML format portal** — official XML specifications, pull distribution, and technical materials: https://xml.kishou.go.jp/
7. **JMA long-term earthquake/volcano XML feed entry in Japan's e-Gov data catalogue** — describes an hourly-updated long feed: https://data.e-gov.go.jp/data/dataset/mlit_20170902_0034/resource/de72cea0-a658-4c64-987c-38effeca3eb8
8. **ISC Bulletin** — archival bulletin coverage and reviewed-bulletin status: https://www.isc.ac.uk/iscbulletin/
9. **ISC event catalogue web service** — event catalogue query/export documentation: https://www.isc.ac.uk/iscbulletin/search/webservices/catalogue/
10. **GeoNet API** — New Zealand regional API and data policy entry point: https://api.geonet.org.nz/
11. **Cloudflare Pages limits** — current build and deployment limits: https://developers.cloudflare.com/pages/platform/limits/
12. **Cloudflare Workers limits** — current request, CPU, and Cron Trigger quotas: https://developers.cloudflare.com/workers/platform/limits/
13. **Cloudflare Cron Triggers** — scheduling syntax and behavior: https://developers.cloudflare.com/workers/configuration/cron-triggers/
14. **Cloudflare D1 pricing and limits** — current free-tier read/write/storage limits: https://developers.cloudflare.com/d1/platform/pricing/ and https://developers.cloudflare.com/d1/platform/limits/
15. **Cloudflare D1 free-tier enforcement notice** — daily read/write quota failures: https://developers.cloudflare.com/changelog/post/2026-09-01-d1-free-tier-limit-enforcement/

---

**Final instruction to the build agent:** Start by verifying the sources and proving exactly how updates and revisions will be fetched. Write the source audit. Then decide the technology stack, interface, and free deployment approach. Build TerraPulse only after those decisions are supported by evidence.
