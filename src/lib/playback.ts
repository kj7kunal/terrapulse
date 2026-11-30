// Pure playback and timeline helpers. No DOM, no map: everything here is unit-tested.
import { bin, bisectRight } from 'd3-array'

/** At 1x the whole time window plays in this many milliseconds of wall time. */
export const BASE_PLAYBACK_MS = 30_000
export const SPEEDS = [0.5, 1, 2, 5, 10] as const
/** One keyboard/button step, as a fraction of the window. */
export const STEP_FRACTION = 1 / 100
/** Events younger than this fraction of the window (relative to the playhead) get a highlight ring. */
export const HIGHLIGHT_FRACTION = 0.04

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v))
}

/**
 * Number of events with t <= playhead. `times` must be sorted ascending, so the
 * visible events are exactly indices [0, count). Deterministic for a given input.
 */
export function visibleCount(times: ArrayLike<number>, playhead: number): number {
  return bisectRight(times, playhead)
}

/** How far the playhead moves (in data ms) during `dtMs` of wall time. */
export function playheadDelta(windowMs: number, speed: number, dtMs: number): number {
  return (windowMs * speed * dtMs) / BASE_PLAYBACK_MS
}

/** Wall-clock time to play the whole window at `speed`. */
export function playDurationMs(speed: number): number {
  return BASE_PLAYBACK_MS / speed
}

export function advancePlayhead(
  playhead: number, dtMs: number, start: number, end: number, speed: number,
): { playhead: number; ended: boolean } {
  const next = playhead + playheadDelta(end - start, speed, dtMs)
  if (next >= end) return { playhead: end, ended: true }
  return { playhead: Math.max(start, next), ended: false }
}

export function stepPlayhead(playhead: number, direction: -1 | 1, start: number, end: number): number {
  return clamp(playhead + direction * (end - start) * STEP_FRACTION, start, end)
}

/** Where playback starts when the user presses play: from the beginning if the playhead sits at the end. */
export function playStartPosition(playhead: number, start: number, end: number): number {
  return playhead >= end ? start : clamp(playhead, start, end)
}

/** The n-1 interior bucket edges for n equal buckets over [start, end]. */
export function bucketThresholds(start: number, end: number, n: number): number[] {
  const step = (end - start) / n
  return Array.from({ length: Math.max(0, n - 1) }, (_, i) => start + (i + 1) * step)
}

/** Bucket of time t, or -1 when t is outside [start, end]. Buckets are [x0, x1); the last one includes `end`. */
export function bucketIndex(t: number, start: number, end: number, thresholds: readonly number[]): number {
  if (t < start || t > end) return -1
  return bisectRight(thresholds, t)
}

export function bucketBounds(i: number, start: number, end: number, n: number): [number, number] {
  const step = (end - start) / n
  return [start + i * step, i === n - 1 ? end : start + (i + 1) * step]
}

/** Event counts per bucket. Times outside the window are ignored. */
export function histogram(times: readonly number[], start: number, end: number, n: number): number[] {
  if (n <= 0 || end <= start) return []
  const bins = bin().domain([start, end]).thresholds(bucketThresholds(start, end, n))(times)
  return bins.map((b) => b.length)
}
