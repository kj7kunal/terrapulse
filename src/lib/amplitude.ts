// Per-bucket amplitude for the Pulse trace. Pure: no DOM, unit-tested.
import { bucketIndex, bucketThresholds } from './playback'

export interface BucketStat { count: number; maxMag: number | null; energy: number }

/** Seismic energy proxy for one event: 10^(1.5·M). */
export function quakeEnergy(mag: number): number {
  return Math.pow(10, 1.5 * mag)
}

/** Count, largest magnitude and summed energy per bucket. `times[i]` pairs with `mags[i]`; times outside the window are ignored. */
export function bucketStats(times: ArrayLike<number>, mags: ArrayLike<number | null | undefined>, start: number, end: number, n: number): BucketStat[] {
  if (n <= 0 || end <= start) return []
  const th = bucketThresholds(start, end, n)
  const out: BucketStat[] = Array.from({ length: n }, () => ({ count: 0, maxMag: null, energy: 0 }))
  for (let i = 0; i < times.length; i++) {
    const k = bucketIndex(times[i], start, end, th)
    if (k < 0) continue
    const s = out[k]
    const m = mags[i]
    s.count++
    if (m != null && Number.isFinite(m)) {
      s.energy += quakeEnergy(m)
      if (s.maxMag == null || m > s.maxMag) s.maxMag = m
    }
  }
  return out
}

/**
 * Bucket heights as fractions in [0, 1]: log10(Σ energy) scaled from the minimum to the maximum non-empty bucket
 * (a single level, or all-equal levels, gives 1). Empty buckets are always 0.
 */
export function amplitudeFractions(stats: readonly BucketStat[]): number[] {
  const lv = stats.map((s) => (s.count > 0 && s.energy > 0 ? Math.log10(s.energy) : null))
  const vals = lv.filter((v): v is number => v != null)
  if (!vals.length) return stats.map(() => 0)
  const lo = Math.min(...vals)
  const hi = Math.max(...vals)
  return lv.map((v) => (v == null ? 0 : hi === lo ? 1 : (v - lo) / (hi - lo)))
}
