# Backend evidence for TerraPulse

Checked on 2026-11-30. Raw pages are saved in the session scratchpad folder `arch-be/`.
Items marked "not verified" could not be confirmed from official sources within the research budget.

## 1. Vercel Schedules (Beta) function target

| Fact | Value | Source URL | Date |
| --- | --- | --- | --- |
| Status | Schedules are in Beta on all plans. | https://vercel.com/docs/schedules | 2026-11-30 |
| Declaration in `vercel.json` | Add a `schedules` object. Each entry has `schedule` (cron) and `function` (build-output path, for example `api/cleanup`). | https://vercel.com/docs/schedules/configuration | 2026-11-30 |
| Trigger on the function | Add `"experimentalTriggers": [{ "type": "schedule/v1beta" }]` under `functions` for the source file. It must be the only trigger. | https://vercel.com/docs/schedules/configuration | 2026-11-30 |
| Target types | A schedule sets exactly one of `function`, `path`, or `topic`. | https://vercel.com/docs/schedules/configuration | 2026-11-30 |
| Function identifier | The path under `.vercel/output/functions` without `.func`. `api/cleanup.ts` becomes `api/cleanup`. Run `vercel build` to find it. | https://vercel.com/docs/schedules/configuration | 2026-11-30 |
| Handler code | `export const POST = handleSchedule(async (metadata, request) => {...})` from `@vercel/schedules`. The docs example is `api/cleanup.ts`. | https://vercel.com/docs/schedules/handle-runs | 2026-11-30 |
| Public URL | None. The trigger makes the function private and only the Vercel scheduler can invoke it. | https://vercel.com/docs/schedules/configuration | 2026-11-30 |
| Path target (contrast) | A path target calls a public route and needs a secret. | https://vercel.com/docs/schedules/handle-runs | 2026-11-30 |
| Plain `/api/*.ts` Vercel Functions | Works. This is the documented example. | https://vercel.com/docs/schedules/quickstart | 2026-11-30 |
| Next.js Route Handlers | Not verified. The docs name no Next.js example. They say to run `vercel build` to find identifiers for other frameworks. | https://vercel.com/docs/schedules/configuration | 2026-11-30 |
| Vite SPA plus `/api` | Not verified. The `/api/*.ts` pattern is the same as the plain-function case. | https://vercel.com/docs/schedules/quickstart | 2026-11-30 |
| Runtime | The docs example shows `nodejs22.x` in `.vc-config.json`. Edge support for a function target is not verified. | https://vercel.com/docs/schedules/configuration | 2026-11-30 |
| Hobby cron limit | Shortest interval is 15 minutes. Hobby always has a 15-minute jitter window. | https://vercel.com/docs/schedules/limits | 2026-11-30 |
| Hobby run quota | 5,000 runs per billing period. A 15-minute schedule uses about 2,880 runs in 30 days. | https://vercel.com/docs/schedules/limits | 2026-11-30 |
| Hobby schedule count | Up to 100 static schedules per deployment. | https://vercel.com/docs/schedules/limits | 2026-11-30 |
| Maximum duration on Hobby | The function limit applies: 300 seconds. A schedule-specific cap is not verified. | https://vercel.com/docs/functions/limitations | 2026-11-30 |

## 2. Vercel Functions on Hobby

| Fact | Value | Source URL | Date |
| --- | --- | --- | --- |
| Default duration (Fluid compute) | 300 seconds. | https://vercel.com/docs/functions/limitations | 2026-11-30 |
| Maximum duration (Fluid compute) | 300 seconds on Hobby. | https://vercel.com/docs/functions/limitations | 2026-11-30 |
| Set duration in code | `export const maxDuration = 5;` in the function file. | https://vercel.com/docs/functions/configuring-functions/duration | 2026-11-30 |
| Fluid compute default | Enabled by default for new projects. | https://vercel.com/docs/functions/limitations | 2026-11-30 |
| Maximum memory on Hobby | 2 GB. | https://vercel.com/docs/functions/limitations | 2026-11-30 |
| Node.js versions | 26.x (default), 24.x, and 22.x. The page shows `last_updated: 2026-02-27`. | https://vercel.com/docs/functions/runtimes/node-js/node-js-versions | 2026-11-30 |
| Runtimes offered | Node.js and Edge. | https://vercel.com/docs/functions/runtimes | 2026-11-30 |
| Default cache header | `cache-control: public, max-age=0, must-revalidate`. The CDN does not cache. | https://vercel.com/docs/caching/cache-control-headers | 2026-11-30 |
| `Cache-Control` on responses | The CDN honours `s-maxage`, `stale-while-revalidate`, and `stale-if-error` from function responses. | https://vercel.com/docs/caching/cache-control-headers | 2026-11-30 |
| `CDN-Cache-Control` | Works like `Cache-Control` but only the CDN uses it. `Vercel-CDN-Cache-Control` also exists. | https://vercel.com/docs/caching/cache-control-headers | 2026-11-30 |
| Next.js Route Handler specifics | Not verified. The page speaks of function responses in general. | https://vercel.com/docs/caching/cache-control-headers | 2026-11-30 |

## 3. Supabase Free

| Fact | Value | Source URL | Date |
| --- | --- | --- | --- |
| PostGIS install | `create extension postgis with schema extensions;` or enable it in the dashboard. | https://supabase.com/docs/guides/database/extensions/postgis | 2026-11-30 |
| PostGIS on Free plan | The page shows no plan restriction. An explicit Free-plan statement is not verified. | https://supabase.com/docs/guides/database/extensions/postgis | 2026-11-30 |
| Transaction pooler port | 6543. String form: `postgres.[PROJECT-REF]@[POOLER-HOST]:6543/postgres`. | https://supabase.com/docs/guides/database/connecting-to-postgres | 2026-11-30 |
| Prepared statements | The shared pooler does not support them in transaction mode. Pipelining is also unsupported. | https://supabase.com/docs/guides/database/connecting-to-postgres | 2026-11-30 |
| `postgres` (postgres.js) fix | Set `prepare: false`. The docs example also sets `max: 1` and `ssl: 'require'`. | https://supabase.com/docs/guides/database/connecting-to-postgres | 2026-11-30 |
| `pg` fix | Do not use named queries. Do not pass a `name` field in the query config. | https://supabase.com/kb/troubleshooting/disabling-prepared-statements-qL8lEL | 2026-11-30 |
| Inactivity pause | Supabase may pause Free projects with "low activity in a 7-day period". | https://supabase.com/docs/guides/deployment/going-into-prod | 2026-11-30 |
| What counts as activity | Not verified. No official definition found. | https://supabase.com/docs/guides/deployment/going-into-prod | 2026-11-30 |
| Restore window | 1 year from Studio after a pause. | https://supabase.com/docs/guides/platform/upgrading | 2026-11-30 |
| Database connections (Nano, Free) | 60 direct connections. | https://supabase.com/docs/guides/platform/compute-and-disk | 2026-11-30 |
| Pooler clients (Nano, Free) | 200 maximum clients. Default pool size is 15. | https://supabase.com/docs/guides/platform/compute-and-disk | 2026-11-30 |
| Free plan size and projects | 500 MB database, 2 active projects, 5 GB egress. | https://supabase.com/pricing | 2026-11-30 |

## 4. Database drivers

| Package | Version | Licence | Fit for short-lived functions with the transaction pooler | Source URL | Date |
| --- | --- | --- | --- | --- | --- |
| `postgres` (postgres.js) | 4.2.0 | Unlicense | Small and fast. Needs `prepare: false` and `max: 1`. Supabase documents this exact setup. | https://registry.npmjs.org/postgres | 2026-11-30 |
| `pg` | 8.23.1 | MIT | Works. Avoid named queries. Pool management in serverless needs care. | https://registry.npmjs.org/pg | 2026-11-30 |
| `@supabase/supabase-js` | 2.119.2 | MIT | Uses the REST Data API, not SQL. Poor fit for PostGIS upserts and needs RLS. | https://registry.npmjs.org/@supabase/supabase-js | 2026-11-30 |
| `drizzle-orm` | 0.45.4 | Apache-2.0 | Typed query layer over postgres.js. Supabase lists it with `prepare: false`. Still pre-1.0. | https://registry.npmjs.org/drizzle-orm | 2026-11-30 |
| `kysely` | 0.29.9 | MIT | Typed SQL builder with no runtime magic. Needs a dialect driver such as `pg`. Still pre-1.0. | https://registry.npmjs.org/kysely | 2026-11-30 |

## 5. Upstash QStash

| Fact | Value | Source URL | Date |
| --- | --- | --- | --- |
| `@upstash/qstash` version | 2.13.0, licence MIT. | https://registry.npmjs.org/@upstash/qstash | 2026-11-30 |
| Next.js App Router verify | `verifySignatureAppRouter` from `@upstash/qstash/nextjs` wraps a Route Handler. It reads the signing keys from environment variables. | https://upstash.com/docs/qstash/quickstarts/vercel-nextjs | 2026-11-30 |
| Export confirmed in package | The 2.13.0 package exports `./nextjs`, `./hono`, `./h3`, `./nuxt`, `./svelte`, `./solidjs`, and `./cloudflare`. | https://registry.npmjs.org/@upstash/qstash | 2026-11-30 |
| Framework-neutral verify | `new Receiver({ currentSigningKey, nextSigningKey })`, then `receiver.verify` with the `upstash-signature` header and the raw body text. | https://upstash.com/docs/qstash/howto/signature | 2026-11-30 |
| Raw body rule | Use the body string as received. Do not re-serialise parsed JSON. | https://upstash.com/docs/qstash/howto/signature | 2026-11-30 |
| Schedule creation | `client.schedules.create({ destination, cron })` in code, the Upstash Console, or the REST API (`Upstash-Cron` header). | https://upstash.com/docs/qstash/features/schedules | 2026-11-30 |
| Versionable config | Yes, with code. A stable `scheduleId` makes `schedules.create` update an existing schedule. Run it from a script in the repo. The console route is not versionable. | https://upstash.com/docs/qstash/features/schedules | 2026-11-30 |

## 6. Testing

| Package | Version | Licence | Source URL | Date |
| --- | --- | --- | --- | --- |
| `vitest` | 5.1.2 | MIT | https://registry.npmjs.org/vitest | 2026-11-30 |
| `@playwright/test` | 1.65.1 | Apache-2.0 | https://registry.npmjs.org/@playwright/test | 2026-11-30 |

## Recommendation

**App framework fit for the function target.** Use a Vite SPA with plain `api/*.ts` Vercel Functions on Node.js.
This is the only pattern the Schedules docs show end to end. Next.js Route Handler support is not verified.
Run `vercel build` locally to confirm the identifier before relying on any other layout.

**DB driver and access layer.** Use `postgres` (postgres.js) with `prepare: false` and `max: 1` on the port 6543 pooler.
Add `drizzle-orm` for typed upserts and write PostGIS expressions with `sql` templates.
Supabase documents this exact combination. The package is small and starts fast in short-lived functions.
Kysely is a valid alternative but needs the `pg` dialect.

**QStash verification method.** Use `Receiver` with the raw request body in the `api/*.ts` handler.
It works in any framework and avoids a Next.js-only import.
Use `verifySignatureAppRouter` only if the team picks Next.js later.
Store schedule creation in a repo script with a fixed `scheduleId` so the config stays versioned.
