# USGS ComCat audit: real-time GeoJSON feeds and FDSN Event Web Service

Scope: USGS ComCat only. Other files cover JMA, ISC, GeoNet, EMSC and Vercel.

Test date: 2026-11-30. All tests ran between 06:11:55Z and 06:28:13Z (UTC).

Method: sequential read-only GET requests with curl and Node 26 `fetch`. The gap between requests was 1 s or more.

Samples: `docs/audit/samples/usgs/`. Each FeatureCollection sample has 5 features or fewer. Detail samples keep 3 products per type or fewer.

Proof of concept: `poc/usgs/`.

Terms in this file:

- **Feed**: a USGS real-time GeoJSON summary file, for example `4.5_day.geojson`.
- **FDSN service**: `https://earthquake.usgs.gov/fdsnws/event/1/`.
- **Event**: one ComCat event, with one preferred `id`.
- **Alias id**: any id in the `ids` list of an event.

---

## 1. Real-time feeds

### 1.1 Feed URLs and cadence

Source: https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php (fetched 2026-11-30T06:11:55Z).

The page lists 4 windows: past hour, past day, past 7 days and past 30 days. The page says "Updated every minute" for each window. Each window has 5 levels: significant, M4.5+, M2.5+, M1.0+ and all.

Pattern: `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/{level}_{window}.geojson`

Live results (GET, 2026-11-30T06:12:35Z to 06:12:51Z):

| Feed | Count | Body (uncompressed) | Body (gzip) | `cache-control` | `last-modified` |
|---|---|---|---|---|---|
| significant_hour | 0 | 259 B | 212 B | public, max-age=60 | 06:12:30 GMT |
| significant_day | 1 | 1,095 B | 604 B | public, max-age=60 | 06:12:37 GMT |
| significant_week | 8 | 6,834 B | 1,621 B | public, max-age=60 | 06:11:55 GMT |
| significant_month | 17 | 13,840 B | 2,791 B | public, max-age=60 | 06:12:10 GMT |
| 4.5_hour | 3 | 2,482 B | 819 B | public, max-age=60 | 06:12:05 GMT |
| 4.5_day | 21 | 15,455 B | 2,576 B | public, max-age=60 | 06:12:03 GMT |
| 4.5_week | 91 | 64,870 B | 8,810 B | public, max-age=60 | 06:12:04 GMT |
| 4.5_month | 480 | 336,685 B | 41,889 B | public, max-age=60 | 06:12:01 GMT |
| 2.5_hour | 5 | 3,908 B | 1,005 B | public, max-age=60 | 06:12:35 GMT |
| 2.5_day | 58 | 42,101 B | 6,171 B | public, max-age=60 | 06:12:25 GMT |
| 2.5_week | 402 | 288,162 B | 38,084 B | public, max-age=60 | 06:12:50 GMT |
| 2.5_month | 1,778 | 1,260,392 B | 163,923 B | public, max-age=60 | 06:12:37 GMT |

All 12 feeds sent `access-control-allow-origin: *` and `content-encoding: gzip`. CloudFront serves the feeds (`x-cache: Hit from cloudfront`). The feed metadata reports `"api":"2.8.2"`.

The 30-day window is a rolling window by origin time. At 06:12Z the oldest event in `4.5_month` had origin time 2026-10-31T09:09:53Z.

Sample: `samples/usgs/feed_4.5_day.json`, `feed_4.5_week.json`, `feed_significant_month.json`, `feed_4.5_day_headers.txt`.

### 1.2 Cache validators and conditional requests

The feeds send `Last-Modified`. The feeds do not send `ETag`.

Test 1 (2026-11-30T06:12:59Z):

```
GET /earthquakes/feed/v1.0/summary/4.5_day.geojson
If-Modified-Since: Mon, 30 Nov 2026 06:12:03 GMT
-> HTTP/2 304, x-cache: Hit from cloudfront, age: 57
```

Test 2 (2026-11-30T06:13:01Z): `If-None-Match: "abc"` returned HTTP 200. The server sends no ETag, so `If-None-Match` has no use.

Test 3: a poll every 20 s for 4 min (06:13:12Z to 06:17:17Z), with `If-Modified-Since` set to the last `Last-Modified`:

```
06:13:12Z  no IMS                       -> 200  LM 06:13:03  features md5 a128b3e778
06:13:32Z  IMS 06:13:03                 -> 304
06:13:53Z  IMS 06:13:03                 -> 304
06:14:13Z  IMS 06:13:03                 -> 200  LM 06:14:03  features md5 cd84b756c7
06:14:33Z  IMS 06:14:03                 -> 304
06:14:54Z  IMS 06:14:03                 -> 304
06:15:14Z  IMS 06:14:03                 -> 200  LM 06:15:03  features md5 cd84b756c7  (no change in features)
06:15:35Z  IMS 06:15:03                 -> 304
06:15:55Z  IMS 06:15:03                 -> 304
06:16:15Z  IMS 06:15:03                 -> 200  LM 06:16:03  features md5 2f2df7e620
06:16:36Z  IMS 06:16:03                 -> 304
06:16:56Z  IMS 06:16:03                 -> 304
06:17:17Z  IMS 06:16:03                 -> 200  LM 06:17:04  features md5 2f2df7e620  (no change in features)
```

Findings:

- USGS generates the feed again every 60 s. `Last-Modified` moves every 60 s.
- `If-Modified-Since` gives 304 only inside one 60 s cycle.
- Each new cycle gives 200, also when the features did not change. 2 of 4 new cycles had identical features.
- TerraPulse must hash the features to detect "no change". `Last-Modified` alone is not sufficient.

### 1.3 Feed lifecycle and deprecation policy

The feed pages link "Feed Lifecycle Policy" to `https://earthquake.usgs.gov/earthquakes/feed/policy.php`. This URL returned HTTP 404 at 2026-11-30T06:12:00Z. Two other probable URLs also returned 404 (06:12:12Z, 06:12:13Z).

The change log (https://earthquake.usgs.gov/earthquakes/feed/v1.0/changelog.php, 06:12:02Z) has its last entry at v1.0.18, 2015-01-20. The change log refers newer release notes to an "earthquake-event-ws GitLab Releases Page". This audit did not fetch that page.

Result: this audit could not read the current lifecycle policy. Section 7 lists this as a gap.

---

## 2. FDSN Event Web Service

Source: https://earthquake.usgs.gov/fdsnws/event/1/ (fetched 2026-11-30T06:12:21Z). `GET /version` returned `2.8.4` at 06:13:21Z.

### 2.1 Usage guidance

The documentation page says: "automated applications should use Real-time GeoJSON Feeds for displaying earthquake information whenever possible".

The page has a "Time and area limits" table. The page says: "The limits below are being evaluated and are not enforced yet". The table:

| Request | Limit (not enforced yet) |
|---|---|
| `orderby=time` or `time-asc`, with `limit` ≤ 1,000 | No limit on time range |
| No limit (or larger), whole world | 731 days |
| No limit (or larger), radius or rectangle | 1,830 days |
| `orderby=magnitude` or `magnitude-asc`, radius or rectangle | 3,660 days |
| `count` method, and requests with no limit | days × square degrees ≤ 100,000,000 (whole world = 64,800 sq deg) |

The page gives no request-rate limit. This audit found no published rate limit.

### 2.2 Useful parameters (from the documentation page)

| Parameter | Use for TerraPulse | Note |
|---|---|---|
| `starttime`, `endtime` | Time slices | ISO 8601. UTC if no zone. Default `starttime` is now minus 30 days. |
| `updatedafter` | Incremental sync | Still filtered by `starttime`. See 4.5. |
| `minmagnitude`, `maxmagnitude` | Magnitude threshold | |
| `minlatitude`, `maxlatitude`, `minlongitude`, `maxlongitude` | Region boxes | Longitude range is [-360, 360]. A box can cross the date line. |
| `orderby` | `time`, `time-asc`, `magnitude`, `magnitude-asc` | |
| `limit` | Page size | Range [1, 20000]. |
| `offset` | Paging | Starts at 1. |
| `eventid` | One event, all origins and magnitudes | Accepts an alias id. |
| `includedeleted` | `true` or `only` | GeoJSON and CSV only. |
| `includesuperseded` | All product versions | Only with `eventid`. |
| `eventtype` | `earthquake` | Removes non-earthquake events. |
| `jsonerror` | JSON error body | See 2.3. |
| `nodata` | 204 or 404 | See 2.3. |
| `format=geojson` | Output | Default format is QuakeML. |

### 2.3 Result limit and over-limit behavior

The maximum is 20,000 events for one query.

Test (2026-11-30T06:13:22Z to 06:13:29Z):

```
GET /fdsnws/event/1/count?starttime=2024-01-01&endtime=2024-03-01
-> 200  "27515"

GET /fdsnws/event/1/query?format=geojson&starttime=2024-01-01&endtime=2024-03-01
-> HTTP 400, content-type text/plain
Error 400: Bad Request

27515 matching events exceeds search limit of 20000. Modify the search to match fewer events.
...

GET /fdsnws/event/1/query?format=geojson&starttime=2024-01-01&endtime=2024-03-01&jsonerror=true
-> HTTP 200 (not 400)
{"type":"FeatureCollection","metadata":{"status":400,...,"count":0,
 "error":"27515 matching events exceeds search limit of 20000. Modify the search to match fewer events."},"features":[]}

GET /fdsnws/event/1/query?format=geojson&starttime=2024-01-01&endtime=2024-01-02&limit=20001
-> HTTP 400  Bad limit value "20001". Valid values are 0 <= limit <= 20000
```

Findings:

- An over-limit query fails completely. The service does not truncate the result.
- With `jsonerror=true`, the HTTP status is 200. The real status is in `metadata.status`. The ingest code must check `metadata.status`.
- A query with `limit` set does not fail when more events match. The service returns one page.

Paging test (06:13:42Z to 06:13:45Z), `orderby=time-asc` on the 27,515-event window:

```
limit=6            -> tx2024aaaa, pr71435948, ak0241nm7x6, nc73983571, nc73983576, nn00871774
limit=3&offset=4   -> nc73983571, nc73983576, nn00871774
```

`limit` plus `offset` gives stable pages. When `limit` is set, `metadata` has `limit` and `offset` and no `count`.

Empty result (06:13:46Z): a GeoJSON query with 0 matches returned HTTP 200 and `"features":[]`. `nodata=404` did not change this for GeoJSON (06:13:48Z).

FDSN response headers (06:28:13Z): `cache-control: public, max-age=60`, `last-modified` = request time, `access-control-allow-origin: *`, no ETag. CloudFront caches FDSN responses. Two identical queries 3 s apart returned the same `metadata.generated` (06:13:42Z and 06:13:45Z).

Server error (2026-11-30T06:18:58Z): a query with no `endtime` and `orderby=time-asc` over all history failed:

```
GET /fdsnws/event/1/query?format=geojson&starttime=1500-01-01&orderby=time-asc&limit=3
-> HTTP 503
Error 503: Service Unavailable
SQLSTATE[HY000]: General error: 1114 The table '/rdsdbdata/tmp/#sql..._3870' is full
```

The same query with `endtime=1800-01-01` returned 200 in 0.65 s (06:19:06Z). Bounded time slices are safer.

Samples: `fdsn_error_over_limit_400.txt`, `fdsn_error_over_limit_jsonerror.json`.

### 2.4 Counts for chunk sizes

All counts use `/count` with `eventtype=earthquake`. `minmagnitude` is the threshold. Test window: 2026-11-30T06:14:07Z to 06:14:59Z.

Global count per calendar year:

| Year | M4.5+ | M5+ | M6+ |
|---|---|---|---|
| 1975 | 3,313 | 1,552 | 106 |
| 2000 | 5,010 | 1,494 | 160 |
| 2010 | 7,214 | | |
| 2011 | 9,584 | 2,701 | 207 |
| 2012 | 7,188 | | |
| 2013 | 7,209 | | |
| 2024 | 6,397 | 1,507 | 99 |
| 2025 | 8,559 | 2,129 | 145 |

2024 M4.5+ without `eventtype` also gave 6,397. The highest month tested, 2011-03, had 2,401 M4.5+ events (06:27:42Z).

Totals (`starttime` only, `endtime` = now):

| Query | Count |
|---|---|
| since 1900, M4.5+ | 312,946 |
| since 1900, M5+ | 107,218 |
| since 1900, M6+ | 14,493 |
| since 1900, M7+ | 1,621 |
| since 1900, M8+ | 100 |
| since 1973, M4.5+ | 294,569 (06:27:20Z) |
| since 1973, M5+ | 89,739 (06:27:31Z) |

The count for "since 1900, M4.5+" took 11 s. The other counts took 0.4 s to 4.2 s.

### 2.5 Size and storage estimates

Measured sizes:

- GeoJSON summary feature: 743 B per feature, uncompressed. Source: Japan M5+ 10-year query, 1,112 features, 828,204 B.
- Gzip transfer of the same query: 139,330 B. This is 17 % of the uncompressed size.
- Normalized POC record as JSON: 469 B per event (`poc/usgs/data/store.json`).

Estimates (count × measured size):

| Scope | Events | Raw GeoJSON | Gzip transfer | Normalized JSON |
|---|---|---|---|---|
| M4.5+ since 1973 | 294,569 | ~219 MB | ~37 MB | ~138 MB |
| M5+ since 1973 | 89,739 | ~67 MB | ~11 MB | ~42 MB |
| M5+ since 1900 | 107,218 | ~80 MB | ~13 MB | ~50 MB |
| M6+ since 1900 | 14,493 | ~11 MB | ~2 MB | ~7 MB |

A database row with typed columns is probably smaller than the JSON record. This audit did not measure a database.

---

## 3. Coverage

### 3.1 Ring of Fire regions, M5+, last 10 years

Query: `/count?starttime=2016-11-30&endtime=2026-11-30&minmagnitude=5&eventtype=earthquake&<box>`. Test window: 2026-11-30T06:17:06Z to 06:17:28Z. The boxes are rough audit boxes. They are not official region boundaries. Some boxes overlap (for example, Japan and Kuril-Kamchatka near Hokkaido).

| Region | Box (lat, lon) | M5+ count |
|---|---|---|
| Japan | 24..46, 122..150 | 1,112 |
| Kuril-Kamchatka | 43..62, 145..170 | 955 |
| Aleutians/Alaska | 50..66, 165..230 | 558 |
| Cascadia/California | 32..50, -130..-114 | 129 |
| Mexico/Central America | 7..23, -110..-77 | 622 |
| Andes (west South America) | -56..12, -82..-64 | 1,022 |
| Indonesia | -11..6, 94..141 | 2,197 |
| Philippines | 4..21, 116..128 | 908 |
| Tonga-Kermadec | -37..-14, 178..188 | 2,213 |
| New Zealand | -48..-34, 165..179 | 91 |
| Global | none | 17,913 |

Date-line test (06:17:39Z): the Aleutians box with longitude 180..230 returned 446. The same box with longitude -180..-130 also returned 446. Boxes past 180° work as the documentation says.

Kuril-Kamchatka has a high count because of one sequence. The box had 512 M5+ events in 2025 and 32 in 2024 (06:22:14Z). The largest event is `us6000qw60`, M8.8 mww, 2025-07-29T23:24:52Z, "2025 Kamchatka Peninsula, Russia Earthquake".

### 3.2 Japan: contributing networks

Query (06:17:44Z): Japan box, M5+, 2016-11-30 to 2026-11-30, `orderby=time-asc`. Result: 1,112 features.

| Field | Values |
|---|---|
| `net` | us: 1,112 |
| `magType` | mww: 814, mb: 288, mwr: 7, mwb: 3 |
| `status` | reviewed: 1,112 |
| `sources` (any position) | us: 1,113, usauto: 407, iscgem: 362, pt: 139, at: 102, ak: 3 |
| more than one id | 728 of 1,112 |

USGS NEIC (`us`) is the preferred network for every Japan M5+ event in this window. No JMA network code appears in `sources`. JMA data is not a direct contributor to these ComCat records.

Japan box, M7+, since 1900 (06:22:12Z): 186 events.

| Field | Values |
|---|---|
| `net` | iscgem: 101, us: 60, iscgemsup: 11, cent: 9, official: 5 |
| `magType` | mw: 128, mww: 17, mwc: 14, ms: 11, mB: 7, mwb: 5, mj: 3, mb: 1 |
| events per 20 years | 1900: 36, 1920: 33, 1940: 25, 1960: 38, 1980: 20, 2000: 26, 2020: 8 |
| first event | `cent19000511172300000`, 1900-05-11T17:23:00Z, M7, "Northern Honshu, Japan" |

Sample: `samples/usgs/fdsn_japan_m5_2016-2026.json`.

### 3.3 Historical depth and completeness

Global count per decade (`eventtype=earthquake`, 06:15:04Z to 06:16:50Z):

| Decade | M4.5+ | M5+ | M6+ | M7+ |
|---|---|---|---|---|
| 1900s | 463 | 439 | 350 | 148 |
| 1910s | 986 | 953 | 684 | 132 |
| 1920s | 1,914 | 1,880 | 966 | 107 |
| 1930s | 2,787 | 2,589 | 1,073 | 115 |
| 1940s | 1,694 | 1,585 | 964 | 119 |
| 1950s | 3,153 | 2,854 | 1,300 | 88 |
| 1960s | 4,915 | 4,756 | 1,267 | 126 |
| 1970s | 25,594 | 13,400 | 1,093 | 121 |
| 1980s | 39,476 | 15,800 | 1,257 | 110 |
| 1990s | 43,102 | 14,627 | 1,530 | 154 |
| 2000s | 60,558 | 17,234 | 1,585 | 143 |
| 2010s | 75,210 | 18,411 | 1,493 | 160 |
| 2020s (to 2026-11-30) | 53,094 | 12,690 | 931 | 98 |

Observations from the counts (not a USGS statement):

- M7+ counts are stable (88 to 160 per decade) from the 1900s on.
- M6+ counts are lower before the 1920s.
- M5+ and M4.5+ counts increase sharply in the 1970s. The catalog availability page gives the PDE (`us`) start as 1973-01-01.
- Before 1973, the M4.5 to M5 band is almost empty. The UI must not show this as low seismicity.

USGS documentation found:

- https://earthquake.usgs.gov/data/catalog/availability.php (06:21:51Z) gives catalog date ranges. Examples: ISCGEM 1900-07-29 to 2010-02-27. ISCGEMSUP 1904-06-25 to 1972-12-28. US (PDE) start 1973-01-01. OFFICIAL start 1638-06-11.
- The same page gives end dates in 2020 for `us`, `at`, `pt` and `ak`. Live 2026 events exist for these networks. The page is out of date.
- This audit found no USGS page that gives a magnitude of completeness per decade.

Earliest events (06:18:16Z, `starttime=1800-01-01&minmagnitude=7&orderby=time-asc&limit=5`): the first M7+ events are the 1811-1812 New Madrid events (`official18111216081500000`, M7.5, 1811-12-16). These events have `depth` = null. The earliest event in the catalog is `ushis15680101000000000`, 1568-01-01, M4.9 (06:19:06Z).

### 3.4 Large historical events

| Event | Query (06:18:11Z to 06:18:14Z) | Preferred `id` | Time (UTC) | Mag | `net` | `ids` |
|---|---|---|---|---|---|---|
| 2011 Tōhoku | `starttime=2011-03-11&endtime=2011-03-12&minmagnitude=8.5` | `official20110311054624120_30` | 2011-03-11T05:46:24.120Z | 9.1 mww | official | usc0001xgp, official20110311054624120_30, usp000hvnu, choy20110311054623, duputel201103110546a, atlas20110311054624, iscgem16461282 |
| 2004 Sumatra-Andaman | `starttime=2004-12-26&endtime=2004-12-27&minmagnitude=8.5` | `official20041226005853450_30` | 2004-12-26T00:58:53.450Z | 9.1 mw | official | official..., duputel122604a, us2004slav, choy20041226005853, gcmtm122604a, usp000dbed, gcmt20041226005850, atlas..., iscgem7453151 |
| 1960 Chile (Valdivia) | `starttime=1960-05-22&endtime=1960-05-23&minmagnitude=8.5` | `official19600522191120_30` | 1960-05-22T19:11:20.000Z | 9.5 mw | official | iscgem879136, official19600522191120_30, atlas19600522191117 |

Notes:

- The 1960 Chile event has `status` = `automatic`. Do not use `status` as a quality flag for historical events.
- The `updated` value of Tōhoku is 2026-11-10T19:11:15Z. Old events still change.
- `GET /query?eventid=usp000hvnu&format=geojson` (06:20:06Z) returned the event with id `official20110311054624120_30`. An alias id finds the preferred event.

Samples: `fdsn_tohoku_2011.json`, `fdsn_sumatra_2004.json`, `fdsn_chile_1960.json`, `fdsn_earliest_m7.json`.

---

## 4. Revisions and identity

### 4.1 Field meanings

Source: https://earthquake.usgs.gov/data/comcat/data-eventterms.php (fetched 06:12:25Z).

| Field | USGS description (short) | TerraPulse use |
|---|---|---|
| `id` | "the current preferred id for the event, and may change over time" | Not a stable key. |
| `ids` | "comma-separated list of event ids that are associated to an event" | Alias set. Use for identity. |
| `sources` | "comma-separated list of network contributors" | Provenance only. |
| `net` | "the network considered to be the preferred source of information for this event" | Provenance. |
| `code` | id code "assigned by - and unique from - the corresponding source" | `id` = `net` + `code`. |
| `updated` | "Time when the event was most recently updated" (ms since epoch) | Change cursor. |
| `status` | "automatic", "reviewed", "deleted" | Review state and deletion. |
| `types` | "comma-separated list of product types associated to this event" | Optional. |
| `time` | origin time, ms since epoch, UTC, no leap seconds | Origin time. |
| `tsunami` | "1" for large events in oceanic regions | See 5. |

### 4.2 Case (a): event with more than one network id

Live 4.5_week feed (06:12:44Z): 13 of 91 events have more than one id. Example: `us6000uef8`, `ids=,us6000uef8,aka2026xrlxje,`, `sources=,us,ak,`.

Live merge observed during this audit:

| Time of GET | Result |
|---|---|
| 06:19:27Z | Two events. `attpauwe`: net `at`, automatic, M5.5 mb, 05:21:50Z. `aka2026xrmanq`: net `ak`, reviewed, M4.8 ml, 05:22:04Z. |
| 06:24:07Z (feed generation time) | The 4.5_day feed still had both events. |
| 06:24:53Z | One event. `us6000uefc`: net `us`, reviewed, M5.3 mb, 05:21:59Z, `ids=,attpauwe,aka2026xrmanq,us6000uefc,`. |
| 06:25:05Z | `eventid=attpauwe` returned `us6000uefc`. |
| 06:27:03Z (POC run) | The 4.5_day feed (Last-Modified 06:26:28 GMT) had 20 features. `us6000uefc` replaced the two old events. |

The two old ids left the feed. USGS did not delete them. USGS merged them into a new preferred id. During 5 minutes, one physical earthquake had two map markers.

Fixtures: `poc/usgs/fixtures/fdsn_aleutian_t1_before_merge.json`, `fdsn_aleutian_t2_after_merge.json`, `feed_4.5_day_t0.json`, `detail_attpauwe_after_merge.json`.

### 4.3 Case (b): `updated` much later than `time`

From the 4.5_month feed (06:12:45Z):

```
us7000tx5y  time 2026-10-31T15:51:52Z  updated 2026-11-26T22:54:34Z  (26.3 days)  M4.6 mb  reviewed
us7000tujf  time 2026-10-31T15:50:18Z  updated 2026-11-26T21:57:58Z  (26.3 days)  M5.2 mww reviewed
```

Revision history of `us6000qw60` (Kamchatka M8.8), from `eventid=us6000qw60&includesuperseded=true` (06:22:26Z, 1.85 MB uncompressed):

| Origin product | Update time | Mag | Depth km |
|---|---|---|---|
| pt:pt25210002 | 2025-07-29T23:34:08Z | 8 Mi | 73.9 |
| at:at00t06p1k | 2025-07-29T23:36:06Z | 8 Mi | 74 |
| us:us6000qw60 | 2025-07-29T23:43:56Z | 8.0 mww | 19.263 |
| us:us6000qw60 | 2025-07-30T00:22:51Z | 8.7 mww | 18.198 |
| us:us6000qw60 | 2025-07-30T01:32:38Z | 8.8 mww | 20.687 |
| us:us6000qw60 | 2025-07-31T02:58:05Z | 8.8 mww | 35 |
| us:us6000qw60 (8 more versions) | to 2025-10-11T20:57:35Z | 8.8 mww | 35 |

The first magnitude was 0.8 units too low. The preferred origin has `preferredWeight` 158. The `pt` and `at` origins have weight 6. The summary `updated` value is 2026-10-12T15:59:55Z, 15 months after the event.

Sample: `samples/usgs/fdsn_us6000qw60_origin_revisions_extract.json`.

`updated` also changes when no location or magnitude field changes. In the poll test (1.2), `aka2026xrmanq` had `updated` 06:10:49Z, then 06:13:05Z, then 06:15:22Z. Only `mmi` changed (4.205, 4.197, 4.205). A ShakeMap product update causes this.

### 4.4 Case (c): deleted events

Test 1 (06:19:37Z): `query?format=geojson&starttime=2026-11-23&includedeleted=only` returned 38 events. All had `status` = `deleted`. Networks: ak 17, ci 13, nn 5, nc 1, hv 1, av 1.

Deleted record shape:

```json
{"properties":{"mag":1.16,"place":null,"time":1795963947310,"updated":1795967684360,"status":"deleted",
 "magType":null,"types":",nearby-cities,","ids":",ci41582736,", ...},"id":"ci41582736"}
```

Test 2 (06:19:45Z): `starttime=2025-11-30&minmagnitude=4.5&includedeleted=only` returned 20 events: ak 8, us 8, pt 2, at 1, ew 1. Example: `pt26297050`, M7, 2026-10-24T02:09Z, 28.0N 139.9E, depth 473 km (Bonin region, Japan). USGS deleted it on 2026-10-26T15:04:31Z. No live M5+ event exists from 02:00Z to 02:30Z on that day (06:20:01Z). This was a false M7 near Japan.

Deletion representation:

| Request | Result |
|---|---|
| `eventid=pt26297050&format=geojson` (06:20:03Z) | HTTP 409. Body: "The requested event has been deleted. To see information for deleted events, perform a search and use the "includedeleted" option." |
| `eventid=pt26297050&format=geojson&includedeleted=true` (06:20:05Z) | HTTP 200. `status` = `deleted`. Origin product status = `DELETE`. |
| Search without `includedeleted` | Deleted events are absent. |
| `count` with `includedeleted` (06:19:48Z) | HTTP 400: "Cannot use includedeleted parameter unless format is geojson or csv." |
| Feeds | `2.5_month` and `4.5_month` had no `deleted` status. A deleted M4.7 (`aka2026wwoadh`, 2026-11-18) was absent from `4.5_month`. |

A deleted record keeps `mag`, `time` and coordinates. `magType` and `place` become null. `minmagnitude` filters still find deleted events.

Samples: `fdsn_includedeleted_only_7d.json`, `fdsn_includedeleted_only_m4.5_365d.json`, `fdsn_detail_deleted_pt26297050.json`, `fdsn_error_409_deleted_event.txt`.

### 4.5 Case (d): `includesuperseded`

Test (06:20:16Z to 06:20:19Z), event `us6000uef8`:

| Request | Bytes (gzip) | Origin products | ShakeMap products |
|---|---|---|---|
| `eventid=us6000uef8&format=geojson` | 11,892 | 2 (us M5.0, ak M5.5) | 2 |
| same + `includesuperseded=true` | 28,757 | 3 (adds older ak M5.5) | 7 (adds 5 older ak versions) |
| `includesuperseded=true` without `eventid` | HTTP 400 | "Cannot use includesuperseded parameter without eventid parameter." | |

`includesuperseded` returns old versions of each product in `properties.products`. The summary fields stay the same. The ak origin is M5.5, but the preferred magnitude is us M5.0.

Samples: `fdsn_detail_us6000uef8.json`, `fdsn_detail_us6000uef8_includesuperseded.json`, `fdsn_error_400_includesuperseded_without_eventid.txt`.

### 4.6 Is `updatedafter` reliable for incremental sync?

Test 1 (06:20:31Z and 06:20:33Z):

```
A: query?format=geojson&starttime=2026-11-16&minmagnitude=4.5&includedeleted=true                         -> 207 events
B: same + &updatedafter=2026-11-30T03:20:30                                                                -> 20 events
Local filter on A (updated > 03:20:30Z)                                                                    -> 20 events
missing = [], extra = []
```

`updatedafter` matched the summary `updated` field exactly. The 20 events had origin times from 2026-11-18 to 2026-11-30.

Test 2 (06:20:44Z): `starttime=1900-01-01&minmagnitude=4.5&updatedafter=2026-11-23T00:00:00&includedeleted=true&orderby=time-asc` returned 573 events in 1.1 s (77,758 B gzip). 94 of them have origin times before 2026. Examples: events from 1964, 1965 and 1966 near Yellowstone. An incremental sync must use an early `starttime`. The default `starttime` (now minus 30 days) hides changes to older events.

Test 3 (06:20:48Z): `count?starttime=1900-01-01&minmagnitude=4.5&updatedafter=2026-10-31T00:00:00` returned 2,103 in 0.52 s. This is about 70 changed M4.5+ events per day.

Test 4 (06:20:56Z and 06:20:58Z): `starttime=2026-10-20&endtime=2026-10-28&minmagnitude=6.9&updatedafter=2026-10-26T00:00:00`:

- With `includedeleted=true`: `pt26298050` (deleted), `pt26297050` (deleted), `us6000u43g` (reviewed).
- Without `includedeleted`: `us6000u43g` only.

`updatedafter` plus `includedeleted=true` returns deletions.

Limits of this test:

- A merge removes old ids. The `updatedafter` result contains only the new preferred event. The sync must read `ids` to remove the old markers. The POC does this.
- An event whose magnitude drops below `minmagnitude` leaves the result. Query with a margin below the display threshold.
- CloudFront caches FDSN responses for up to 60 s. Overlap each cursor by some minutes.

### 4.7 Does a rolling feed drop deleted events, or aged-out events?

A feed drops an event in 4 cases. The feed gives no signal to tell them apart.

| Reason | How to tell |
|---|---|
| Origin time is older than the window | Compare `time` with the window start. |
| USGS deleted the event | `eventid=<id>` returns HTTP 409. `includedeleted=true` shows `status: deleted`. |
| USGS merged the event | `eventid=<old id>` returns HTTP 200 with a different `id`. The new event lists the old id in `ids`. |
| Magnitude went below the feed threshold | `eventid=<id>` returns HTTP 200, same or new id, lower `mag`. |

The POC implements this check (`Store.missingFromWindow` and `Store.resolveMissing`).

---

## 5. Terms, licence, attribution, CORS

Direct fetch status:

| URL | Result |
|---|---|
| https://www.usgs.gov/policies-and-notices (linked as "Legal" on every feed page) | curl HTTP 403 at 06:21:33Z. WebFetch HTTP 504. |
| https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits | curl HTTP 403 at 06:23:17Z. WebFetch HTTP 504. |
| https://www.usgs.gov/information-policies-and-instructions/acknowledging-or-crediting-usgs | WebFetch timeout at 06:23:36Z. |

The www.usgs.gov server blocked automated requests from this environment. This audit did not try to get around the block.

A web search (06:23Z) returned these USGS pages. The search summary says that USGS treats its own data as U.S. public domain, with a request for credit, for example "Credit: U.S. Geological Survey". The summary says that third-party material on USGS sites can carry its own copyright. **This audit did not read these pages directly. A person must read and confirm them.**

Facts from pages that this audit fetched:

- Citation (https://earthquake.usgs.gov/data/catalog/references.php, 06:24:41Z): "U.S. Geological Survey, 2017, Advanced National Seismic System (ANSS) Comprehensive Catalog of Earthquake Events and Products", https://doi.org/10.5066/F7MS3QZH.
- Tsunami flag (event terms page, 06:12:25Z): "The existence or value of this flag does not indicate if a tsunami actually did or will exist." The page also says that USGS is not responsible for tsunami warnings and links to https://www.tsunami.gov/.
- Magnitude (event terms page): the reported magnitude is the best estimate "at the time that this page was created". Preliminary magnitudes are "superseded by improved estimates".
- Contributors: ComCat records combine many networks (`sources`). The preferred network differs per event.

CORS (observed):

- Feeds: `access-control-allow-origin: *`, `access-control-allow-methods: GET, OPTIONS`, `access-control-allow-headers: *`.
- FDSN service: `access-control-allow-origin: *`.

A browser can read both directly. The PRD still requires a server-side poller (PRD section 6).

---

## 6. Proof of concept

Files:

| File | Purpose |
|---|---|
| `poc/usgs/lib.mjs` | `normalize()`, `Store` (JSON file), `upsert()` with alias resolution, revision log, deletion, missing-event check |
| `poc/usgs/sync.mjs` | Live run: 1 feed GET with `If-Modified-Since` and 1 FDSN GET (Japan box, M4.5+, 7 days, `includedeleted=true`, `jsonerror=true`) |
| `poc/usgs/test.mjs` | Offline tests with fixtures |
| `poc/usgs/fixtures/` | Real responses from this audit, plus 2 derived files and 1 synthetic file (labelled in `_audit_note`) |
| `poc/usgs/data/` | Store and state that `sync.mjs` writes |

Normalized record: `source`, `source_event_id`, `alias_ids`, `origin_time_utc`, `lat`, `lon`, `depth_km`, `mag`, `mag_type`, `place`, `status`, `source_updated_at`, `url`. The store adds `first_seen_at` and `last_seen_at`.

Store key: `usgs-comcat:<preferred id>`. An alias map points every id in `ids` to that key.

Upsert rules:

1. Find stored events that share an id with the new record.
2. If a stored event under another key is newer or equal, ignore the record (`stale`). This stops an old snapshot from splitting a merged event.
3. Move older stored events under other keys into the new key (`merged`). Log one entry for each.
4. If the same key is not newer, ignore the record (`stale`).
5. Compare meaningful fields: `origin_time_utc`, `lat`, `lon`, `depth_km`, `mag`, `mag_type`, `place`, `status`.
6. Log `updated` with old and new values if a field changed. Log `deleted` if `status` became `deleted`.
7. If only `source_updated_at` changed, store it and log nothing (`touched`).

Fixture provenance:

- Real: `feed_4.5_day_t0.json`, `fdsn_aleutian_t1_before_merge.json`, `fdsn_aleutian_t2_after_merge.json`, `feed_touch_t1.json`, `feed_touch_t2.json`, `deleted_pt26297050_after.json`, `detail_attpauwe_after_merge.json`, `eventid_pt26297050_409.txt`.
- Derived from real origin products: `revision_us6000qw60_before.json`, `revision_us6000qw60_after.json`. The audit rebuilt the summary shape. The values are USGS values.
- Synthetic: `deleted_pt26297050_before_SYNTHETIC.json`. The audit built the pre-deletion state from the real deleted record.

### 6.1 Test run

Command: `node poc/usgs/test.mjs` (2026-11-30T06:26:51Z). Exit code 0.

```
ok - normalize maps a real feed feature to the minimal record
   counts: {"merged":1,"stale":1}
ok - dedup via alias ids: two live events merge into one (real 06:12Z -> 06:24Z snapshots)
   counts: {"stale":3}
ok - out-of-order: re-ingesting the older snapshot does not split the merged event
   changes: {"origin_time_utc":["2025-07-29T23:24:50.851Z","2025-07-29T23:24:52.483Z"],"lat":[52.4732,52.4948],"lon":[160.396,160.2395],"depth_km":[19.263,35],"mag":[8,8.8]}
ok - revision: M8.0 -> M8.8 (us6000qw60 origins) logs field changes; older copy is ignored
ok - touch: `updated` moved but no meaningful field changed -> no revision entry (real feed 06:13Z vs 06:14Z)
ok - deleted via status=deleted (includedeleted response) -> tombstone, hidden from map
ok - absence from a window is not deletion: resolve by eventid (409 -> deleted, 200 other id -> merged)
ok - jsonerror payload (HTTP 200, metadata.status 400) is rejected, not ingested

8 tests passed
```

### 6.2 Live run

Command: `node poc/usgs/sync.mjs`, two times, 3 s apart. Exit code 0 for both.

```
2026-11-30T06:27:03.279Z feed https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson -> HTTP 200 last-modified=Mon, 30 Nov 2026 06:26:28 GMT counts={"created":20}
2026-11-30T06:27:04.656Z fdsn https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&jsonerror=true&includedeleted=true&starttime=2026-11-23T06:27:03&minmagnitude=4.5&minlatitude=24&maxlatitude=46&minlongitude=122&maxlongitude=150&orderby=time-asc -> HTTP 200 features=4 counts={"created":4}
store: 24 live events, 0 deleted tombstones, 37 alias ids, 24 revision-log entries
example record: {"source":"usgs-comcat","source_event_id":"us6000uefc","alias_ids":["aka2026xrmanq","attpauwe","us6000uefc"],"origin_time_utc":"2026-11-30T05:21:59.417Z","lat":51.6339,"lon":176.7996,"depth_km":10,"mag":5.3,"mag_type":"mb","place":"281 km ESE of Attu Station, Alaska","status":"reviewed","source_updated_at":"2026-11-30T06:24:29.040Z","url":"https://earthquake.usgs.gov/earthquakes/eventpage/us6000uefc","first_seen_at":"2026-11-30T06:27:03.655Z","last_seen_at":"2026-11-30T06:27:03.655Z"}
--- second run
2026-11-30T06:27:06.891Z feed https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson -> HTTP 304 last-modified=null counts="not modified (304)"
2026-11-30T06:27:08.252Z fdsn https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&jsonerror=true&includedeleted=true&starttime=2026-11-23T06:27:06&minmagnitude=4.5&minlatitude=24&maxlatitude=46&minlongitude=122&maxlongitude=150&orderby=time-asc -> HTTP 200 features=4 counts={"stale":4}
```

POC limits: no retry, no backoff, no checkpoint, no paging. The JSON-file store is for the test only.

---

## 7. Known gaps and risks

1. **Feed lifecycle policy is not available.** The linked page returns 404. USGS can change or remove feeds, and this audit cannot cite the notice period. Mitigation: subscribe to the USGS mailing list on the feed page. Keep the FDSN service as a fallback.
2. **Licence pages were not read directly.** www.usgs.gov blocked automated fetches (403, 504). A person must read the "Copyrights and Credits" and "Acknowledging or Crediting USGS" pages before launch.
3. **Time and area limits can start without notice.** The documentation says that the limits are "not enforced yet". Whole-world queries longer than 731 days without `limit` ≤ 1,000 can fail in the future. A count over all history can also fail.
4. **Large unbounded sorts can fail.** One query returned HTTP 503 (database temp table full). Use bounded time slices and retry with backoff.
5. **Merges create short-term duplicates.** Two markers existed for one earthquake for about 5 minutes. TerraPulse can show both until the merge arrives.
6. **False preliminary events occur.** `pt26297050` was a deleted M7 near Japan. The 4.5 feeds show such an event until USGS deletes it.
7. **`status` is not a quality flag for old events.** The 1960 Chile M9.5 has `status` = `automatic`.
8. **Catalog completeness changes over time.** M4.5 to M5 is nearly empty before 1973. USGS gives no completeness table on the pages found. The UI must show the ingest threshold and the date range.
9. **No JMA network in ComCat Japan records.** All 1,112 Japan M5+ events (10 years) have `net` = `us`. JMA intensity data must come from the JMA source.
10. **No published rate limit.** USGS gives only the advice to use feeds for automated applications.
11. **Catalog availability page is out of date.** Its end dates stop in 2020.

---

## 8. Recommendation

### 8.1 Role of each endpoint

- **Feed** = live source. Use `4.5_day.geojson` for global M4.5+. Optionally add `significant_week.geojson` for the "significant" flag.
- **FDSN service** = backfill source, reconciliation source and per-event lookup.
- **Detail** (`eventid=`) = resolve missing events and show event pages. Do not fetch details in bulk.

### 8.2 Polling cadence

1. Poll `4.5_day.geojson` every 60 s from one server-side job. Send `If-Modified-Since`.
   - Reason: USGS generates the feed every 60 s. `max-age` is 60. A faster poll gets 304 or a CloudFront copy.
   - Cost: 1,440 requests per day. One 200 response is about 2.6 KB gzip. Total is about 3.7 MB per day or less.
2. Hash the features after each 200. Skip the upsert if the hash did not change.
3. Run an FDSN reconciliation every 15 min. Use `updatedafter` = last cursor minus 10 min, `starttime=1900-01-01`, `minmagnitude=4.0`, `includedeleted=true`, `orderby=time`, `limit=1000`, and `offset` paging.
   - Reason: the feed does not show changes to events older than 1 day, merges of old events, or deletions.
   - `minmagnitude=4.0` is 0.5 below the display threshold. It catches events that drop below 4.5.
   - `limit=1000` with `orderby=time` stays inside the "no time-range limit" row of the limits table.
   - Measured volume: about 70 changed M4.5+ events per day.
4. For each stored event that leaves the feed window early, call `eventid=<id>`. Use the 409 or 200 result (section 4.7).

### 8.3 Backfill chunk plan

- Threshold: M4.5+ from 1973-01-01, plus M5+ from 1900-01-01 to 1972-12-31. Total is about 295,000 + 17,000 events. Section 2.5 gives the size.
- Chunk: one calendar year per request for M4.5+. The largest year is 2011 with 9,584 events. This is below 20,000.
- Chunk: one decade per request for M5+ before 1973. The largest decade is 4,756 events.
- Before each chunk, call `/count`. If the count is more than 15,000, split the chunk into months.
- Run the chunks in sequence, with 1 s or more between requests. Store a checkpoint after each chunk.
- Retry HTTP 5xx with exponential backoff and jitter. Do not retry HTTP 400.
- Use `format=geojson&jsonerror=true`. Reject any body with `metadata.status` other than 200.
- Request count: about 54 yearly chunks and 8 decade chunks. Total transfer is about 40 MB gzip.

### 8.4 Incremental sync design

1. Key every event by `(usgs-comcat, preferred id)`. Keep an alias table from every id in `ids` to that key.
2. On each record, merge stored events that share an alias. Ignore a record that is older than the stored event.
3. Log a revision only when a meaningful field changes: time, lat, lon, depth, mag, magType, place, status.
4. Keep deleted events as tombstones with `status = deleted`. Hide tombstones on the map.
5. Never treat absence from a feed as deletion. Resolve absence with `eventid` (409 = deleted, 200 with a new id = merged).
6. Store the FDSN `updatedafter` cursor. Move the cursor only after a complete, successful run.
7. Keep the raw GeoJSON feature for each change, for provenance.

Verdict: **GO.** USGS ComCat can be the MVP live source and the global historical source. Gaps 1 and 2 need a person to check them before launch.
