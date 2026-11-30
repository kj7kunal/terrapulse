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
}

export const DEFAULT_STATE: UrlState = {
  region: DEFAULT_REGION, range: '30d', start: null, end: null, minmag: 5,
  depth: 'all', tz: 'local', view: 'map', event: null, fade: false,
}

function oneOf<T extends string>(v: string | null, allowed: readonly T[], fallback: T): T {
  return v != null && (allowed as readonly string[]).includes(v) ? (v as T) : fallback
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
