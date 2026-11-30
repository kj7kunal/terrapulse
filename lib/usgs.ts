import type { EventColumns } from '../shared/contract.ts'

export type Bbox = [number, number, number, number] // west, south, east, north (degrees); east may exceed 180 across the dateline
export interface Query { start: string; end: string; minmag: number; bbox?: Bbox }
export interface NormalizedQuery { query: Query; requestedMinmag: number }
export type Fetch = (url: string, init?: { headers?: Record<string, string> }) => Promise<Response>

export class QueryError extends Error {}
export class UpstreamError extends Error {
  constructor(message: string, readonly status?: number) { super(message) }
}

const DAY = 86_400_000
const MIN_START = '1900-01-01'
const FDSN = 'https://earthquake.usgs.gov/fdsnws/event/1/query'
/** Max events we ask USGS for in one query; the magnitude threshold rises until the count fits. */
export const EVENT_BUDGET = 20000

const DAY_MS = 86_400_000
/**
 * Starting magnitude for GLOBAL queries (no bbox) on long windows. USGS needs ~4.7 s and 13 MB for
 * global 10-year M5 but ~2.3 s and 3.7 MB for M5.5 (measured 2026-11-30), so long global windows
 * start higher. Area (bbox) queries start at the requested magnitude. The adaptive step-up still applies.
 */
export function globalStartMinmag(q: Query): number {
  if (q.bbox) return q.minmag
  const years = (Date.parse(q.end) - Date.parse(q.start)) / DAY_MS / 365.25
  const prior = years > 5 ? 5.5 : years > 1 ? 5.0 : 2.5
  return Math.max(q.minmag, prior)
}
const GRID = 5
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

const quantLo = (v: number) => Math.floor(v / GRID) * GRID
const quantHi = (v: number) => Math.ceil(v / GRID) * GRID

/** Parses "west,south,east,north"; quantizes outward to a 5 degree grid. East < west means the box crosses the dateline (east + 360). */
export function parseBbox(raw: string): Bbox {
  const parts = raw.split(',')
  if (parts.length !== 4 || parts.some((p) => p.trim() === '')) throw new QueryError('bbox must be west,south,east,north')
  const [w, s, e0, n] = parts.map(Number)
  if (![w, s, e0, n].every(Number.isFinite)) throw new QueryError('bbox values must be numbers')
  if (s < -90 || s > 90 || n < -90 || n > 90) throw new QueryError('bbox latitude must be within [-90, 90]')
  if (!(s < n)) throw new QueryError('bbox south must be less than north')
  if (w < -180 || w > 180) throw new QueryError('bbox west must be within [-180, 180]')
  if (e0 < -180 || e0 > 360) throw new QueryError('bbox east must be within [-180, 360]')
  const e = e0 < w ? e0 + 360 : e0
  if (e > 360) throw new QueryError('bbox east must be within [-180, 360]')
  if (e === w) throw new QueryError('bbox west and east must differ')
  const south = Math.max(-90, quantLo(s)), north = Math.min(90, quantHi(n))
  const west = quantLo(w), east = quantHi(e)
  if (east - west >= 360) return [-180, south, 180, north]
  return [west, south, east, north]
}

export function normalizeQuery(
  params: { start?: string | null; end?: string | null; minmag?: string | number | null; bbox?: string | null },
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
  const query: Query = { start: day(start), end: day(end), minmag: requestedMinmag }
  if (params.bbox) query.bbox = parseBbox(params.bbox)
  return { query, requestedMinmag }
}

interface Feature {
  id: string
  properties?: { time?: number | null; updated?: number | null; mag?: number | null; magType?: string | null; place?: string | null; status?: string | null; tsunami?: number | null }
  geometry?: { coordinates?: Array<number | null> } | null
}

const bboxParams = (b?: Bbox) => (b ? `&minlatitude=${b[1]}&maxlatitude=${b[3]}&minlongitude=${b[0]}&maxlongitude=${b[2]}` : '')

export function buildUrl(start: string, end: string, minmag: number, bbox?: Bbox): string {
  return `${FDSN}?format=geojson&eventtype=earthquake&orderby=time-asc&starttime=${start}&endtime=${end}&minmagnitude=${minmag}${bboxParams(bbox)}`
}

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

/** Thrown by `queryOnce` when USGS refuses a query for matching more than the search limit. */
class OverLimit extends Error { constructor(readonly total: number) { super('over limit') } }

async function queryOnce(q: Query, minmag: number, f: Fetch): Promise<Feature[]> {
  const res = await request(buildUrl(q.start, q.end, minmag, q.bbox), f)
  if (res.ok) return ((await res.json()) as { features?: Feature[] }).features ?? []
  const text = await res.text().catch(() => '')
  if (res.status === 400 && text.includes('exceeds search limit')) {
    const n = Number(/(\d+)\s+matching events exceeds search limit/.exec(text)?.[1])
    if (!Number.isFinite(n)) throw new UpstreamError('USGS over-limit response not understood', 400)
    throw new OverLimit(n)
  }
  throw new UpstreamError(`USGS returned HTTP ${res.status}`, res.status)
}

const floorHalf = (x: number) => Math.floor(x * 2) / 2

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

/**
 * Fetches at the requested magnitude (one request when it fits USGS's limit). When USGS reports N matching events
 * over the limit, raises the threshold by the Gutenberg-Richter estimate (b about 1: +1 magnitude is about 10x
 * fewer events), floored to 0.5 and at least +0.5, then adds +0.5 per further over-limit reply, at most 3 times.
 * Clamped to M9.
 */
export async function fetchEvents(query: Query, fetchImpl: Fetch = fetch as Fetch): Promise<{ events: EventColumns; minmag: number }> {
  const start = globalStartMinmag(query)
  let m = start
  let extra = 0
  for (;;) {
    try {
      return { events: toColumns(await queryOnce(query, m, fetchImpl)), minmag: m }
    } catch (e) {
      if (!(e instanceof OverLimit) || m >= 9 || (m !== start && extra >= 3)) throw e instanceof OverLimit ? new UpstreamError('USGS result limit exceeded', 400) : e
      if (m === start) m = Math.min(9, m + Math.max(0.5, floorHalf(Math.log10(e.total / EVENT_BUDGET))))
      else { m = Math.min(9, m + 0.5); extra++ }
    }
  }
}
