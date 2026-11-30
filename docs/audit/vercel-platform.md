# Vercel platform audit (Hobby tier) for TerraPulse

- Scope: PRD sections 6, 9 and 12. The owner selected Vercel as the host. This file does not compare other hosts.
- Date of all fetches: 2026-11-30.
- Writing standard: ASD-STE100 for prose. Tables, code, limits and raw output stay as the sources give them.
- Method: Vercel docs as Markdown (`https://vercel.com/docs/<page>.md`), `vercel docs search`, and the official provider pages below.

## 0. Summary

| Question | Verdict |
| --- | --- |
| Can Vercel Hobby run a 1–5 min sync by itself? | **No.** Legacy Cron Jobs: once per day. Schedules (Beta): every 15 min at most, with a 15-min jitter window. |
| Recommended scheduler | **Upstash QStash schedule, every 2 min** (720 messages/day, Free limit is 1,000/day). Add a Vercel Schedule every 15 min as a backstop. |
| Recommended database | **Supabase Free** (Postgres + PostGIS, transaction pooler). Storage (500 MB) binds first. Fallback: Turso Free (5 GB, no PostGIS). |
| Database to avoid on Free | **Neon Free.** Polling every 1–5 min keeps compute awake. Compute use is about 186 CU-hours/month. The Free limit is 100 CU-hours. |
| Read API | Vercel CDN cache with `Cache-Control: s-maxage` + `stale-while-revalidate`. Quantize the query parameters. |
| First Vercel quota to bind | Active CPU (4 h/month). At 1-min polling, the budget is about 320 ms of CPU for each poll. |
| Account | `vercel whoami` → `kj7kunal`. `vercel teams ls` → team `kj-7` (KJ7), plan `hobby`. |
| Terms | Hobby is for "personal or non-commercial use" only. |

## 1. Hobby plan limits

### 1.1 Account check (raw output)

```
$ vercel --version
Vercel CLI 68.0.0 (native)
$ vercel whoami
kj7kunal
$ vercel teams ls
id       Team name     Plan
kj-7     KJ7           hobby
```

The account is on Hobby.

### 1.2 Limits table

| Item | Hobby limit | Source |
| --- | --- | --- |
| Cron Jobs (legacy) per project | 100 | [cron usage & pricing](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing) |
| Cron Jobs minimum interval | Once per day. A more frequent expression fails the deployment. | same |
| Cron Jobs timing precision | Per-hour (±59 min). `0 1 * * *` runs between 1:00 and 1:59. | same |
| Schedules (Beta) most frequent cron | Every 15 minutes | [schedules limits](https://vercel.com/docs/schedules/limits) |
| Schedules jitter window | Always 15 minutes | same |
| Schedules static per deployment | 100 | same |
| Schedules runs per billing period | 5,000 (scheduled + manual runs). Over the limit: Vercel skips runs until the next period. | same |
| Schedules retries | Function and path targets: no retry. Queue topic targets: retry. | [schedules concepts](https://vercel.com/docs/schedules/concepts) |
| Function max duration | 300 s default and maximum | [functions limits](https://vercel.com/docs/functions/limitations) |
| Function memory | 2 GB / 1 vCPU default and maximum | same |
| Function bundle size | 250 MB uncompressed | same |
| Request body | 4.5 MB | same |
| Active CPU | 4 CPU-hrs / month | [fluid compute pricing](https://vercel.com/docs/functions/usage-and-pricing) |
| Provisioned Memory | 360 GB-hrs / month | same |
| Function Invocations | 1,000,000 / month | same |
| CDN Requests | First 1,000,000 | [hobby plan](https://vercel.com/docs/plans/hobby) |
| Fast Data Transfer | First 100 GB | same |
| Fast Origin Transfer | First 10 GB | same |
| Runtime Cache | 1M reads / 200K writes per month (8 KB units). Pauses for the period when used up. | [pricing](https://vercel.com/docs/pricing) |
| Blob | 1 GB storage, 10,000 simple ops, 2,000 advanced ops, 10 GB transfer | [pricing](https://vercel.com/docs/pricing), [blob pricing](https://vercel.com/docs/vercel-blob/usage-and-pricing) |
| Global Config (was Edge Config) | 1 store, 1 MB max store size, 100,000 reads, 100 writes | [global config limits](https://vercel.com/docs/global-config/global-config-limits) |
| Build time per deployment | 45 min | [limits](https://vercel.com/docs/limits) |
| Build machine | 2 vCPU, 8 GB memory, 64 GB disk | [hobby plan](https://vercel.com/docs/plans/hobby) |
| Concurrent builds | 1 | [limits](https://vercel.com/docs/limits) |
| Deployments per day | 100 | same |
| Runtime logs retention | 1 hour | same |
| WAF custom rules | Up to 3 | [hobby plan](https://vercel.com/docs/plans/hobby) |
| Spend Management | Not available on Hobby | same |

### 1.3 What happens when Hobby goes over a limit

- Functions: "A paused production deployment stops serving traffic, and visitors see a `503 DEPLOYMENT_PAUSED` error." ([fluid compute pricing](https://vercel.com/docs/functions/usage-and-pricing))
- The team usually must wait 30 days. "A paused Hobby team doesn't resume on its own when that period ends." Recovery: contact Support, or transfer the projects to a Pro team. (same)
- The pause applies to **all** new and existing deployments of the team. A sync overrun therefore also stops the public site.
- Blob: "you will not be able to access Vercel Blob if limits are exceeded". The wait is 30 days. ([blob pricing](https://vercel.com/docs/vercel-blob/usage-and-pricing))
- Schedules: creation, enabling and runs are blocked until the next billing period. ([schedules limits](https://vercel.com/docs/schedules/limits))

### 1.4 Hobby usage terms

- Terms of Service §4, last updated October 19, 2026: "You shall only use the Services under a Hobby plan for your personal or non-commercial use." ([terms](https://vercel.com/legal/terms))
- §4 also says Vercel may "shut down and terminate projects or deployments using the Hobby plan without notice for any reason or no reason."
- The terms say that Vercel may use Hobby content to train AI models ("Model Training"). This does not affect public USGS data. It can affect private source code in deployments.
- The terms do not define "commercial use". The current fair-use page also has no definition. An old v2 docs page lists ads, affiliate links and donation requests as commercial. I did not verify that page as current.
- Fair use: "Scrapers" and "Proxies" are in the "Never fair use" list. Polling one official feed and storing it is not a scraper by the usual meaning. A read API that only forwards USGS responses can look like a proxy. Serve the normalized data, not raw upstream passthrough.
- Fair use: "Circumventing or otherwise misusing Vercel's limits or usage guidelines is a violation". Do not keep a function alive in a loop to poll every minute (see §4.4).

## 2. Caching for the read API

Source: [CDN cache](https://vercel.com/docs/caching/cdn-cache), [Cache-Control headers](https://vercel.com/docs/caching/cache-control-headers), [ISR](https://vercel.com/docs/incremental-static-regeneration).

### 2.1 Facts

- CDN caching is available on all plans.
- A function response is cached when it has `s-maxage=N`, optionally with `stale-while-revalidate=Z` and `stale-if-error=Z`.
- `stale-while-revalidate`: the CDN serves the cached response and updates it in the background.
- `stale-if-error`: the CDN serves a stale response when the origin returns an error. This supports PRD §6 "keep serving the last successful snapshot".
- `CDN-Cache-Control` controls Vercel and other CDNs. The browser ignores it.
- `Vercel-CDN-Cache-Control` controls only the Vercel cache. Vercel does not send it to the browser.
- If only `Cache-Control` is set, Vercel removes `s-maxage` and `stale-while-revalidate` before it sends the response to the browser.
- Cacheable only if: `GET`/`HEAD`; no `Authorization` request header; status 200/404/410/301/302/307/308; ≤ 10 MB; no `set-cookie`; no `private`/`no-cache`/`no-store`; no `Vary: *`; no `Vary: Cookie`.
- The cache is segmented by region. Each region has its own misses.
- Cache time is "best-effort and not guaranteed". Vercel can remove rarely requested entries early.
- `proxy-revalidate` is not supported.
- ISR adds a durable cache and request collapsing. "If multiple requests hit the same uncached path at once, Vercel collapses them into a single invocation." The doc says that `Cache-Control` headers alone do not give this.
- Each new deployment has its own ISR cache.

### 2.2 How this reduces invocations

- A CDN hit counts as a CDN Request. It does not count as a Function Invocation, Active CPU or Provisioned Memory.
- Recent windows (for example "last 24 h"): use `public, s-maxage=60, stale-while-revalidate=300, stale-if-error=86400`. Each region calls the function at most about once per minute for each distinct URL.
- Closed historical windows (end time before now minus 30 days): use a long `s-maxage` (for example 86400). These answers change only on rare revisions.
- Quantize the parameters. Round the bbox to a fixed grid. Round time to fixed buckets. Use a fixed magnitude step. Many viewports then use the same URL.
- Do not send `Authorization` or cookies to public read routes. Either one prevents caching.
- Static frontend assets are cached automatically for the deployment lifetime.

## 3. Storage options for a Hobby project

Vercel first-party storage on Hobby is Blob, Global Config and Runtime Cache. Vercel Postgres and Vercel KV are no longer available. They moved to Neon and Upstash in December 2024. Postgres and Redis come from the Marketplace ([storage](https://vercel.com/docs/storage), [postgres](https://vercel.com/docs/postgres), [redis](https://vercel.com/docs/redis), [marketplace storage](https://vercel.com/docs/marketplace-storage)). "Marketplace Storage Integrations are available on all plans."

| Option | Free storage | Free compute / ops | Pause / cold start | Geo | Connection from functions | Fit |
| --- | --- | --- | --- | --- | --- | --- |
| **Neon Free** ([plans](https://neon.com/docs/introduction/plans), [pricing](https://neon.com/pricing), [autoscaling](https://neon.com/docs/guides/autoscaling-guide.md)) | 1 GB per project, 20 GB total | 100 CU-hours per project/month. Min 0.25 CU, max 2 CU. Egress 5 GB/project. | Scale to zero after 5 min idle. "cannot be turned off" on Free. Over the CU-hour limit: compute suspended until next period, connections fail with SQLSTATE `53000`. | PostGIS on all plans | Serverless driver over HTTP (`neon()`) for single queries. WebSocket `Pool` only for interactive transactions. ([driver](https://neon.com/docs/serverless/serverless-driver)) | **No** for 1–5 min polling (see §5) |
| **Supabase Free** ([pricing](https://supabase.com/pricing), [free billing](https://supabase.com/docs/guides/platform/billing-on-free-plan)) | 500 MB DB per project | Shared CPU, 500 MB RAM. No compute-hour quota found. Egress 5 GB. 2 active projects. | "Free projects are paused after 1 week of inactivity." The docs do not define activity. Restore window: text says 1 year, an image says 90 days. | PostGIS: `create extension postgis`. No plan restriction stated. ([postgis](https://supabase.com/docs/guides/database/extensions/postgis)) | Transaction pooler, port 6543, IPv4. Recommended for serverless. Disable prepared statements. Pool size 1. ([connecting](https://supabase.com/docs/guides/database/connecting-to-postgres)) | **Recommended** |
| **Turso Free** ([pricing](https://turso.tech/pricing), [usage](https://docs.turso.tech/help/usage-and-billing)) | 5 GB | 500M rows read, 10M rows written per month. 100 DBs. | No pause rule found. Over-limit on Free: not documented. On quota plans queries fail with `BLOCKED`. | No PostGIS (SQLite/libSQL). Use B-tree indexes on time and lat/lon. | libSQL SDK. Transport and env names not verified. | Fallback when storage > 500 MB |
| **Upstash Redis Free** ([pricing](https://upstash.com/pricing/redis)) | 256 MB (page also says 250 MB) | 500K commands/month, 10 GB bandwidth, 1 DB | Not documented | Redis GEO commands exist. I did not verify them for this audit. | HTTP/REST | Cache or lock only. Not the system of record. |
| **Vercel Blob** | 1 GB | 10,000 simple / 2,000 advanced ops per month | Blocked for 30 days on overrun | n/a | SDK | Optional: precomputed historical snapshots. Too few ops for per-poll writes. |
| **Global Config** | 1 MB, 1 store | 100,000 reads, 100 writes per month | n/a | n/a | SDK | Feature flags only. 100 writes cannot hold sync state. |

### 3.1 Recommendation: Supabase Free

1. Supabase Free has no documented compute-hour quota. A 2-min sync does not use up a compute allowance.
2. Supabase Free has no scale-to-zero. The read API does not get database cold starts.
3. Postgres fits the PRD §8 model: events, source records, links, revision audit and sync runs, with foreign keys and transactions.
4. PostGIS supports viewport queries and server-side clustering.
5. The transaction pooler suits short-lived function connections.

Conditions:
- Keep the DB below 500 MB. Do not store raw payloads in the DB. Store a hash and the USGS detail URL (PRD allows a "reproducible source payload reference").
- Write a revision row only when a meaningful field changes.
- Keep sync-run rows for 30 days. Keep daily aggregates after that.
- Measure the footprint after the first backfill slice. If the projected size is more than 400 MB, move to Turso Free or to Supabase Pro.

## 4. Scheduling the sync

### 4.1 Options compared

| Option | Min interval | Free quota | Reliability (documented) | Auth to ingest route | Source |
| --- | --- | --- | --- | --- | --- |
| Vercel Cron Jobs (legacy), Hobby | 1 day | included | ±59 min | `CRON_SECRET` as `Authorization: Bearer` | [cron usage](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing) |
| Vercel Schedules (Beta), Hobby | 15 min | 5,000 runs/period | 15-min jitter. Late runs delivered until expiry. Duplicates possible. No retry for path/function targets. | Function target: no public URL. Path target: `CRON_SECRET`. | [schedules](https://vercel.com/docs/schedules), [limits](https://vercel.com/docs/schedules/limits), [concepts](https://vercel.com/docs/schedules/concepts) |
| Vercel Cron / Schedules, **Pro** | 1 min (1-min jitter for Schedules) | $20/month platform fee, includes $20 usage credit | Per-minute | same | [pro plan](https://vercel.com/docs/plans/pro-plan) |
| **Upstash QStash schedule**, Free | `* * * * *` is supported | 1,000 messages/day, 10 active schedules, 10 parallel | "soft limits". Retries count as messages. First trigger can take up to 60 s to load. | JWT in `Upstash-Signature`. Verify with `Receiver.verify({ body, signature, url })` on the raw body. | [qstash pricing](https://upstash.com/pricing/qstash), [schedules](https://upstash.com/docs/qstash/features/schedules), [signature](https://upstash.com/docs/qstash/howto/signature) |
| GitHub Actions `schedule` | 5 min | Public repo: free. Private repo: $12/month included; Linux $0.006/min; each job rounds up to 1 min. Blocked when included usage ends and no payment method exists. | "can be delayed during periods of high loads". Start of every hour is high load. "some queued jobs may be dropped". Public repos: disabled after 60 days without activity. | Repository secret as a bearer token | [events](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows), [billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions), [runner pricing](https://docs.github.com/en/billing/reference/actions-runner-pricing) |
| cron-job.org | 1 min | Free, no job cap | "we cannot give a promise or a guarantee on punctuality". 30 s timeout. Disabled after > 25 failures. | Custom headers; HTTP basic auth | [faq](https://cron-job.org/en/faq/) |
| Cloudflare Workers Cron Trigger, Free | PRD says 1-min expression supported (not re-checked) | 100,000 requests/day, 5 Cron Triggers, 10 ms CPU per invocation | Not checked | Worker secret as bearer token | [workers limits](https://developers.cloudflare.com/workers/platform/limits/) |

### 4.2 Recommended scheduler

- **Primary:** QStash schedule `*/2 * * * *` → `POST /api/ingest/usgs` on the production domain.
  - 720 messages/day. This leaves 280/day for retries under the 1,000/day Free limit.
  - USGS updates the feed every minute. Expected freshness is about 2–3 min. This meets the 1–5 min target.
- **Backstop:** Vercel Schedule every 15 min, function target, same ingest code.
  - About 2,976 runs/month. The Hobby limit is 5,000.
  - If QStash fails, freshness becomes ≤ 30 min. The sync does not stop.
- **Do not use** GitHub Actions on the private repo. A 5-min schedule needs about 8,928 job-minutes/month, about $53.57. The included value is $12.
- **1-min option:** QStash pay-as-you-go costs $1 per 100K messages. 44,640 messages/month costs about $0.45. A card is necessary.

### 4.3 Security for the ingest endpoint

1. Accept only `POST`. Return 405 for other methods.
2. Verify the QStash JWT (`Upstash-Signature`) on the raw body. Check `iss`, `sub` (route URL), `exp`, `nbf` and the body hash.
3. For the Vercel backstop, use a function target. It has no public URL and gets no `CRON_SECRET`. If you use a path target, compare `Authorization` with `Bearer ${CRON_SECRET}`.
4. `CRON_SECRET`: at least 16 random characters. Vercel captures it at build time. Redeploy to rotate it.
5. Make the run idempotent. Upsert on `(source, source_event_id)`. Record the run ID (`ce-id` / execution ID, or QStash message ID).
6. Take a DB advisory lock or a lease row. Two triggers can overlap, and Schedules can deliver duplicates.
7. Send `Cache-Control: no-store` on the ingest route.

### 4.4 Rejected: one long function that polls every minute

- Idea: a 15-min Schedule starts a function that loops for 300 s.
- Memory: 2 GB × 300 s × 2,976 runs ≈ 496 GB-hrs. The Hobby limit is 360 GB-hrs.
- Coverage: it covers only 5 of every 15 minutes.
- Terms: it can count as "Circumventing ... Vercel's limits".

## 5. Budget sketch

Assumptions. These are estimates, not measurements:
- One USGS feed. Conditional GET (`If-Modified-Since`/`ETag`).
- Ingest instance alive about 2 s per poll at 2 GB.
- About 100 ms Active CPU per poll.
- 31-day month.
- Read load: 50,000 API requests/month with 10% CDN misses (5,000 invocations, about 50 ms CPU each).
- 1–5 KB written per poll, from the brief.

| Quota | Limit | 1-min | 2-min (recommended) | 5-min |
| --- | --- | --- | --- | --- |
| Polls / month | — | 44,640 | 22,320 | 8,928 |
| Vercel invocations (polls + misses) | 1,000,000 | 49,640 | 27,320 | 13,928 |
| Vercel Active CPU | 4 h | ~1.31 h | ~0.69 h | ~0.32 h |
| Vercel Provisioned Memory | 360 GB-h | ~49.6 GB-h | ~24.8 GB-h | ~9.9 GB-h |
| Vercel CDN Requests (API + ingest only) | 1,000,000 | ~95K | ~72K | ~59K |
| QStash messages / day | 1,000 | **1,440 (over)** | 720 | 288 |
| Neon CU-hours (0.25 CU, never idle 5 min) | 100 | **~186 (over)** | **~186 (over)** | **~186 (over)** |
| DB growth at 1–5 KB/poll | Supabase 500 MB | **45–223 MB/month** | 22–112 MB/month | 9–45 MB/month |
| Turso rows written (~10 rows/poll) | 10M | ~0.45M | ~0.22M | ~0.09M |

Break-even: at 1-min polling, Active CPU allows about 320 ms per poll in total (14,400 s ÷ 44,640). Measure the real CPU per poll.

Which quota binds first:
1. **Neon Free compute.** It binds at any cadence of 5 min or less. Compute stops about day 16 of the month.
2. **QStash Free at 1-min.** 1,440/day is more than 1,000/day.
3. **Supabase 500 MB.** It binds if append-only rows (sync logs, revisions, raw payloads) grow without pruning. At 5 KB/poll and 1-min polling, the DB fills in about 2 months.
4. **Vercel Active CPU.** It binds if parsing is heavy or the CDN hit rate is low.

First paid thresholds:

| Item | Price | Fallback when the free quota is used up |
| --- | --- | --- |
| QStash pay-as-you-go | $1 per 100K messages (1-min ≈ $0.45/month) | Free: soft limit, then possible HTTP 429 |
| Turso Developer | $4.99/month | Free: not documented |
| Vercel Pro | $20/month incl. $20 credit; on-demand after that; Spend Management can pause projects | Hobby: deployments paused (503) for about 30 days; no automatic resume |
| Supabase Pro | from $25/month; spend cap on by default | Free: not documented on the pages read |
| Neon Launch | $0.106/CU-h + $0.35/GB-month (≈ $19.7/month compute at 186 CU-h) | Free: compute suspended until next period |

## 6. Recommended free-tier topology

```
QStash schedule */2 (primary) ─┐
Vercel Schedule */15 (backstop) ┴─► POST /api/ingest/usgs  (Vercel Function, Node, maxDuration ≤ 60 s)
                                        │  verify signature / private target
                                        │  conditional GET USGS feed (ETag / If-Modified-Since)
                                        │  advisory lock → upsert events, source records,
                                        │  revision rows on change, sync_run row
                                        ▼
                               Supabase Free Postgres + PostGIS
                               (transaction pooler :6543, pool size 1)
                                        ▲
GET /api/events?t0&t1&bbox&minmag ──────┘  (Vercel Function, quantized params,
   Cache-Control: public, s-maxage=60,        long s-maxage for closed historical windows)
   stale-while-revalidate=300, stale-if-error=86400
                                        ▲
Static frontend (Vercel CDN) ───────────┘  map + timeline; fetches only the selected window
GET /api/status → last_successful_fetch_at, last_attempt_at, newest event age (s-maxage=30)
```

## 7. Risks and what breaks first

1. **Hobby overrun stops the whole site.** A paused Hobby team serves `503 DEPLOYMENT_PAUSED` on all deployments. It does not resume by itself. Hobby has no Spend Management. Set usage alerts and monitor the Usage page weekly.
2. **Commercial-use clause.** Ads, donations or sponsorship can make the project commercial. Then Pro ($20/month) is necessary.
3. **Schedules is Beta.** Vercel says limits "may change before general availability".
4. **Storage growth on Supabase Free.** Sync logs and revisions are the largest growth. Prune them and measure them.
5. **Supabase inactivity pause.** The docs do not define activity. A 2-min write loop probably counts as activity. This is not verified.
6. **Two third-party schedulers have no SLA on Free.** QStash limits are "soft". cron-job.org gives no guarantee. Keep the Vercel 15-min backstop and the freshness UI from PRD §6.
7. **Regional CDN misses.** Each region fills its own cache. Quantize parameters to keep the hit rate high.
8. **Runtime logs last 1 hour on Hobby.** Store each sync run in the DB. Do not depend on Vercel logs for debugging.
9. **Hobby content and model training.** The terms allow Vercel to train models on Hobby content. Do not deploy secrets in code.

## 8. Gaps (not verified)

- Vercel CDN cache key: I did not read the purge page. Confirm that the query string is part of the key.
- Supabase Free: behaviour on quota overrun, and the definition of "activity".
- Turso Free: behaviour on quota overrun; SDK transport (HTTP or WebSocket) and env names.
- Upstash Redis Free: overrun and inactivity behaviour.
- QStash: whether each scheduled delivery counts as one message (probable, not stated on the schedules page).
- Cloudflare Cron: 1-min support and whether crons run after the daily request limit.
- Vercel Hobby: whether a function can set memory below 2 GB (the docs say only Pro/Enterprise can set the default).
- All CPU, memory and size numbers in §5 are estimates. Measure them in Stage 0.

## 9. Notes on sources

- Two Supabase docs pages contained text addressed to AI agents. The text asked for a feedback report to Supabase. I ignored it and sent nothing.
- The Vercel fair-use Markdown export has empty "fair use" lists. I took the list items from the HTML page.
