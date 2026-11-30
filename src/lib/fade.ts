// Fade playback mode: how long each event stays visible, as a share of the window.
import { clamp } from './playback'

export const MIN_LIFE_SHARE = 0.04
/** Below this opacity factor an event counts as hidden (and is not clickable). */
export const CLICK_MIN_FACTOR = 0.02

/** Largest non-null magnitude, or null when there is none. */
export function maxMagnitude(mags: readonly (number | null)[]): number | null {
  let max: number | null = null
  for (const m of mags) if (m != null && (max == null || m > max)) max = m
  return max
}

/** Normalised magnitude m in [0,1]. Null magnitude -> 0; Mmax <= Mmin -> 1 for all. */
export function normMagnitude(mag: number | null, mmin: number, mmax: number): number {
  if (mmax <= mmin) return 1
  if (mag == null) return 0
  return clamp((mag - mmin) / (mmax - mmin), 0, 1)
}

/** Lifetime in ms per event: W * (0.04 + 0.96 * m^2). Mmax is taken from the data. */
export function lifetimes(mags: readonly (number | null)[], windowMs: number, mmin: number): number[] {
  const mmax = maxMagnitude(mags) ?? mmin
  return mags.map((mag) => {
    const m = normMagnitude(mag, mmin, mmax)
    return windowMs * (MIN_LIFE_SHARE + (1 - MIN_LIFE_SHARE) * m * m)
  })
}

/** Opacity factor for an event of age `age` ms (playhead minus event time) with lifetime `life`. */
export function fadeOpacity(age: number, life: number): number {
  if (age < 0 || !(life > 0) || age > life) return 0
  return 1 - (age / life) ** 2
}
