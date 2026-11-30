// URL state: a small own hook over history.replaceState. Playback state lives in zustand, not here.
import { useCallback, useEffect, useState } from 'react'
import { DEPTH_BANDS, type DepthBand } from './quake'
import { DEFAULT_REGION, REGIONS } from './regions'
import { DAY_MS, TZS, parseIsoDateUTC, type Tz } from './time'

export type RangePreset = '24h' | '7d' | '30d' | '1y' | '10y'
export type RangeId = RangePreset | 'custom'
export const RANGE_PRESETS: RangePreset[] = ['24h', '7d', '30d', '1y', '10y']
export const RANGE_MS: Record<RangePreset, number> = {
  '24h': DAY_MS, '7d': 7 * DAY_MS, '30d': 30 * DAY_MS, '1y': 365 * DAY_MS, '10y': 3652 * DAY_MS,
}
export type DepthFilter = 'all' | DepthBand
export type ViewMode = 'map' | 'globe'
export const MINMAGS = [4, 4.5, 5, 6, 7, 8]

export interface UrlState {
  region: string
  range: RangeId
  start: string | null // YYYY-MM-DD (UTC), only for range=custom
  end: string | null
  minmag: number
  depth: DepthFilter
  tz: Tz
  view: ViewMode
  event: string | null
  fade: boolean
  bbox: string | null // "west,south,east,north" in degrees on a 5 degree grid; east may exceed 180 across the dateline
}

export const DEFAULT_STATE: UrlState = {
  region: DEFAULT_REGION, range: '30d', start: null, end: null, minmag: 5,
  depth: 'all', tz: 'local', view: 'map', event: null, fade: false, bbox: null,
}

function oneOf<T extends string>(v: string | null, allowed: readonly T[], fallback: T): T {
  return v != null && (allowed as readonly string[]).includes(v) ? (v as T) : fallback
}

export type Bbox = [number, number, number, number]
const GRID = 5

/** Canonical "w,s,e,n" string, or null when absent or invalid (same ranges the API accepts). */
export function parseBbox(raw: string | null): string | null {
  if (!raw) return null
  const p = raw.split(',')
  if (p.length !== 4 || p.some((x) => x.trim() === '')) return null
  const [w, s, e, n] = p.map(Number)
  if (![w, s, e, n].every(Number.isFinite)) return null
  if (s < -90 || n > 90 || !(s < n) || w < -180 || w > 180 || e <= w || e > 360) return null
  return [w, s, e, n].join(',')
}

/** Map view bounds to an API bbox: longitudes normalised so west < east (east + 360 if it wraps), outward to the 5 degree grid. */
export function viewToBbox(west: number, south: number, east: number, north: number): Bbox {
  const s = Math.max(-90, Math.floor(south / GRID) * GRID)
  const n = Math.min(90, Math.ceil(north / GRID) * GRID)
  const width = east - west
  if (width >= 360) return [-180, s, 180, n]
  const w = ((((west + 180) % 360) + 360) % 360) - 180
  const e = w + width
  if (e > 360) return [-180, s, 180, n] // too wide to express in one box: a superset
  const w5 = Math.floor(w / GRID) * GRID
  const e5 = Math.ceil(e / GRID) * GRID
  return e5 - w5 >= 360 ? [-180, s, 180, n] : [w5, s, e5, n]
}

const hemi = (v: number, pos: string, neg: string) => `${Math.abs(v)}°${v < 0 ? neg : pos}`
const wrapLon = (v: number) => (v > 180 ? v - 360 : v)

/** Short label like "10°W–30°E, 35°N–60°N". */
export function formatBbox(bbox: string): string {
  const [w, s, e, n] = bbox.split(',').map(Number)
  return `${hemi(wrapLon(w), 'E', 'W')}–${hemi(wrapLon(e), 'E', 'W')}, ${hemi(s, 'N', 'S')}–${hemi(n, 'N', 'S')}`
}

export function parseUrlState(search: string): UrlState {
  const q = new URLSearchParams(search)
  const minmag = Number(q.get('minmag'))
  const start = parseIsoDateUTC(q.get('start')) != null ? q.get('start') : null
  const end = parseIsoDateUTC(q.get('end')) != null ? q.get('end') : null
  let range = oneOf<RangeId>(q.get('range'), [...RANGE_PRESETS, 'custom'], DEFAULT_STATE.range)
  if (start && end && !q.get('range')) range = 'custom'
  if (range === 'custom' && !(start && end)) range = DEFAULT_STATE.range
  return {
    region: oneOf(q.get('region'), REGIONS.map((r) => r.id), DEFAULT_STATE.region),
    range,
    start: range === 'custom' ? start : null,
    end: range === 'custom' ? end : null,
    minmag: MINMAGS.includes(minmag) ? minmag : DEFAULT_STATE.minmag,
    depth: oneOf<DepthFilter>(q.get('depth'), ['all', ...DEPTH_BANDS], DEFAULT_STATE.depth),
    tz: oneOf<Tz>(q.get('tz'), TZS, DEFAULT_STATE.tz),
    view: oneOf<ViewMode>(q.get('view'), ['map', 'globe'], DEFAULT_STATE.view),
    event: q.get('event') || null,
    fade: q.get('fade') === '1',
    bbox: parseBbox(q.get('bbox')),
  }
}

/** Writes known keys onto the existing query string, omitting defaults; unknown params are kept. */
export function serializeUrlState(s: UrlState, existing: string): string {
  const q = new URLSearchParams(existing)
  const keys = Object.keys(DEFAULT_STATE) as (keyof UrlState)[]
  for (const k of keys) {
    const v = s[k]
    if (v == null || v === DEFAULT_STATE[k]) q.delete(k)
    else q.set(k, v === true ? '1' : String(v))
  }
  return q.toString()
}

export function useUrlState(): [UrlState, (patch: Partial<UrlState>) => void] {
  const [state, setState] = useState(() => parseUrlState(window.location.search))
  useEffect(() => {
    const qs = serializeUrlState(state, window.location.search)
    const next = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`
    if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
      window.history.replaceState(null, '', next)
    }
  }, [state])
  const update = useCallback((patch: Partial<UrlState>) => setState((prev) => ({ ...prev, ...patch })), [])
  return [state, update]
}

export function ceilMinute(ms: number): number {
  return Math.ceil(ms / 60_000) * 60_000
}

/** Absolute window in ms. Presets end at `anchor` (now, rounded up to the minute); custom dates are whole UTC days. */
export function resolveWindow(range: RangeId, start: string | null, end: string | null, anchor: number): { start: number; end: number } {
  if (range === 'custom') {
    const a = parseIsoDateUTC(start)
    const b = parseIsoDateUTC(end)
    if (a != null && b != null && b >= a) return { start: a, end: Math.min(b + DAY_MS, anchor) }
  }
  const preset = range === 'custom' ? DEFAULT_STATE.range as RangePreset : range
  return { start: anchor - RANGE_MS[preset], end: anchor }
}
