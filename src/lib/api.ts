import type { ApiError, EventsResponse } from '../../shared/contract'
import type { FeatureCollection, Point } from 'geojson'
import { bisectLeft, bisectRight } from 'd3-array'
import { depthBand, type DepthBand } from './quake'
import { DAY_MS, isoDateUTC } from './time'

export interface QuakeProps { i: number; id: string; t: number; mag: number | null; band: DepthBand }
export type QuakeCollection = FeatureCollection<Point, QuakeProps>

export interface Prepared {
  times: number[] // sorted ascending (contract guarantees it)
  bands: DepthBand[]
  byId: Map<string, number>
  fc: QuakeCollection // feature id === array index, used for feature-state
}

export function prepare(data: EventsResponse): Prepared {
  const e = data.events
  const bands = e.depth.map((d) => depthBand(d))
  const byId = new Map<string, number>()
  const features: QuakeCollection['features'] = []
  for (let i = 0; i < e.id.length; i++) {
    byId.set(e.id[i], i)
    features.push({
      type: 'Feature',
      id: i,
      geometry: { type: 'Point', coordinates: [e.lon[i], e.lat[i]] },
      properties: { i, id: e.id[i], t: e.t[i], mag: e.mag[i], band: bands[i] },
    })
  }
  return { times: e.t, bands, byId, fc: { type: 'FeatureCollection', features } }
}

export class BusyError extends Error {}

export interface FetchResult { data: EventsResponse; mock: boolean }

/** GET /api/events. In dev, falls back to a local mock while the API is not there yet (or with ?mock=1). */
export async function fetchEvents(start: number, end: number, minmag: number, bbox: string | null, signal: AbortSignal): Promise<FetchResult> {
  const useMock = async (): Promise<FetchResult> => {
    const { mockEvents } = await import('./mock')
    return { data: mockEvents(start, end, minmag), mock: true }
  }
  if (import.meta.env.DEV && new URLSearchParams(window.location.search).has('mock')) return useMock()

  // The API works in whole UTC days with an exclusive end; the exact window is trimmed client-side below.
  const qs = new URLSearchParams({
    start: isoDateUTC(Math.floor(start / DAY_MS) * DAY_MS),
    end: isoDateUTC(Math.ceil(end / DAY_MS) * DAY_MS),
    minmag: String(minmag),
  })
  if (bbox) qs.set('bbox', bbox)
  let res: Response
  try {
    res = await fetch(`/api/events?${qs}`, { signal })
  } catch (err) {
    if (import.meta.env.DEV && !signal.aborted) return useMock()
    throw err
  }
  const isJson = (res.headers.get('content-type') ?? '').includes('application/json')
  if (!isJson) {
    if (import.meta.env.DEV) return useMock()
    throw new Error(`HTTP ${res.status}`)
  }
  const body = (await res.json()) as EventsResponse | ApiError
  if (res.status === 503 && 'error' in body) throw new BusyError(body.error)
  if (!res.ok || 'error' in body) throw new Error('error' in body ? body.error : `HTTP ${res.status}`)
  return { data: sliceToWindow(body, start, end), mock: false }
}

/** Keep only events with start <= t <= end (columns are sorted by t). */
export function sliceToWindow(data: EventsResponse, start: number, end: number): EventsResponse {
  const e = data.events
  const lo = bisectLeft(e.t, start)
  const hi = bisectRight(e.t, end)
  if (lo === 0 && hi === e.t.length) return data
  const events = Object.fromEntries(
    Object.entries(e).map(([k, col]) => [k, (col as unknown[]).slice(lo, hi)]),
  ) as unknown as EventsResponse['events']
  return { ...data, count: hi - lo, events }
}
