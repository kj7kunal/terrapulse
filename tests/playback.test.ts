import { describe, expect, it } from 'vitest'
import {
  BASE_PLAYBACK_MS, advancePlayhead, bucketBounds, bucketIndex, bucketThresholds, histogram,
  playDurationMs, playStartPosition, playheadDelta, stepPlayhead, visibleCount,
} from '../src/lib/playback'

describe('visibleCount', () => {
  const times = [10, 20, 20, 30]
  it('counts events with t <= playhead', () => {
    expect(visibleCount(times, 5)).toBe(0)
    expect(visibleCount(times, 10)).toBe(1)
    expect(visibleCount(times, 19.9)).toBe(1)
    expect(visibleCount(times, 20)).toBe(3)
    expect(visibleCount(times, 30)).toBe(4)
    expect(visibleCount(times, 1e15)).toBe(4)
  })
  it('handles empty input and is deterministic', () => {
    expect(visibleCount([], 100)).toBe(0)
    const a = Array.from({ length: 1000 }, (_, i) => i * 7)
    expect(visibleCount(a, 3500)).toBe(visibleCount(a, 3500))
    expect(visibleCount(a, 3500)).toBe(501)
  })
})

describe('buckets', () => {
  const start = 0
  const end = 100
  const n = 10
  const th = bucketThresholds(start, end, n)
  it('builds n-1 interior thresholds', () => {
    expect(th).toHaveLength(9)
    expect(th[0]).toBe(10)
    expect(th[8]).toBe(90)
  })
  it('assigns times to [x0, x1) buckets, last bucket includes end', () => {
    expect(bucketIndex(0, start, end, th)).toBe(0)
    expect(bucketIndex(9.99, start, end, th)).toBe(0)
    expect(bucketIndex(10, start, end, th)).toBe(1)
    expect(bucketIndex(99.9, start, end, th)).toBe(9)
    expect(bucketIndex(100, start, end, th)).toBe(9)
    expect(bucketIndex(-1, start, end, th)).toBe(-1)
    expect(bucketIndex(101, start, end, th)).toBe(-1)
  })
  it('bucketBounds covers the window exactly', () => {
    expect(bucketBounds(0, start, end, n)).toEqual([0, 10])
    expect(bucketBounds(9, start, end, n)).toEqual([90, 100])
  })
  it('histogram agrees with bucketIndex and ignores out-of-window times', () => {
    const s = Date.UTC(2026, 0, 1)
    const e = s + 30 * 86_400_000
    const m = 73
    const times = Array.from({ length: 2000 }, (_, i) => s - 86_400_000 + ((i * 7919) % 32) * 86_400_000 + (i % 13) * 3_600_000)
    const thr = bucketThresholds(s, e, m)
    const expected = new Array(m).fill(0)
    for (const t of times) {
      const b = bucketIndex(t, s, e, thr)
      if (b >= 0) expected[b]++
    }
    const counts = histogram(times, s, e, m)
    expect(counts).toHaveLength(m)
    expect(counts).toEqual(expected)
    expect(counts.reduce((a, b) => a + b, 0)).toBe(times.filter((t) => t >= s && t <= e).length)
  })
})

describe('speed math', () => {
  it('plays the whole window in 30 s at 1x', () => {
    const windowMs = 30 * 86_400_000
    expect(playheadDelta(windowMs, 1, BASE_PLAYBACK_MS)).toBe(windowMs)
    expect(playheadDelta(windowMs, 10, BASE_PLAYBACK_MS / 10)).toBeCloseTo(windowMs)
    expect(playheadDelta(windowMs, 0.5, 1000)).toBeCloseTo(windowMs / 60)
    expect(playDurationMs(1)).toBe(30_000)
    expect(playDurationMs(0.5)).toBe(60_000)
    expect(playDurationMs(10)).toBe(3_000)
  })
  it('advances and stops at the end', () => {
    expect(advancePlayhead(0, 1000, 0, 30_000, 2)).toEqual({ playhead: 2000, ended: false })
    expect(advancePlayhead(29_000, 1000, 0, 30_000, 2)).toEqual({ playhead: 30_000, ended: true })
  })
  it('steps by 1% of the window and clamps', () => {
    expect(stepPlayhead(50, 1, 0, 100)).toBe(51)
    expect(stepPlayhead(0.5, -1, 0, 100)).toBe(0)
    expect(stepPlayhead(99.5, 1, 0, 100)).toBe(100)
  })
  it('restarts from the beginning when play is pressed at the end', () => {
    expect(playStartPosition(100, 0, 100)).toBe(0)
    expect(playStartPosition(40, 0, 100)).toBe(40)
  })
})
