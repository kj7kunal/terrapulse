# JMA audit: Japan-specific enrichment source

Scope: Japan Meteorological Agency (JMA) Disaster Prevention Information XML (気象庁防災情報XML), JMA historical catalogue, JMA terms, and JMA-to-USGS matching.
Test date: 2026-11-30. All requests ran between 06:11:47Z and 06:18Z (UTC).
Method: read-only GET requests, sequential, approximately 1 request per second, `curl` from one IP.
Samples: `docs/audit/samples/jma/`. POC: `poc/jma/parse_vxse53.mjs`.

Writing style: ASD-STE100 Simplified Technical English. Tables, code, queries, and Japanese quotes stay as they are.

## Summary

| Item | Result |
|---|---|
| Role | Use JMA as labelled, opt-in enrichment for recent Japan events. Do not use JMA as a primary or global source. |
| Feed to poll | `https://www.data.jma.go.jp/developer/xml/feed/eqvol.xml` (high-frequency, earthquake and volcano) |
| Catch-up feed | `https://www.data.jma.go.jp/developer/xml/feed/eqvol_l.xml` (long feed, about 7 days) |
| Message types to use | VXSE53 (main). VXSE52 and VXSE51 are optional. VXSE61 updates the hypocenter of significant events. |
| Authentication | None. No user registration. |
| Validators | `ETag` and `Last-Modified` present. Conditional GET returns `304`. |
| CORS | `access-control-allow-origin: *` when the request has an `Origin` header. |
| Load rule | JMA blocks an IP that downloads 10 GB or more in one day. |
| Licence | 公共データ利用規約（第1.0版） (PDL1.0). PDL1.0 is compatible with CC BY 4.0. |
| Historical | JMA hypocenter catalogue 1919 to 2024, yearly ZIP, fixed-width text. Lag is approximately 20 months. Not needed for MVP. |
| USGS cross-reference | No USGS field refers to a JMA EventID. Matching must use time and distance. |
| Matched pairs | 6 accepted pairs. Time offset −18.5 s to +45.6 s. Distance 7 km to 21 km. 1 candidate rejected (107 km). |

## 1. Pull feeds

### 1.1 Feed index and published cadence

Source: https://xml.kishou.go.jp/xmlpull.html (fetched 2026-11-30T06:12:25Z).

The page lists two Atom feed sets. Quotes (Japanese, with translation):

- 高頻度フィード: 「毎分更新し、直近少なくとも10分入電を掲載しております。」 Translation: "Updated every minute. It shows at least the messages of the last 10 minutes."
- 長期フィード: 「毎時更新し、数日間の全入電を掲載しております。」 Translation: "Updated every hour. It shows all messages of several days."

| Feed | URL | Published cadence | Published retention |
|---|---|---|---|
| High-frequency, earthquake and volcano | https://www.data.jma.go.jp/developer/xml/feed/eqvol.xml | Every minute | At least 10 minutes |
| Long, earthquake and volcano | https://www.data.jma.go.jp/developer/xml/feed/eqvol_l.xml | Every hour | Several days |

The FAQ gives more detail. Source: https://xml.kishou.go.jp/qanda.html (fetched 2026-11-30T06:12:30Z).
Quote: 「「高頻度フィード」については10分程度、「長期フィード」については、過去７日間程度の電文を掲載しておりますが、当該期間の電文の保存をお約束しているものではなく、また今後予告なく変更する可能性がございます」.
Translation: approximately 10 minutes and approximately 7 days. JMA does not guarantee these periods. JMA can change them without notice.

Other facts from the same pages:

- JMA ended the PUSH service on 2020-09-01. Only PULL is available.
- PULL needs no user registration.
- The earthquake and volcano feed carries both earthquake and volcano messages. TerraPulse must filter by message type.

### 1.2 Observed feed content

| Feed | Fetched (UTC) | Bytes | Entries | Oldest entry | Newest entry | Earthquake entries |
|---|---|---|---|---|---|---|
| eqvol.xml | 2026-11-30T06:11:53Z | 18,817 | 26 | 2026-11-29T20:00:00Z | 2026-11-30T05:39:18Z | 3 × VXSE53, 1 × VTSE41 |
| eqvol_l.xml | 2026-11-30T06:12:08Z | 253,645 | 360 | 2026-11-23T07:00:27Z | 2026-11-30T05:39:18Z | 60 × VXSE53, 4 × VXSE52, 4 × VXSE51, 1 × VTSE41 |

Observations:

- The high-frequency feed showed approximately 9.7 hours of entries. This is more than the published 10 minutes. Do not depend on this extra period.
- The long feed showed approximately 7 days of entries. This agrees with the FAQ.
- Volcano messages (VFVO53, 280 entries) were most of the long feed.
- Both feeds had the same `<updated>` value (`2026-11-30T14:40:10+09:00`). One sample cannot confirm the hourly cadence of the long feed.
- The long feed has `<link rel="self" href=".../eqvol.xml"/>`. This self link points to the short feed. Do not use the self link to identify the feed.
- Each entry has `<id>` and `<link>` equal to the message URL. The file name has the form `YYYYMMDDhhmmss_0_<TYPE>_<office>.xml`. Example: `20261130045647_0_VXSE53_270000.xml`.
- The feed `<rights>` element links to the JMA terms pages.

Sample: `samples/jma/eqvol_feed_excerpt.xml` (volcano entries removed).

### 1.3 Host change

- `https://xml.kishou.go.jp/` is now the documentation portal. It returned `200` (Last-Modified 2026-11-18).
- `https://xml.kishou.go.jp/feed/eqvol.xml` returned `403 Forbidden` at 2026-11-30T06:12:12Z.
- The current feed host is `www.data.jma.go.jp/developer/xml/`. The xmlpull page links to this host.
- Use the URLs from the xmlpull page. Do not use older blog or library URLs.

### 1.4 HTTP headers and conditional requests

Feed response, `eqvol.xml`, 2026-11-30T06:11:53Z:

```
HTTP/2 200
content-type: text/xml
server: AmazonS3
last-modified: Mon, 30 Nov 2026 05:40:24 GMT
cache-control: max-age=60
etag: "e8e33a02119e4d9fcd9fa00701ced8f0"
x-cache: Hit from cloudfront
vary: Origin
```

Conditional requests, 2026-11-30T06:11:59Z:

| Request header | Status |
|---|---|
| `If-None-Match: "e8e33a02119e4d9fcd9fa00701ced8f0"` | `304` |
| `If-Modified-Since: Mon, 30 Nov 2026 05:40:24 GMT` | `304` |
| `Origin: https://example.com` | `200` with `access-control-allow-origin: *` |

Message files (`data/*.xml`) returned `cache-control: max-age=86400`, an `ETag`, and a `Last-Modified` value.
A message file does not change after JMA publishes it. JMA publishes a new file for each update.

Evidence: `samples/jma/feed_headers_200.txt`, `samples/jma/feed_conditional_304.txt`.

### 1.5 Official load guidance

Source: https://xml.kishou.go.jp/xmlpull.html.
Quote: 「1日10GB以上のダウンロードを伴うアクセスが確認された場合、アクセス元のIPアドレスを遮断します。」
Translation: "If access from one IP downloads 10 GB or more in one day, JMA blocks that IP address."
The page also asks users not to download a file again after they have it.

JMA gives no polling interval. The `max-age=60` header and the "every minute" statement give the practical upper rate.

Also from the PULL page and the developer portal (https://www.data.jma.go.jp/developer/index.html):

- Server maintenance can stop or delay delivery.
- JMA has no responsibility for actions that use the public XML.
- For fast and reliable delivery, JMA refers users to the paid service of 気象業務支援センター (JMBSC).

## 2. Message types

### 2.1 Type codes

Sources: 表1.1 https://xml.kishou.go.jp/jmaxml_20261118_format_v1_3_hyo1_1.pdf and the PULL list https://xml.kishou.go.jp/xmllist.pdf ("2026/11/18 現在"). Fetched 2026-11-30T06:13:24Z to 06:13:31Z.

| Code | Name (Japanese) | Content | In PULL feed | Seen this week |
|---|---|---|---|---|
| VXSE51 | 震度速報 | Fast intensity report. Areas with Shindo 3 or more. No hypocenter. | Yes | 4 |
| VXSE52 | 震源に関する情報 | Hypocenter and magnitude. No intensity. | Yes | 4 |
| VXSE53 | 震源・震度に関する情報 | Hypocenter, magnitude, and intensity by area, city, and station. Also distant large events (遠地地震に関する情報). | Yes | 60 |
| VXSE56 | 地震の活動状況等に関する情報 | Free text about activity. Can contain an event name (Naming). | Yes | 0 |
| VXSE60 | 地震回数に関する情報 | Event counts. | Yes | 0 |
| VXSE61 | 顕著な地震の震源要素更新のお知らせ | Updated hypocenter for a significant event. | Yes | 0 |
| VXSE62 | 長周期地震動に関する観測情報 | Long-period ground motion. | Yes | 0 |
| VTSE41 / VTSE51 / VTSE52 | 津波警報・注意報・予報 / 津波情報 / 沖合の津波観測 | Tsunami warnings and observations. | Yes | 1 (VTSE41) |
| VXSE43 / VXSE44 / VXSE45 | 緊急地震速報 | Earthquake Early Warning. | No (not in xmllist.pdf) | — |

Spec source for fields: 地震火山関連_解説資料.pdf (198 pages) from https://xml.kishou.go.jp/jmaxml_20261118_Manual(pdf).zip, and 別紙２ https://xml.kishou.go.jp/jmaxml_guide_20261118_head_control_list.pdf. Fetched 2026-11-30T06:13:24Z to 06:13:45Z.

### 2.2 Real messages examined

One event produced three message types. EventID `20261129215007`, 天草灘 (Amakusa-nada), 2026-11-29.

| Field | VXSE51 | VXSE52 | VXSE53 |
|---|---|---|---|
| File | `20261129125142_0_VXSE51_010000.xml` | `20261129125229_0_VXSE52_270000.xml` | `20261129125401_0_VXSE53_270000.xml` |
| Control/DateTime | 2026-11-29T12:51:40Z | 2026-11-29T12:52:29Z | 2026-11-29T12:54:01Z |
| EditorialOffice | 気象庁本庁 | 大阪管区気象台 | 大阪管区気象台 |
| Head/ReportDateTime | 2026-11-29T21:51:00+09:00 | 2026-11-29T21:52:00+09:00 | 2026-11-29T21:54:00+09:00 |
| Head/EventID | 20261129215007 | 20261129215007 | 20261129215007 |
| Head/InfoType | 発表 | 発表 | 発表 |
| Head/Serial | (empty) | (empty) | 1 |
| OriginTime | — | 2026-11-29T21:50:00+09:00 | 2026-11-29T21:50:00+09:00 |
| Coordinate | — | `+32.1+130.0-10000/` | `+32.1+130.0-10000/` |
| Magnitude | — | `type="Mj"` 3.8 | `type="Mj"` 3.8 |
| MaxInt | 3 | — | 3 |
| Tsunami comment | — | 0215 この地震による津波の心配はありません。 | (same pattern in other VXSE53) |

Distant event example. EventID `20261130121430`, Aleutian Islands, 2026-11-30. File `20261130035435_0_VXSE53_010000.xml`:

```xml
<Title>遠地地震に関する情報</Title>
<EventID>20261130121430</EventID>
<InfoType>発表</InfoType>
<Serial>2</Serial>
<OriginTime>2026-11-30T12:08:00+09:00</OriginTime>
<jmx_eb:Coordinate description="北緯５１．６度　東経１７７．０度　深さ不明" >+51.6+177.0/</jmx_eb:Coordinate>
<Source>ＰＴＷＣ</Source>
<jmx_eb:Magnitude type="M" description="Ｍ７．５">7.5</jmx_eb:Magnitude>
```

The same EventID appeared in VTSE41 (津波予報, 若干の海面変動). Sample: `samples/jma/VTSE41_20261130040031_trimmed.xml`.

All 68 VXSE5x messages in the long feed had `Status` = 通常 and `InfoType` = 発表. Summary: `samples/jma/jma_vxse5x_week_summary.json`.

### 2.3 Field semantics

**EventID (地震識別番号).**
- It is a 14-digit number.
- The manual says: 「気象庁のシステムで処理を開始した時刻を地震識別番号として割り振る。」 Translation: JMA assigns the time when its system started processing.
- The manual says: 「地震識別番号そのものが対象地震に関する物理的な意味（発生時刻等）を持つものではない。」 Translation: the number has no physical meaning, for example origin time.
- 別紙２ note ※１: EventID can differ between automatic messages (EEW, 震度速報) and manual messages (地震情報, tsunami) for the same earthquake.
- The ID can also change when the issuing office changes because of a system fault, or when events occur close together.
- Observed: Aleutian EventID `20261130121430` and origin 12:08 JST differ by 22 minutes. Do not parse the EventID as a time.

**Independent information unit (独立した情報単位).**
- For earthquake and tsunami messages, the key is `Control/Title` + `Control/Status` + EventID (別紙２ note ※１).
- `EditorialOffice` can change inside one unit. Observed: VXSE51 from 気象庁本庁, VXSE52 and VXSE53 from 大阪管区気象台.
- The valid message is the message with the newest `Control/DateTime` (FAQ).
- `Serial` is not guaranteed to be sequential or unique (FAQ). Do not order by `Serial`.

**OriginTime.**
- JST with offset (`+09:00`). Convert to UTC.
- VXSE61: the manual says 「この値は分値まで有効である。」 (valid to the minute).
- VXSE52 and VXSE53: the manual gives no precision statement for OriginTime. In all 68 observed messages, the seconds were `:00`. Treat the value as minute precision.
- `ReportDateTime` and `TargetDateTime` are valid to the minute for all earthquake messages except EEW.

**ReportDateTime versus Control/DateTime.**
- `Head/ReportDateTime` is the official issue time (minute precision).
- `Control/DateTime` is the system send time (second precision).
- Use `Control/DateTime` as `source_updated_at` and to find the newest message.

**Coordinate (ISO 6709).**
- Format: latitude and longitude in degrees, then depth in metres. Negative depth is below the surface. Example `+32.1+130.0-10000/` = 32.1 N, 130.0 E, 10 km.
- Depth is valid in units of 10,000 m when shallower than 700 km.
- Documented exceptions (manual Ⅱ.33-2):

| Case | Encoding |
|---|---|
| All elements unknown | `<jmx_eb:Coordinate description="震源要素不明" />` |
| Depth less than 5 km, or 0 km (ごく浅い) | `+37.5+138.6+0/` |
| Depth 700 km or more | `+37.5+138.6-700000/` |
| Depth unknown | `+37.5+138.6/` |

- VXSE61 has two Coordinate elements. The second has `type="震源位置（度分）"` (degrees and minutes) and 1 km depth precision.

**Magnitude.**
- Domestic events use `type="Mj"` (JMA magnitude). Observed: Kamchatka was also Mj 6.8.
- Distant events with a foreign hypocenter use `type="M"`. Observed: Aleutian M 7.5 with `<Source>ＰＴＷＣ</Source>`.
- Allowed `<Source>` values: ＰＴＷＣ, ＮＴＷＣ, ＵＳＧＳ, ＳＣＳＴＡＣ, ＣＡＴＡＣ.
- Special values (manual Ⅱ.33-3):

```xml
<jmx_eb:Magnitude type="Mj" condition="不明" description="Ｍ不明">NaN</jmx_eb:Magnitude>
<jmx_eb:Magnitude type="Mj" condition="不明" description="Ｍ８を超える巨大地震">NaN</jmx_eb:Magnitude>
```

The value is `NaN` in both cases. Only `@description` separates "unknown" from "greater than 8".

**MaxInt and per-area intensity (Shindo).**
- `Body/Intensity/Observation/MaxInt` values: "1", "2", "3", "4", "5-", "5+", "6-", "6+", "7". Store as a string class, not a number.
- The hierarchy is Pref → Area → City → IntensityStation (`Int`).
- `Condition` = 震度５弱以上未入電 means a station probably had Shindo 5- or more, but the value has not arrived.
- `Revise` = 追加 or 上方修正 marks areas that a later message added or raised.
- Station names with ＊ are stations not operated by JMA (comment code 0262).
- VXSE51 has intensity only, for Shindo 3 or more.

**Tsunami comment fields.**
- `Body/Comments/ForecastComment` with `codeType="固定付加文"`. Observed codes: 0215 (この地震による津波の心配はありません。), 0217, 0212, 0226, 0229.
- `VarComment` and `FreeFormComment` can also occur.
- Store the code and the Japanese text as source context only. Do not turn them into a warning statement (PRD section 11).

### 2.4 Corrections, cancellations, and updates

Manual Ⅰ-4 and 共通別紙ウ:

- `InfoType` = 訂正: corrects the newest message (newest `Control/DateTime`) in the same unit.
- `InfoType` = 取消: cancels the whole unit. The cancellation has no `Earthquake`, `Intensity`, or `Headline/Information`. `Body/Text` gives the reason. `Serial` keeps the last value.
- To cancel all messages for one event, JMA sends one 取消 message for each message type.
- 別紙２ lists only 発表/取消 for VXSE51, VXSE52, VXSE53, and VXSE61. Thus JMA sends changed values as a new 発表 message. VXSE53 increments `Serial`. Observed: Aleutian VXSE53 Serial 1, then Serial 2.

Processing rule for TerraPulse:

1. Key = (`Control/Title`, `Control/Status`, EventID).
2. Keep only `Status` = 通常. Discard 訓練 (drill) and 試験 (test).
3. The message with the newest `Control/DateTime` is current.
4. If the current message is 取消, mark the JMA record as cancelled and hide its enrichment.
5. Keep all raw messages as revision history.

No 訂正, 取消, VXSE61, or VXSE56 message appeared during the test. See Known gaps.

## 3. Historical data

### 3.1 JMA hypocenter catalogue (地震月報（カタログ編）)

Sources (fetched 2026-11-30T06:16:59Z to 06:17:35Z):
- Index: https://www.data.jma.go.jp/eqev/data/bulletin/index.html
- Hypocenter data: https://www.data.jma.go.jp/eqev/data/bulletin/hypo.html
- Record format: https://www.data.jma.go.jp/eqev/data/bulletin/data/format/hypfmt_j.html
- Notes: https://www.data.jma.go.jp/eqev/data/bulletin/readme_j.html

| Item | Value |
|---|---|
| Coverage | 1919 to 2024. Files: 1919–1950, 1951–1960, 1961–1966, 1967–1982, then one file per year. |
| Format | ZIP of fixed-width text, 96 bytes per record, one record per event. |
| Time zone | JST. Datum: JGD2000. |
| Record source | `J` = JMA, `U` = USGS, `I` = other international agency. |
| Magnitude | Two magnitude fields with type codes (J, D, d, V, v = JMA types; W = Mw; B = mb; S = Ms). |
| Intensity | One character: maximum Shindo (1–7, A–D = 5-, 5+, 6-, 6+). |
| Latest file | `h2024.zip`, 8,197,026 bytes, Last-Modified 2026-09-03. |
| Lag | Approximately 20 months after year end. |

Test: `h1919.zip` (799,597 bytes) unzipped to 28,235 records (27,577 `J`, 658 `I`). The 1923 Kanto event record:

```
J1923090111583168 026 351987 133 1390814 116 23     79J   12167T3 97KANAGAWA PREF            20K
```

This decodes to 1923-09-01 11:58:31.68 JST, 35°19.87'N, 139°08.14'E, depth 23 km, M 7.9 (type J).

Terms: the catalogue pages link to the JMA website terms (PDL1.0). The notes page says the catalogue includes data from universities, NIED, and other agencies. PDL1.0 section 1.2 makes the user responsible for third-party rights.

### 3.2 Seismic intensity database (震度データベース検索)

- URL: https://www.data.jma.go.jp/eqdb/data/shindo/index.html (fetched 2026-11-30T06:17:19Z).
- The page is a JavaScript application (`/eqdb/data/shindo/assets/index.js`). It has no documented download or API.
- Status: **undocumented — not adopted.** To use its JSON calls would be scraping. The terms risk is not acceptable.

### 3.3 Verdict

- MVP: use JMA as recent-only enrichment from the XML feeds. Do not backfill from JMA.
- Later: the hypocenter catalogue can give JMA magnitude and maximum Shindo for large historical Japan events. It needs a fixed-width parser, JST conversion, and the same matching rule. The 20-month lag means it cannot fill the recent gap.

## 4. Terms of use

### 4.1 Website terms

Source: https://www.jma.go.jp/jma/kishou/info/coment.html (fetched 2026-11-30T06:12:36Z). English: https://www.jma.go.jp/jma/en/copyright.html (fetched 06:12:43Z).

- JMA content follows 「公共データ利用規約（第1.0版）」 (Public Data License 1.0, PDL1.0). It does not follow 政府標準利用規約 any more.
- PDL1.0 text: https://www.digital.go.jp/resources/open_data/public_data_license_v1.0 (fetched 06:12:40Z). It allows copy, public transmission, translation, and adaptation. Commercial use is permitted.
- PDL1.0 section 1.7: 「クリエイティブ・コモンズ・ライセンスの表示4.0 国際ライセンス…と互換性があります。」 Translation: compatible with CC BY 4.0. Users can use the content under CC BY.
- Required source citation (JMA example): 「出典：気象庁ホームページ （当該ページのURL）」.
- If you edit or process the content, you must also state this. JMA example: 「気象庁「○○調査」をもとに△△株式会社作成」.
- You must not show processed content as if the government made it.
- Restrictions from the Meteorological Service Act: Article 17 (forecast licence) and Article 23 (warnings).

### 4.2 XML-specific terms

Source: https://xml.kishou.go.jp/considerationforxml.pdf, dated 令和2年9月1日 (fetched 06:12:30Z).

- Secondary use (third-party supply, publication on websites) has no restriction in principle, if the purpose does not go against the Meteorological Service Act.
- The FAQ says commercial use has no restriction.
- If a user edits and distributes the XML, the user must show that the content was edited and that the editor is responsible.
- Edits that damage the essence of a warning are not permitted.
- To publish a forecast value different from JMA is forecasting work and needs a licence.
- Permitted edits include: unit conversion, extraction of one region, and explanations that do not add a forecast.
- JMA can stop access if it finds inappropriate use.

### 4.3 Caching and redistribution

- The terms permit storage and redistribution of the message content, with citation.
- The terms do not limit cache duration. `max-age=86400` on message files is an HTTP hint only.
- TerraPulse shows JMA values with transformations (UTC conversion, English labels). TerraPulse must show a "processed by TerraPulse" statement.

### 4.4 Proposed attribution text

Japanese:
> 出典：気象庁ホームページ（https://www.data.jma.go.jp/developer/xml/feed/eqvol.xml）。気象庁防災情報XML（地震情報）をもとにTerraPulseが加工して作成。

English:
> Source: Japan Meteorological Agency website (https://www.data.jma.go.jp/developer/xml/feed/eqvol.xml). Processed by TerraPulse from JMA Disaster Prevention Information XML (earthquake information). Not an official JMA product.

Put the short form next to each JMA value in the event detail panel. Put the full form on the About/Data page. Add a link to https://www.jma.go.jp/ for current official information.

## 5. Matching JMA events to USGS ComCat

### 5.1 USGS queries

```
# 2026-11-30T06:16:02Z  -> 13 events
https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=2026-11-23T00:00:00&endtime=2026-11-30T06:15:00&minlatitude=20&maxlatitude=50&minlongitude=120&maxlongitude=155&minmagnitude=4&orderby=time-asc
# 2026-11-30T06:16:24Z  -> 0 events (M2.5 to 3.99, same box)
...&minmagnitude=2.5&maxmagnitude=3.99
# 2026-11-30T06:16:26Z  Kamchatka window -> 1 event
https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=2026-11-28T13:00:00&endtime=2026-11-28T13:30:00&minlatitude=45&maxlatitude=60&minlongitude=150&maxlongitude=170&minmagnitude=4
# 2026-11-30T06:16:27Z  Aleutian window -> 5 events
https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=2026-11-30T02:50:00&endtime=2026-11-30T03:30:00&minlatitude=45&maxlatitude=60&minlongitude=165&maxlongitude=185&minmagnitude=4
```

Sample: `samples/jma/usgs_match_window_trimmed.json`.

### 5.2 Pairs

`dt` = USGS origin − JMA origin (JMA value is minute precision, seconds = 00). Distance is great-circle (haversine, R = 6371 km).

|Label|JMA EventID|JMA origin UTC (minute)|USGS id|USGS origin UTC|dt s (USGS−JMA)|dist km|JMA depth km|USGS depth km|JMA mag|USGS mag|Result|
|---|---|---|---|---|---|---|---|---|---|---|---|
|Okinawa|20261129131721|2026-11-29T04:17Z|us6000ue97|2026-11-29T04:17:11.625Z|+11.6|7|50|38.3|Mj 4.7|mww 5.0|match|
|Bonin/Chichijima|20261127043332|2026-11-26T19:33Z|us6000udry|2026-11-26T19:33:08.628Z|+8.6|7|30|84.6|Mj 5.5|mww 5.1|match|
|Yonaguni|20261125191853|2026-11-25T10:18Z|us6000udew|2026-11-25T10:18:45.642Z|+45.6|12|50|46.9|Mj 4.3|mwr 4.3|match|
|Iwate-oki|20261129074647|2026-11-28T22:46Z|us6000ue7n|2026-11-28T22:46:41.214Z|+41.2|17|40|55.5|Mj 3.9|mb 4.4|match|
|Kamchatka|20261128221813|2026-11-28T13:15Z|us6000ue3p|2026-11-28T13:15:07.475Z|+7.5|18|180|191.0|Mj 6.8|mww 6.7|match|
|Aleutians (PTWC hypocenter)|20261130121430|2026-11-30T03:08Z|us6000uee5|2026-11-30T03:07:41.480Z|−18.5|21|unknown|10.0|M 7.5|mww 7.4|match|
|Osumi|20261125014053|2026-11-24T16:40Z|us6000ud9h|2026-11-24T16:41:01.365Z|+61.4|107|30|136.3|Mj 3.9|mb 4.4|reject|

Observations:

- Accepted pairs: `dt` from −18.5 s to +45.6 s. Distance 7 km to 21 km.
- For JMA-located events, `dt` was always between 0 and +60 s. This agrees with truncation of seconds. The manual does not state truncation.
- The PTWC-located event had `dt` = −18.5 s. A foreign hypocenter can have a different time.
- Depth difference was up to 54.6 km (Bonin). Do not use depth as a gate.
- Magnitude difference was up to 0.5 (Iwate-oki Mj 3.9 versus mb 4.4). The scales differ. Do not use magnitude as a gate.
- Osumi: distance 107 km and depth 30 km versus 136 km. These are probably two different events. The rule must reject this case.
- Aleutian sequence: USGS had 5 events in 21 minutes at the same place (M 7.4, 6.0, 5.4, 4.6, 4.0). The next event after the main shock was +290 s from the JMA minute. A short time window isolates the main shock.

Coverage difference:

- 8 of 13 USGS M4+ events in the box had no JMA VXSE53. Examples: Taiwan M5.3, Izu deep M4.2 (432 km), Imabetsu M4.3 (166 km). JMA issues VXSE53 only for events with observed Shindo in Japan, or for large distant events.
- USGS returned no M2.5–3.99 events in the box. Most JMA VXSE53 events (Mj 1.2 to 4.3) have no USGS record. Example: 福島県沖 Mj 4.3 (EventID 20261127141004) has no USGS record.
- Most JMA records will stay unmatched. This is correct behaviour.

### 5.3 USGS cross-reference fields

- Detail requests for `us6000ue97` and `us6000ue3p` (2026-11-30T06:16:48Z, 06:16:50Z) returned `ids`, `sources`, and product `eventsource` values only from `us`, `at`, `usauto`, and `ak`.
- No field contained a JMA EventID or a JMA source code. One text search hit "jma" inside a base64 hash. This was a false positive.
- Conclusion: no provider cross-reference exists. Matching must use time and distance.

### 5.4 Proposed matching rule

Inputs: one current JMA unit (VXSE53, or VXSE52 if no VXSE53 exists), and USGS events.

1. Do not match a JMA record without latitude and longitude (震源要素不明).
2. Let `t_j` = JMA OriginTime in UTC (minute start).
3. Select USGS candidates with origin time in the interval [`t_j` − 60 s, `t_j` + 120 s].
4. Keep candidates with epicentral distance ≤ 50 km.
5. If exactly one candidate remains, link the two records.
6. If two or more candidates remain, mark the JMA record "ambiguous". Do not link it.
7. If |depth difference| > 100 km and both depths are known, mark "ambiguous". Do not link it.
8. If zero candidates remain, keep the JMA record unmatched.
9. Run the rule again when either record changes. Store `match_status`, `match_rule_version`, `dt_s`, and `distance_km`.
10. Never merge, average, or replace values. Keep both source records with their own IDs.

Reasons:

- The time window covers minute precision (0 to +60 s), the observed −18.5 s for a foreign hypocenter, and a margin.
- The distance limit is more than 2× the largest accepted distance (21 km). It rejects the Osumi case (107 km).
- Aftershock sequences can put two events in the window. The rule then keeps the record unmatched instead of a guess.

Limit: only 6 accepted pairs support these numbers. Run the rule on a longer period before production. See Known gaps.

## 6. POC

File: `poc/jma/parse_vxse53.mjs`. Dependency-free Node ESM. It uses regular expressions, not a full XML parser.
It includes a self-check with the documented coordinate and magnitude exceptions from the manual.

Command and output (Node v26.13.1, 2026-11-30):

```
$ node poc/jma/parse_vxse53.mjs docs/audit/samples/jma/VXSE53_20261130045647.xml docs/audit/samples/jma/VXSE53_distant_20261130035435.xml
self-check: 8/8 passed
{
  "event_id": "20261130135318",
  "origin_time_utc": "2026-11-30T04:53:00.000Z",
  "origin_time_precision": "minute",
  "lat": 28.1,
  "lon": 129,
  "depth_km": 40,
  "depth_flag": null,
  "mag": 3.8,
  "mag_type": "Mj",
  "mag_flag": null,
  "max_int": "2",
  "info_type": "発表",
  "serial": 1,
  "report_time": "2026-11-30T04:56:00.000Z",
  "control_datetime": "2026-11-30T04:56:47Z",
  "status": "通常",
  "title": "震源・震度情報",
  "hypocenter_source": null
}
{
  "event_id": "20261130121430",
  "origin_time_utc": "2026-11-30T03:08:00.000Z",
  "origin_time_precision": "minute",
  "lat": 51.6,
  "lon": 177,
  "depth_km": null,
  "depth_flag": "depth_unknown",
  "mag": 7.5,
  "mag_type": "M",
  "mag_flag": null,
  "max_int": null,
  "info_type": "発表",
  "serial": 2,
  "report_time": "2026-11-30T03:54:00.000Z",
  "control_datetime": "2026-11-30T03:54:35Z",
  "status": "通常",
  "title": "遠地地震に関する情報",
  "hypocenter_source": "ＰＴＷＣ"
}
```

The POC does not test a real 取消 message. The production parser must use a real XML parser and the published XSD.

## Known gaps / risks

1. **No live 訂正, 取消, VXSE61, or VXSE56 message.** The behaviour comes from the manual only. Use the official sample set (`jmaxml_20261118_Samples.zip`, not downloaded) to build tests.
2. **OriginTime precision for VXSE52/53 is not documented.** The observed seconds were always `:00`. Truncation versus rounding is not confirmed.
3. **Long feed cadence not verified.** One sample cannot show the hourly update.
4. **Small matching sample.** 6 accepted pairs and 1 rejected pair. Run the rule on more weeks before the thresholds become final.
5. **EventID is not stable.** It can change between automatic and manual messages, and between offices. It has no physical meaning.
6. **Feed URLs changed before.** `xml.kishou.go.jp/feed/` returns 403. JMA can change URLs and retention without notice. Monitor for 403/404 and alert the operator.
7. **No service level.** JMA says delivery can stop or be late. Show JMA freshness separately from USGS.
8. **Japanese-only text.** Area names (震央地名) and comments are Japanese. English labels need the JMA code tables. The multilingual dictionary (https://www.data.jma.go.jp/developer/multilingual.html) was not examined.
9. **Third-party data.** Stations with ＊ and the historical catalogue include non-JMA data. PDL1.0 makes the user responsible for third-party rights.
10. **Legal limits on tsunami messages.** Article 23 limits warnings. TerraPulse must not re-display VTSE content as a warning.
11. **Intensity database is undocumented.** It is not adopted.

## Recommendation

**Role.** JMA is opt-in enrichment in the event detail view for Japan and nearby events. USGS stays the primary source for the map. TerraPulse never shows a JMA-only marker as a USGS event. If TerraPulse shows JMA-only events later, it must use a separate, labelled layer.

**Message types.** Ingest VXSE53 (main), VXSE52 (early hypocenter), and VXSE61 (hypocenter update). VXSE51 is optional. Do not ingest VTSE or EEW content. Store the tsunami comment code and text as context only, with a link to JMA.

**Polling cadence.**
- Poll `eqvol.xml` once every 60 s with `If-None-Match` from one server-side job. Reason: JMA publishes every minute and sets `max-age=60`. The guaranteed window is 10 minutes, so a 60 s cycle can miss up to 9 cycles without data loss.
- If the scheduler cannot run every 60 s, use any interval up to 5 minutes. Never use more than 10 minutes.
- Download each new message file one time only. Message files do not change.
- Read `eqvol_l.xml` once at start-up, after a gap of more than 10 minutes, and once every hour to reconcile.
- Estimated download: 1,440 × 18.8 KB ≈ 27 MB/day for the short feed without 304 responses, plus 24 × 254 KB ≈ 6 MB/day for the long feed. This is far below the 10 GB/day block limit.
- Browsers must not poll JMA directly. CORS allows it, but the PRD requires a server-side job.

**Matching rule.** Use the rule in section 5.4. Window [−60 s, +120 s], distance ≤ 50 km, exactly one candidate, otherwise keep unmatched.

**Shindo kept separate from magnitude.**
- Store `jma_max_intensity` as a string class ("1"…"7", "5-", "5+", "6-", "6+"). Never store it as a number on the magnitude scale.
- Show it in a separate block with the label 「震度 (JMA seismic intensity)」 and its own legend.
- Never use Shindo for marker size or marker colour of magnitude.
- Show JMA magnitude with its type ("Mj 4.7, JMA") beside the USGS value ("Mww 5.0, USGS"). Never average or replace.
- Show the JMA attribution and the "processed by TerraPulse" statement next to the JMA block.

**Historical.** Do not use JMA for MVP backfill. Consider the JMA hypocenter catalogue later for historical Japan Mj and maximum Shindo.
