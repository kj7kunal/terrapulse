# Validation and supplementary sources: ISC, GeoNet, EMSC

Test date: 2026-11-30, 06:11 to 06:21 UTC. All tests used read-only GET requests, one at a time.
Samples: `docs/audit/samples/{isc,geonet,emsc}/`. Each sample holds 5 events or fewer.
Every fact below comes from a live request or from an official page fetched on the test date.

## 1. ISC (International Seismological Centre)

### 1.1 Endpoints and formats

- FDSN event service: `https://www.isc.ac.uk/fdsnws/event/1/query` (docs: `https://www.isc.ac.uk/fdsnws/event/1/`).
- The documentation lists `xml` (QuakeML 1.2), `isf` and `isf2`. The service also returned `format=text` (pipe-separated) on 2026-11-30T06:16:15Z. The documentation does not list this format.
- ISC also offers an event catalogue web search (CSV, QuakeML) and an arrivals search. Source: `https://www.isc.ac.uk/iscbulletin/search/webservices/`.
- Tohoku M9 query (HTTP 200, 2026-11-30T06:16:15Z):

```
https://www.isc.ac.uk/fdsnws/event/1/query?starttime=2011-03-11T05:00:00&endtime=2011-03-11T07:00:00&minmagnitude=8&format=text
-> 16461282|2011-03-11T05:46:23.209|38.2963|142.4980|19.7|ISC|ISC|ISC|602227159|MW|9.09|GCMT|Near east coast of eastern Honshu|earthquake
```

- Recent M6+ query: `...query?minmagnitude=5.5&limit=8&format=text&starttime=2024-06-01`. It returned the 2026-11-30 Rat Islands events (ISC IDs 647052415 and 647052414). Samples: `samples/isc/`.

### 1.2 Coverage, depth, review status, lag

- Coverage is global. The ISC page states the Bulletin holds data from 1900 to the present.
- The ISC page states the Reviewed Bulletin is typically 24 months behind real time. On 2026-11-30 the page says it is reviewed up to 2024-12-01. That is 23 months behind.
- The XML response confirms this. Its header comment says: "Data on or after 2024/12/01 have not been reviewed by the ISC."
- Data test of the boundary: the last events with Author `ISC` are in 2024-11 (for example 642558948 on 2024-11-26). From 2024-12-05 the Author is the contributing agency (NEIC, PTWC, GFZ). These events are unreviewed. Sample: `reviewed_boundary_nov_dec_2024.txt`.
- Reviewed events carry the comment "Event reviewed by the ISC" in QuakeML.
- Unreviewed data arrive within about one day. Events from 2026-11-30 03:07 UTC were present at 06:16 UTC.
- Unreviewed data are not merged. The 2026-11-30 Rat Islands event appears twice: GFZ (mb 7.10, ID 647052415) and CSEM (Mw 7.50, ID 647052414).
- Unreviewed data contain doubtful records. Example: agency CFUSG lists Crimea region events with MD 6.2 to 8.0 in 2025-01 and 2025-02. TerraPulse must not show these as verified.
- The magnitude filter looks at all magnitudes of an event. A query with `minmagnitude=6` returned an event with `mb 4.10` (642664135) because another magnitude of that event was larger. TerraPulse must filter again on the preferred magnitude.

### 1.3 Limits

- Result cap: 40,000 events per request (ISC docs). Pagination: `limit` and `offset`.
- No rate limit is documented on the pages read. Not verified: any informal limit.
- CORS: no `Access-Control-Allow-Origin` header was returned. Browser calls will fail. Use a server-side job.
- Cache headers: none returned (no `Cache-Control`, no `ETag`). No conditional requests are possible.
- Response size: the Tohoku event with all origins and magnitudes was 272,024 bytes of XML (11 origins). Use the default (prime origin only) for bulk work.

### 1.4 Identity and revision

- ISC event ID is an ISC number, for example `16461282` in QuakeML (`smi:ISC/evid=16461282`). In the text format, the column `EventID` holds the same number.
- With `includeallorigins=true`, QuakeML lists one origin per contributing agency. Tohoku had 11 origins from JMA, NIED, BJI, IDC, MOS, NEIC (3), GCMT, ISC-EHB and ISC. Each origin has an ISC origin ID, for example `smi:ISC/origid=602034366` for NEIC.
- ISC does not carry the native USGS event ID in the origin records read. Only the agency code is present.
- The EMSC EventID service maps USGS, ISC, GFZ, INGV and EMSC IDs by matching time, distance and magnitude. This is a heuristic match, not an official cross-reference. See section 3.4.
- Updates: ISC states events change over time. It does not keep a change history. It publishes an annual snapshot and a monthly ISF file for each released month. Source: Data Management Policy `https://www.isc.ac.uk/include/ISC-DMP_approved-by-GC2023.pdf`.
- Deletions: no deletion marker was found. Not verified.
- `updatedafter` exists in the docs. It was not tested.

### 1.5 Terms

- ISC requires citation of retrieved data, for academic and commercial use. Citation text: "International Seismological Centre (2026), On-line Bulletin, https://doi.org/10.31905/D808B830". Source: `https://www.isc.ac.uk/iscbulletin/citing.php`.
- The pages read give no licence name for the Bulletin. No non-commercial clause was found. Gap: ask ISC for written licence terms before public redistribution.
- The ISC-GEM catalogue (separate product) uses CC-BY-SA 3.0. Source: `https://www.isc.ac.uk/iscgem/download.php`. ShareAlike can bind derived data.

### 1.6 Usefulness

- Strong for later scientific validation: global, definitive, many agencies, Mw from GCMT.
- Weak for the MVP: the reviewed data end at 2024-12-01, so recent events are not reviewed.
- ISC would help only for older Japan and Pacific M7+ events. USGS already covers these.

## 2. GeoNet (New Zealand)

### 2.1 Endpoints and formats

- Quake API: `https://api.geonet.org.nz/quake?MMI=-1` with header `Accept: application/vnd.geo+json;version=2`. It returns GeoJSON. Source: `https://api.geonet.org.nz/`.
- Single event: `https://api.geonet.org.nz/quake/{publicID}`. Event location history: `/quake/history/{publicID}`.
- FDSN event service: `https://service.geonet.org.nz/fdsnws/event/1/query`. Formats: `xml` (QuakeML 1.2) and `text`.
- Kaikoura M7.8 query (HTTP 200, 2026-11-30T06:12:02Z):

```
https://service.geonet.org.nz/fdsnws/event/1/query?starttime=2016-11-13T00:00:00&endtime=2016-11-14T12:00:00&minmagnitude=7&format=text
-> 2016p858000|2016-11-13T11:02:56|-42.693|173.022|15.1|GNS|GNS|GNS|2016p858000|Mw(mB)|7.8|GNS|15 km north-east of Culverden|earthquake
```

- Recent query: `/quake?MMI=-1` returned 97 events from 2026-11-28T17:19Z to 2026-11-30T05:50Z (HTTP 200, 27,405 bytes, 06:11:54Z).

### 2.2 Coverage and lag

- The `/quake` API covers New Zealand only. It returns the quakes of the last 365 days, with a maximum of 100 per request. It is a recent-event feed only.
- The FDSN service has a wider catalogue. Query `starttime=1900-01-01&endtime=1990-01-01&minmagnitude=6.5` returned events from 1901.
- The FDSN catalogue also holds global events. Event type `outside of network interest` marks distant events with `mB` magnitudes. Example: Rat Islands 2026-11-30 03:07:43, mB 7.1 (2026p900374).
- Global GeoNet magnitudes are not authoritative. For Tohoku 2011-03-11 the catalogue lists MS 8.3 (3476994), not Mw 9.1. It also lists a second event with Mb 7.1 and a third with MS 6.6. Do not use GeoNet for global magnitudes.
- Quality field values: `best`, `preliminary`, `automatic`, `deleted` (API docs).
- Real time lag: the newest event in the feed was 20 minutes old at test time (05:50Z event, 06:11Z request). The lag of a distant event was not measured.

### 2.3 Limits

- FDSN cap: 10,000 events per response (WADL text). Not verified by an oversized request.
- `/quake?MMI=` cap: 100 events (API docs).
- No rate limit is documented on the pages read. The API asks clients to use gzip and the `Accept` version header.
- CORS: `api.geonet.org.nz` returns `access-control-allow-origin: *`. `service.geonet.org.nz` (FDSN) returned no CORS header.
- Cache: `/quake` returns `cache-control: max-age=10`. The FDSN service returned no cache header.

### 2.4 Identity and revision

- Event ID is `publicID`, for example `2026p900658` (year, letter `p`, number). Older events use plain numbers (`3476994`).
- No USGS cross-reference ID. FDSN text has `Contributor` and `ContributorID` columns, but both hold the GeoNet ID.
- Updates: `/quake/history/{publicID}` returns earlier locations of an event. The `modificationTime` field shows when each version changed.
- Deletions: the `quality` field takes the value `deleted`. TerraPulse can detect deletion by polling the single-event endpoint.

### 2.5 Terms

- GeoNet content is copyright Earth Sciences New Zealand. The licence is Creative Commons Attribution 3.0 New Zealand (CC BY 3.0 NZ). Source: `https://www.geonet.org.nz/disclaimer` (footer) and the API page.
- The licence is CC BY 3.0 NZ, not CC BY 4.0.
- Acknowledgement text, requested by the Data Policy (`https://www.geonet.org.nz/policy`): "We acknowledge the New Zealand GeoNet programme and its sponsors NHC, Earth Sciences NZ, LINZ, NEMA and MBIE for providing data/images used in this study."
- No non-commercial clause and no caching restriction were found. The disclaimer gives no warranty of accuracy or timeliness.

### 2.6 Usefulness

- Useful as optional New Zealand enrichment: good local magnitudes and an `MMI` field.
- Not useful as validation for Japan. Its Japan magnitudes are rough.
- Not needed for the MVP.

## 3. EMSC SeismicPortal

### 3.1 Endpoints and formats

- FDSN event service: `https://www.seismicportal.eu/fdsnws/event/1/query`. Formats: `json` (GeoJSON), `xml` (QuakeML), `text`. Docs: `https://www.seismicportal.eu/fdsn-wsevent.html` and `.../fdsnws/event/1/openapi.json`.
- Real-time stream: WebSocket `wss://www.seismicportal.eu/standing_order/websocket`. Docs: `https://www.seismicportal.eu/realtime.html`.
- ID mapping service: `https://www.seismicportal.eu/eventid/api/convert`.
- Recent M6+ query (HTTP 200, 06:11:56Z):

```
https://www.seismicportal.eu/fdsnws/event/1/query?format=json&limit=3&minmag=6&orderby=time
```

- Tohoku query: `...query?format=json&starttime=2011-03-11&endtime=2011-03-12&minmag=7`. It returned three events. The mainshock is `20110311_0000010`, Mw 9.0, auth EMSC. The other two (Mw 7.9 and 7.6) are aftershocks.

### 3.2 Coverage and lag

- The catalogue starts in 1998 and is Euro-Mediterranean at first. Global coverage grows later. M6+ counts per year (from `/count`): 2000: 3; 2002: 2; 2004: 48; 2006: 126; 2008: 165; 2010: 175; 2015: 138; 2025: 153.
- Use EMSC for global data from about 2004 onward only.
- M5+ counts: 2015: 1,636; 2025: 2,194. M7+: 2015: 20; 2025: 15.
- EMSC data are automatic or quickly revised. The Rat Islands event of 2026-11-30 03:07:42Z had a `lastupdate` of 03:34:06Z, 27 minutes after origin. The magnitude was Mw 7.4, auth EMSC.
- EMSC magnitudes differ between authors. One neighbouring event shows `auth` NEIC at mb 6.0. TerraPulse must show the source magnitude and must not average values.
- WebSocket test: connected at 06:16:12Z, listened for 240 s, received 1 message (`create`, a M3.0 event near Crete, at 06:19:46Z). The stream is not limited to large events. Message format: `{"action":"create"|"update","data":{GeoJSON Feature}}`. Sample: `samples/emsc/ws_message_create.json`. The test did not measure a large-event delay.

### 3.3 Limits

- Cap: 20,000 events per request (docs, from 2023-03). A test with `limit=30000` returned HTTP 200 with 5,755 events (M5+ since 2024-01-01, 3.17 MB). The service did not reject the larger `limit`.
- Pagination: `limit` and `offset`. `/count` returns the number of events.
- No rate limit is documented on the pages read. Not verified.
- CORS: `Access-Control-Allow-Origin: *` is present on the FDSN service.
- Cache: `cache-control: max-age=15` and a weak `etag`. The service sets a load balancer cookie (`seismicportal...`).

### 3.4 Identity and revision

- `unid` is the stable event ID, for example `20261130_0000031` (date and sequence). `source_id` is the EMSC web ID (`2097308`). `auth` is the reporting agency. `evtype` is `ke` for known earthquake and `kl` for another type (one `kl` event found in 2026).
- `lastupdate` gives the record update time. `updatedafter=` returns changed events only. A test returned 2 events updated after 05:00Z (06:12Z).
- The WebSocket sends `create` and `update` actions. No `delete` action was seen in the one test message. Gap: deletion behaviour is not documented on the pages read.
- Cross-reference: the EventID service maps one event across UNID, EMSC, INGV, USGS, GFZ and ISC. Test (HTTP 200, 06:16:00Z): `UNID 20110311_0000010` returned USGS `official20110311054624120_30` (Mww 9.1, distance 11.1 km, time difference 0.32 s) and ISC `16461282`. Sample: `samples/emsc/eventid_tohoku_all.json`.
- The mapping is a heuristic match with a misfit score (time, distance, magnitude). The service documents this. The service is tuned for events above M4.5. TerraPulse must keep both source records and must store the misfit.

### 3.5 Terms

- Licence: CC BY 4.0 for datasets, FDSN output and WebSocket data. Commercial use is allowed with attribution. Source: `https://www.seismicportal.eu/terms.html`.
- Credit text: "Credit: EMSC-CSEM SeismicPortal, https://www.seismicportal.eu".
- Restriction: the website, the services and the databases are not covered by CC BY 4.0. Mirroring the site or bulk-copying a database needs written permission from EMSC-CSEM. A full local copy of the catalogue is therefore a risk. Gap: ask EMSC what volume counts as bulk copying.
- The terms disclaim accuracy and timeliness.

### 3.6 Usefulness

- Best of the three for TerraPulse. It is global, near real time, has CORS, has clear CC BY 4.0 terms, and maps IDs to USGS and ISC.
- Use as validation and as a second real-time source for M6+ events. Show EMSC values as labelled alternatives.

## 4. Comparison

| Item | ISC | GeoNet | EMSC |
|---|---|---|---|
| Coverage | Global, 1900 to now | NZ detailed; global M6+ rough; from 1901 (FDSN) | Global from about 2004; Europe from 1998 |
| Real time | Unreviewed within about 1 day | NZ: minutes | About 25 min for a large event; WebSocket |
| Reviewed lag | 23 months (reviewed to 2024-12-01) | Not stated | Not stated |
| Formats | QuakeML, ISF, text | GeoJSON, QuakeML, text | GeoJSON, QuakeML, text |
| Cap per request | 40,000 | 10,000 (FDSN); 100 (`/quake`) | 20,000 |
| Rate limit documented | No | No | No |
| CORS | No | `api.`: yes; FDSN: no | Yes |
| Cache headers | None | `max-age=10` (API) | `max-age=15`, ETag |
| Event ID | ISC number | `2026p900658` | `unid` |
| USGS cross-reference | Agency codes only | None | EventID service (heuristic) |
| Updates | No history; annual snapshot | `/quake/history` | `lastupdate`, `updatedafter`, WebSocket |
| Deletions | Not found | `quality=deleted` | Not documented |
| Licence | Not stated; citation required | CC BY 3.0 NZ | CC BY 4.0 (not the database as a whole) |
| Tohoku 2011 magnitude | Mw 9.09 (GCMT) | MS 8.3 | Mw 9.0 |

## 5. Recommendation

- EMSC: adopt for the MVP as an optional validation and second real-time source (M6+ only). Use the EventID service for cross-references. Do not mirror the full catalogue. Show the credit line.
- ISC: later. Use for historical validation of M7+ events. Do not use for recent data: reviewed data end at 2024-12-01. Obtain written licence terms before redistribution.
- GeoNet: later, as labelled New Zealand enrichment only. Reject for global magnitudes. If used, show the CC BY 3.0 NZ attribution.

## 6. Open gaps

- ISC: no licence text, no rate limit, no deletion rule. `updatedafter` untested.
- GeoNet: no rate limit text. The 10,000 cap was not tested. The FDSN cache and CORS headers are absent.
- EMSC: no rate limit text. No `delete` WebSocket message observed in 240 s. The large-event WebSocket delay was not measured. The bulk-copy limit is not defined.
- No field-level comparison with USGS was done here. Another agent audits USGS.
