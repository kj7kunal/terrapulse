import type { EventColumns } from '../shared/contract.ts'

export interface Query { start: string; end: string; minmag: number }
export interface NormalizedQuery { query: Query; requestedMinmag: number }
export type Fetch = (url: string, init?: { headers?: Record<string, string> }) => Promise<Response>

export class QueryError extends Error {}
export class UpstreamError extends Error {
  constructor(message: string, readonly status?: number) { super(message) }
}

const DAY = 86_400_000
const MIN_START = '1900-01-01'
const FDSN = 'https://earthquake.usgs.gov/fdsnws/event/1/query'
const USER_AGENT = 'TerraPulse/0.1 (hobby project)'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
function parseDay(s: string, name: string): number {
  if (!DATE_RE.test(s)) throw new QueryError(`${name} must be YYYY-MM-DD`)
  const ms = Date.parse(`${s}T00:00:00Z`)
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== s) throw new QueryError(`${name} is not a valid date`)
  return ms
}
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const addYears = (ms: number, n: number) => { const d = new Date(ms); d.setUTCFullYear(d.getUTCFullYear() + n); return d.getTime() }

export function magFloor(startMs: number, endMs: number): number {
  if (endMs <= addYears(startMs, 1)) return 4.0
  if (endMs <= addYears(startMs, 10)) return 5.0
  if (endMs <= addYears(startMs, 50)) return 6.0
  return 6.5
}

export function normalizeQuery(
  params: { start?: string | null; end?: string | null; minmag?: string | number | null },
  now: Date = new Date(),
): NormalizedQuery {
  const tomorrow = Math.floor(now.getTime() / DAY) * DAY + DAY
  const minStart = parseDay(MIN_START, 'start')
  const endRaw = params.end ? parseDay(params.end, 'end') : tomorrow
  const startRaw = params.start ? parseDay(params.start, 'start') : endRaw - 30 * DAY
  const end = Math.min(Math.max(endRaw, minStart), tomorrow)
  const start = Math.min(Math.max(startRaw, minStart), tomorrow)
  if (!(start < end)) throw new QueryError('start must be before end')

  let req = 5
  if (params.minmag !== undefined && params.minmag !== null && params.minmag !== '') {
    req = Number(params.minmag)
    if (!Number.isFinite(req)) throw new QueryError('minmag must be a number')
  }
  const requestedMinmag = Math.min(9, Math.max(2.5, Math.round(req * 2) / 2))
  const minmag = Math.max(requestedMinmag, magFloor(start, end))
  return { query: { start: day(start), end: day(end), minmag }, requestedMinmag }
}

interface Feature {
  id: string
  properties?: { time?: number | null; updated?: number | null; mag?: number | null; magType?: string | null; place?: string | null; status?: string | null; tsunami?: number | null }
  geometry?: { coordinates?: Array<number | null> } | null
}

export function buildUrl(start: string, end: string, minmag: number): string {
  return `${FDSN}?format=geojson&eventtype=earthquake&orderby=time-asc&starttime=${start}&endtime=${end}&minmagnitude=${minmag}`
}

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 19)

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** One request; on HTTP 429/503 waits Retry-After (cap 3 s, default 1 s) and retries once. */
async function request(url: string, f: Fetch): Promise<Response> {
  const init = { headers: { 'User-Agent': USER_AGENT } }
  const res = await f(url, init)
  if (res.status !== 429 && res.status !== 503) return res
  const ra = Number(res.headers.get('Retry-After'))
  const wait = res.headers.get('Retry-After') !== null && Number.isFinite(ra) && ra >= 0 ? Math.min(ra, 3) : 1
  await sleep(wait * 1000)
  return f(url, init)
}

async function fetchChunk(start: string, end: string, minmag: number, f: Fetch): Promise<Feature[]> {
  const res = await request(buildUrl(start, end, minmag), f)
  if (res.ok) {
    const body = (await res.json()) as { features?: Feature[] }
    return body.features ?? []
  }
  const text = await res.text().catch(() => '')
  if (res.status === 400 && text.includes('exceeds search limit')) {
    const s = Date.parse(start.length === 10 ? `${start}T00:00:00Z` : `${start}Z`)
    const e = Date.parse(end.length === 10 ? `${end}T00:00:00Z` : `${end}Z`)
    const mid = Math.floor((s + e) / 2 / 1000) * 1000
    if (mid <= s || mid >= e) throw new UpstreamError('USGS result limit exceeded on an indivisible window', 400)
    const a = await fetchChunk(start, iso(mid), minmag, f)
    const b = await fetchChunk(iso(mid), end, minmag, f)
    return a.concat(b)
  }
  throw new UpstreamError(`USGS returned HTTP ${res.status}`, res.status)
}

export function toColumns(features: Feature[]): EventColumns {
  const byId = new Map<string, Feature>()
  for (const f of features) if (f.id && !byId.has(f.id)) byId.set(f.id, f)
  const rows = [...byId.values()]
    .filter((f) => f.properties?.time != null && f.geometry?.coordinates?.[0] != null && f.geometry.coordinates[1] != null)
    .sort((a, b) => a.properties!.time! - b.properties!.time!)
  const cols: EventColumns = { id: [], t: [], lat: [], lon: [], depth: [], mag: [], magType: [], place: [], status: [], tsunami: [], updated: [] }
  for (const f of rows) {
    const p = f.properties!, c = f.geometry!.coordinates!
    cols.id.push(f.id)
    cols.t.push(p.time!)
    cols.lon.push(c[0]!)
    cols.lat.push(c[1]!)
    cols.depth.push(c[2] ?? null)
    cols.mag.push(p.mag ?? null)
    cols.magType.push(p.magType ?? null)
    cols.place.push(p.place ?? null)
    cols.status.push(p.status ?? 'automatic')
    cols.tsunami.push(p.tsunami ?? 0)
    cols.updated.push(p.updated ?? p.time!)
  }
  return cols
}

export async function fetchEvents(query: Query, fetchImpl: Fetch = fetch as Fetch): Promise<EventColumns> {
  return toColumns(await fetchChunk(query.start, query.end, query.minmag, fetchImpl))
}
