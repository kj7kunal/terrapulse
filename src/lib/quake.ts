import { clamp } from './playback'

export type DepthBand = 'shallow' | 'intermediate' | 'deep' | 'unknown'
export const DEPTH_BANDS: DepthBand[] = ['shallow', 'intermediate', 'deep', 'unknown']

/** Conventional depth bands: shallow 0-70 km, intermediate 70-300 km, deep > 300 km. */
export function depthBand(depth: number | null | undefined): DepthBand {
  if (depth == null || !Number.isFinite(depth)) return 'unknown'
  if (depth < 70) return 'shallow'
  if (depth < 300) return 'intermediate'
  return 'deep'
}

/** Colour plus a second, non-colour cue (fill opacity and outline width) per band. */
export const DEPTH_STYLE: Record<DepthBand, { color: string; fillOpacity: number; stroke: string; strokeWidth: number }> = {
  shallow: { color: '#f0a35e', fillOpacity: 0.85, stroke: 'rgba(10,14,19,0.85)', strokeWidth: 0.75 },
  intermediate: { color: '#5cbcb3', fillOpacity: 0.5, stroke: '#5cbcb3', strokeWidth: 1.25 },
  deep: { color: '#959cf2', fillOpacity: 0.16, stroke: '#959cf2', strokeWidth: 2 },
  unknown: { color: '#9aa1ab', fillOpacity: 0.1, stroke: '#9aa1ab', strokeWidth: 1 },
}

/** Marker radius grows exponentially with magnitude (magnitude is itself logarithmic). */
export const MAG_BASE = 1.6
export const MAG_MIN = 4
export const MAG_MAX = 9.5
export const MAG_MIN_RADIUS = 3

export function magnitudeRadius(mag: number | null): number {
  return MAG_MIN_RADIUS * Math.pow(MAG_BASE, clamp(mag ?? MAG_MIN, MAG_MIN, MAG_MAX) - MAG_MIN)
}
