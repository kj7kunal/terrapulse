# Data source audit

- **Status:** Milestone 0 gate. The owner signs off when the owner merges this document.
- **Test date:** 2026-11-30, 06:11Z to 06:40Z. All requests were read-only GET requests.
- **Evidence:** each statement in this document has a source in one evidence file. Each evidence file gives the exact queries, the response samples and the documentation links.

| Evidence file | Scope |
|---|---|
| [`audit/usgs.md`](audit/usgs.md) | USGS ComCat real-time feeds and FDSN Event Web Service |
| [`audit/jma.md`](audit/jma.md) | JMA Disaster Prevention Information XML, JMA catalogue, USGS–JMA matching |
| [`audit/validation-sources.md`](audit/validation-sources.md) | ISC, GeoNet, EMSC |
| [`audit/vercel-platform.md`](audit/vercel-platform.md) | Vercel Hobby limits, scheduler, database, cache |

## 1. Decision

**GO.** The verified sources can supply a global historical map and a dependable update loop.

| Role | Decision | Reason |
|---|---|---|
| (a) MVP live source | **USGS ComCat feed** `summary/4.5_day.geojson` | Global. USGS updates it every 60 s. CORS is open. Public domain. |
| (b) Historical source | **USGS FDSN Event Web Service** | Global M7+ from 1900. M4.5+ counts start in 1973 with the USGS PDE catalogue. USGS does not document completeness (gap G7). Paging and `updatedafter` work. |
| (c) Japan enrichment | **JMA XML pull feeds**, recent events only | Official Shindo and Mj for Japan. Public Data License 1.0. |
| (d) Validation sources | **None in the MVP.** Later: EMSC (M6+ cross-check), ISC (historical M7+), GeoNet (New Zealand detail). | The MVP does not need them. Each one adds licence and matching work. |

Decision (d) is a deliberate scope cut. It overrides the recommendation in `audit/validation-sources.md` section 5, which adopts EMSC for the MVP. EMSC stays the first validation source to add after the MVP.

Two gaps need a person to check them before public launch. See section 10, gaps G1 and G2.

## 2. Source comparison

| | USGS feed | USGS FDSN | JMA XML | EMSC | ISC | GeoNet |
|---|---|---|---|---|---|---|
| Coverage | Global, last 1 h to 30 d | Global, 1900 to now | Japan and some foreign events, about 7 d | Global from about 2004 | Global from 1900 | New Zealand. Global values are rough. |
| Publication cadence | Every 60 s | On demand | Short feed every 60 s. Long feed every hour. | On demand and WebSocket | Reviewed bulletin is about 23 months late | `/quake`: 10 s cache |
| Authentication | None | None | None | None | None | None |
| Published rate limit | None found | None found. USGS asks automated apps to use feeds. | Block at 10 GB per day per IP | None found | None found | None found |
| Result cap | Fixed feed size | 20,000 events per query. Over the cap: HTTP 400, no partial result. | Not applicable | 20,000 | 40,000 | `/quake`: 100. FDSN: 10,000. |
| Cache validators | `Last-Modified`, `max-age=60`. **No ETag.** | None used | ETag and `Last-Modified` (304 tested) | ETag, `max-age=15` | None | `max-age=10` |
| CORS | `*` | `*` | `*` when the request has `Origin` | Open | None | `/quake`: open |
| Licence | Public domain (see gap G2) | Public domain (see gap G2) | Public Data License 1.0 (CC BY 4.0 compatible) | CC BY 4.0. No bulk mirror without permission. | Citation required. No licence text found. | CC BY 3.0 NZ |

### 2.1 Primary documentation and sample queries

| Source | Primary documentation | Sample query (tested 2026-11-30) |
|---|---|---|
| USGS feed | https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php | `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson` |
| USGS FDSN | https://earthquake.usgs.gov/fdsnws/event/1/ , field terms: https://earthquake.usgs.gov/data/comcat/data-eventterms.php | `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=1900-01-01&minmagnitude=4.5&updatedafter=2026-11-23T00:00:00&includedeleted=true&orderby=time-asc` |
| JMA XML | https://xml.kishou.go.jp/ , https://xml.kishou.go.jp/xmlpull.html , https://xml.kishou.go.jp/qanda.html | `https://www.data.jma.go.jp/developer/xml/feed/eqvol.xml` |
| JMA terms | https://www.jma.go.jp/jma/en/copyright.html , https://www.digital.go.jp/resources/open_data/public_data_license_v1.0 | Not applicable |
| EMSC | https://www.seismicportal.eu/fdsn-wsevent.html , https://www.seismicportal.eu/terms.html | `https://www.seismicportal.eu/fdsnws/event/1/query` (see evidence file for parameters) |
| ISC | https://www.isc.ac.uk/fdsnws/event/1/ , https://www.isc.ac.uk/iscbulletin/citing.php | `https://www.isc.ac.uk/fdsnws/event/1/query` (see evidence file for parameters) |
| GeoNet | https://api.geonet.org.nz/ , https://www.geonet.org.nz/policy | See `audit/validation-sources.md` section 2.1 |
| Vercel | https://vercel.com/docs/schedules/limits , https://vercel.com/docs/plans/hobby | Not applicable |

## 3. Coverage

USGS FDSN counts, M5+, last 10 years:

| Region | Events | Region | Events |
|---|---:|---|---:|
| Japan | 1,112 | Andes | 1,022 |
| Kuril–Kamchatka | 955 | Indonesia | 2,197 |
| Aleutians–Alaska | 558 | Philippines | 908 |
| Cascadia–California | 129 | Tonga–Kermadec | 2,213 |
| Mexico–Central America | 622 | New Zealand | 91 |

Historical depth, global, USGS FDSN:

- M7+ since 1900: 1,621 events. The rate is steady at 88 to 160 events per decade.
- M6+ since 1900: 14,493 events. M5+ since 1900: 107,218 events.
- M4.5+ since 1973: 294,569 events. The largest year is 2011 with 9,584 events.
- Before 1973, M4.5–5.0 events are almost absent. The USGS PDE catalogue starts in 1973.
- Large events found: Tōhoku 2011 (M9.1), Sumatra 2004 (M9.1), Chile 1960 (M9.5).

**Regional limit:** all Japan M5+ events in ComCat have `net=us`. ComCat does not contain JMA data. Thus JMA is the only source for Shindo and Mj.

## 4. How TerraPulse gets updates

### 4.1 USGS feed (live)

1. Request `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson` with `If-Modified-Since`.
2. A 304 response means no new file. A 200 response can contain the same events. USGS regenerates the file every 60 s.
3. Calculate a hash of the features. If the hash did not change, stop.
4. Upsert each feature. Section 5 gives the rules.

The feed does not show three types of change: changes to events older than 1 day, merges of old events, and deletions. The FDSN reconciliation in 4.2 finds them.

### 4.2 USGS FDSN (reconciliation and backfill)

- **Reconciliation query:** `updatedafter=<cursor − 10 min>`, `starttime=1900-01-01`, `minmagnitude=4.0`, `includedeleted=true`, `orderby=time`, `limit=1000`, `offset` paging, `format=geojson`, `jsonerror=true`.
- `starttime` is necessary. Without it, the service uses "now minus 30 days". In a 7-day test at M4.5+, 94 of 573 changed events had origin times before 2026.
- `minmagnitude=4.0` is 0.5 below the ingest threshold. Thus it finds events that USGS moves below M4.5.
- With `jsonerror=true`, an error comes back as HTTP 200 with `metadata.status` 400. The ingest code must check `metadata.status`.
- Move the cursor only after a complete run without errors.

### 4.3 JMA (Japan enrichment)

- Short feed: `https://www.data.jma.go.jp/developer/xml/feed/eqvol.xml`. JMA keeps at least 10 minutes of messages in it.
- Long feed: `eqvol_l.xml` at the same path. It keeps about 7 days.
- The old host `xml.kishou.go.jp/feed/` returns HTTP 403. Do not use it.
- Use message types VXSE53 (main), VXSE52 and VXSE61. Do not use VTSE (tsunami) messages as warnings. EEW is not in the pull feed.
- Download each message file one time. Message files do not change.
- Read the long feed at start-up, after a gap of more than 10 minutes, and one time each hour.

### 4.4 Failure behavior

| Condition | Action |
|---|---|
| HTTP 5xx, 429, timeout, connection error | Retry 2 times in the run with exponential backoff and jitter (1 s, then 4 s). Then stop the run and record the failure. The next scheduled run tries again. |
| HTTP 400, or `metadata.status` other than 200 | Do not retry. Record the query and the response in the sync run. |
| Invalid JSON or XML, or an unknown schema | Put the payload in quarantine. Do not write events. Record the failure. |
| Provider unavailable for a long time | Keep the last good data. The status endpoint and the UI show the data age. |

## 5. Revisions, merges and deletions

| Behavior | USGS evidence | TerraPulse rule |
|---|---|---|
| Preferred id | `id` is the current preferred id. `ids` lists all aliases. | Key each event by `(usgs-comcat, preferred id)`. Keep an alias table for every id in `ids`. |
| Revision | The 2025 Kamchatka event changed from M8.0 to M8.7 to M8.8. Its depth changed from 19 km to 35 km. | Compare `updated` and the meaningful fields: time, latitude, longitude, depth, magnitude, magnitude type, place, status. Write a revision row only when one of them changes. Ignore a record that is older than the stored record. |
| `updated` changes without data change | Seen in the live feed. | Do not write a revision row. |
| Merge | Two live events (`attpauwe` M5.5, `aka2026xrmanq` M4.8) became `us6000uefc` (M5.3) in about 5 minutes. | When a record shares an alias with stored events, merge them into one event. Keep all source records. |
| Deletion | An `eventid` request returns HTTP 409. `includedeleted=true` returns `status: "deleted"`. Feeds remove the event. | Keep a tombstone with `status = deleted`. Hide tombstones on the map. |
| Event not in the feed | Not a proof of deletion. Events also leave by age or merge. | Request `eventid=<id>`. 409 means deleted. 200 with a different id means merged. |
| Review status | `status` is `automatic` or `reviewed`. Chile 1960 is still `automatic`. | Show the status in the event detail. Do not use it as a quality filter. |

JMA: the test week contained no correction (訂正), no cancellation (取消) and no VXSE61 message. The parser handles them from the specification only. See gap G5.

## 6. Rights and attribution

| Source | Text to show | Conditions |
|---|---|---|
| USGS | Citation from the USGS references page: "U.S. Geological Survey, 2017, Advanced National Seismic System (ANSS) Comprehensive Catalog of Earthquake Events and Products", https://doi.org/10.5066/F7MS3QZH. **Short credit line: provisional until gap G2 is closed.** | Public domain (see gap G2). Show the USGS tsunami-flag disclaimer next to the flag. |
| JMA | "Source: Japan Meteorological Agency website (https://www.data.jma.go.jp/developer/xml/feed/eqvol.xml). Processed by TerraPulse from JMA Disaster Prevention Information XML (earthquake information). Not an official JMA product." The Japanese form is in `audit/jma.md` section 4.4. | Put the short form next to each JMA value. Put the full form on the About/Data page. State that TerraPulse edited the data. Do not make it look like a government product. Do not change warning text. |
| EMSC (later) | "Credit: EMSC-CSEM SeismicPortal, https://www.seismicportal.eu" | CC BY 4.0. A bulk mirror of the database needs written permission. |
| ISC (later) | Cite doi:10.31905/D808B830. | No licence text found. Check it before use. |
| GeoNet (later) | Use the GeoNet acknowledgement text in `audit/validation-sources.md`. | CC BY 3.0 NZ. |

TerraPulse does not scrape web pages. All endpoints in this document are documented provider services.

## 7. Proof of concept

| Command | Result |
|---|---|
| `node poc/usgs/test.mjs` | 8 tests passed, exit code 0. The tests cover alias deduplication, out-of-order records, the M8.0→M8.8 revision, an `updated`-only change, deletion by status and by HTTP 409, and rejection of `jsonerror` bodies. |
| `node poc/usgs/sync.mjs` (2 runs, live) | Run 1 created 24 events. Run 2 received a 304 from the feed and 4 FDSN records that were older than the stored records. |
| `node poc/jma/parse_vxse53.mjs docs/audit/samples/jma/VXSE53_20261130045647.xml` | Parsed one VXSE53 message: origin time, coordinates, depth 40 km, Mj 3.8, maximum Shindo "2". |

The coordinator ran `test.mjs` and the JMA parser again on 2026-11-30 at about 06:40Z. The results were the same. The coordinator did not run `sync.mjs` again.

## 8. Sync design

### 8.1 Flow

```
Upstash QStash, every 2 min ──► POST /api/ingest/live   (Vercel Function)
                                  1. USGS 4.5_day feed (If-Modified-Since + hash)
                                  2. JMA eqvol.xml (If-None-Match), new message files only
                                  3. Upsert events, source records, revisions, one sync_run row
Vercel Schedule, every 15 min ─► reconcile function (private function target)
                                  1. FDSN updatedafter query (section 4.2)
                                  2. eventid lookups for events that left the feed early
                                  3. Also runs step 1 of /live as a backstop
Manual command, resumable ─────► backfill job (section 8.3)
                                         │
                                         ▼
                           Supabase Postgres + PostGIS
                                         ▲
Browser ──► GET /api/events (CDN cache) ─┘   GET /api/status (data age, provider state)
```

- One advisory lock in Postgres stops two ingest runs at the same time. QStash and the backstop can overlap.
- QStash signs each request (`Upstash-Signature`). `/api/ingest/live` rejects requests without a valid signature.
- The Vercel Schedule uses a function target. A function target has no public URL. Thus the reconcile function needs no signature. If a path target is necessary, the function checks the `CRON_SECRET` bearer token.

### 8.2 Freshness target

- **Database target:** a new USGS event is in the database 3 minutes or less after USGS publishes it in the feed. The parts are the 2-minute schedule and up to 60 s of CloudFront cache on the feed.
- **Browser target:** a new event is visible 5 minutes or less after USGS publishes it. `/api/events` for recent windows uses `s-maxage=60, stale-while-revalidate=60`. Closed historical windows use a long `s-maxage`.
- These targets do not include the USGS delay after the earthquake.
- **Stale rule:** if the last successful USGS fetch is more than 10 minutes old, the UI does not say "live". It shows "Data last checked N minutes ago".
- **Why 2 minutes and not 1 minute:** the QStash free tier allows 1,000 messages per day. A 2-minute schedule uses 720. A 1-minute schedule costs about $0.45 per month on QStash pay-as-you-go. Change to 1 minute if the owner accepts this cost.

### 8.3 Backfill

| Phase | Scope | Chunks | Rows |
|---|---|---|---:|
| A (MVP) | M5+ from 1900-01-01 | One calendar year per chunk | about 107,000 |
| B (after storage measurement) | M4.5 to M5.0 from 1973-01-01 | One calendar year per chunk | about 205,000 more |

1. Call `/count` for each year. A whole-world year is 365 × 64,800 ≈ 24 million day × square degrees. This is below the documented `count` limit of 100 million. That limit is not enforced yet (gap G3).
2. Get each year with `orderby=time-asc&limit=1000` and `offset` paging. The documentation puts no time-range limit on this request type.
3. Send requests in sequence, with 1 s or more between requests.
3. Store a checkpoint after each chunk. A failed chunk restarts from its checkpoint, not from 1900.
4. Record the covered date range and magnitude threshold. The UI shows them. The UI must not suggest that events below the threshold do not exist.

### 8.4 Storage and usage footprint

| Item | Estimate | Basis |
|---|---:|---|
| Phase A events, normalized | about 50 MB | 107,218 × 469 B per JSON record. Typed columns are probably smaller. |
| Indexes, `event_alias` and `source_record` rows | **Not measured** | 728 of 1,112 Japan M5+ events have more than one id. Measure in Milestone 1. |
| Phase A raw payload | 0 MB in the database | Store a reproducible reference (FDSN query and event id) for backfill records. |
| Revisions with raw feature | about 20 MB per year | about 70 changed events per day × 743 B |
| Sync runs | about 7 MB | 816 runs per day, keep 30 days |
| JMA records | less than 5 MB per year | about 70 messages per week, parsed fields only |
| **Total, first year** | **about 82 MB measured basis, plus the unmeasured overhead** | Supabase Free limit is 500 MB. The overhead can be 3 times the data before the limit is near. |
| USGS requests | about 910 per day, plus FDSN pages and lookups | 720 + 96 feed requests (live and backstop), 96 FDSN reconciliation requests |
| JMA download | less than 35 MB per day | JMA block limit is 10 GB per day |

Phase B adds about 205,000 events, about 96 MB as JSON records (294,569 − 89,739 = 204,830 × 469 B). Measure Phase A first. Then decide.

### 8.5 Field authority

| Field | Authority | Note |
|---|---|---|
| Origin time, latitude, longitude, depth | USGS | JMA origin time has minute precision only. |
| Preferred magnitude and type | USGS | Show the JMA Mj beside it, with its own label. Never average. |
| Place text | USGS | |
| Review status | USGS `status` | |
| Tsunami flag | USGS `tsunami` | Show as a flag with a link to the competent authority. It is not a warning. |
| Shindo (maximum and by area) | JMA | A text class ("1" to "7", "5-", "5+", "6-", "6+"). It has its own legend. It never sets marker size or color. |
| JMA Mj, JMA hypocenter | JMA | Shown only in the event detail, in the JMA block. |

## 9. Data dictionary (logical model)

The full dictionary goes in `docs/DATA_DICTIONARY.md` in Milestone 1. This is the minimum.

| Entity | Key | Fields |
|---|---|---|
| `event` | internal id | origin_time_utc, lat, lon, depth_km (nullable), mag (nullable), mag_type, place, status, tsunami, significance (nullable), first_seen_at, last_seen_at, source_updated_at, deleted |
| `source_record` | (provider, provider_event_id) | provider_url, raw payload or reproducible reference, source origin time, source updated time, source mag and type, source coordinates and depth, source status, ingested_at |
| `event_alias` | (provider, alias_id) | event id. One row for each id in USGS `ids`. |
| `event_source_link` | (event id, source record id) | match_method, match_rule_version, dt_s, distance_km, match_status |
| `revision` | id | event id, source record id, changed fields (old and new values), source updated time, recorded_at |
| `sync_run` | id | provider, job, started_at, finished_at, status, query, fetched, created, updated, ignored, cursor, error, next_retry_at |

Units: UTC timestamps, WGS84 decimal degrees, depth in km, positive down. A missing value is NULL, never 0.

### 9.1 Field mapping

USGS GeoJSON (`properties` and `geometry`):

| Provider field | Model field | Transformation |
|---|---|---|
| `id` | `source_record.provider_event_id` | Current preferred id. It can change. |
| `ids` | `event_alias.alias_id` | Split on commas. Remove empty items. One row for each id. |
| `time` | `origin_time_utc` | Milliseconds since epoch, UTC. |
| `updated` | `source_updated_at` | Milliseconds since epoch, UTC. Change cursor. |
| `geometry.coordinates[0]`, `[1]`, `[2]` | `lon`, `lat`, `depth_km` | GeoJSON order is longitude, latitude, depth. |
| `mag`, `magType` | `mag`, `mag_type` | NULL stays NULL. |
| `place` | `place` | Text. |
| `status` | `status` | `automatic`, `reviewed` or `deleted`. `deleted` sets `deleted = true`. |
| `tsunami` | `tsunami` | 1 or 0. A flag only. |
| `sig` | `significance` | Number. Use only as USGS defines it. |
| `net`, `sources` | `source_record` provenance | Text. |
| `url` | `provider_url` | Text. |

JMA VXSE52, VXSE53 and VXSE61:

| Provider element | Model field | Transformation |
|---|---|---|
| `Body/Earthquake/OriginTime` | JMA `origin_time_utc` | JST to UTC. Minute precision. |
| `Head/EventID` | `provider_event_id` (with `Control/Title`) | Not a time. Do not parse it as a time. |
| `Head/ReportDateTime` | `source_updated_at` | Official issue time. JST to UTC. |
| `Head/InfoType`, `Head/Serial` | `source_status`, `serial` | 発表, 訂正 or 取消. Do not order by `Serial`. |
| `jmx_eb:Coordinate` | `lat`, `lon`, `depth_km` | ISO 6709 text. `description="震源要素不明"` means no coordinates. |
| `jmx_eb:Magnitude` (`type="Mj"`) | JMA `mag`, `mag_type` | `NaN` means unknown or "over 8". Read `description` to tell them apart. Store NULL with a flag. |
| `Body/Intensity/Observation/MaxInt` | `jma_max_intensity` | Text class. Never a number on the magnitude scale. |

`audit/usgs.md` section 4.1 and `audit/jma.md` section 2.3 give the provider definitions.

### 9.2 Cross-agency reconciliation (USGS and JMA)

No USGS field contains the JMA EventID. Thus TerraPulse matches on time and distance. Rule version 1:

1. Do not match a JMA record without coordinates.
2. Select USGS events with origin time from JMA time − 60 s to JMA time + 120 s.
3. Keep candidates at 50 km or less from the JMA epicenter.
4. If exactly one candidate remains, link the records.
5. If two or more candidates remain, or the depth difference is more than 100 km, mark the record "ambiguous". Do not link it.
6. If no candidate remains, keep the JMA record unmatched.
7. Run the rule again when one of the records changes.
8. Never merge, average or replace values. Keep both source records.

Evidence: 6 accepted pairs had time differences from −18.5 s to +45.6 s and distances from 7 km to 21 km. One candidate at 107 km was rejected. Most JMA records are small events with no USGS record. They stay unmatched, and this is correct. See gap G4.

## 10. Known gaps and limits

| Id | Gap | Effect | Action |
|---|---|---|---|
| G1 | The USGS feed lifecycle policy page returns 404. | Unknown notice period before a feed change. | A person checks with USGS before launch. Monitor the feed schema in each run. |
| G2 | www.usgs.gov blocked automated requests. The public-domain statement and the credit text were not read directly. | The licence is probable but not verified. | A person reads the USGS copyright page before launch. |
| G3 | The FDSN docs say time and area limits are "not enforced yet". | Future queries can fail. | Keep chunks small. Treat HTTP 400 as a signal to split the chunk. |
| G4 | The JMA matching rule rests on 6 pairs. | Thresholds can be wrong. | Run the rule on several weeks of data in Milestone 3 before the UI shows matches. |
| G5 | No live JMA correction, cancellation or VXSE61 message was seen. | Parser paths are not tested with real data. | Use specification samples in tests. Watch for real messages. |
| G6 | A USGS merge can show two markers for some minutes. | Short-lived duplicate markers. | The 2-minute cycle with alias resolution removes them in the next run. |
| G7 | USGS publishes no completeness table by region and decade. | Old data can look like low activity. | The UI shows the covered threshold and date range. |
| G8 | Vercel Schedules is Beta. QStash Free has no service guarantee. | The update loop can stop. | Keep two schedulers. Show data age in the UI. |
| G9 | A Hobby overrun pauses all deployments (HTTP 503) for about 30 days. It does not resume by itself. | The whole site stops. | Set usage alerts. Cache read API responses. Measure Active CPU in Milestone 1. |
| G10 | The Supabase docs do not define "activity" for the 1-week pause. PostGIS on the Free plan is implied but not stated. | Possible pause. Possible missing geo index. | Check both in Milestone 1. |

## 11. Sign-off checklist

- [x] Global and Japan coverage, with historical depth (section 3).
- [x] Update method, cadence, validators and failure handling for each source (section 4).
- [x] Revision, merge and deletion behavior, with tests (sections 5 and 7).
- [x] Rights and attribution (section 6). Gap G2 is open.
- [x] Proof of concept with sample responses (section 7, `docs/audit/samples/`).
- [x] Sync design, freshness target, backfill and footprint (section 8).
- [x] Field authority, minimum data dictionary and field mapping (sections 8.5, 9 and 9.1).
- [x] Primary documentation links and sample queries (section 2.1).
- [ ] Owner sign-off: merge this pull request.

After sign-off, the next deliverable is `docs/ARCHITECTURE_DECISION.md`. Vercel is a fixed decision. That document compares the database and scheduler options and chooses the frontend stack.
