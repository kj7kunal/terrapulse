import { describe, expect, it } from 'vitest'
import { fadeOpacity, lifetimes } from '../src/lib/fade'

const W = 1_000_000

describe('lifetimes', () => {
  it('gives the smallest event 0.04*W and the largest W', () => {
    const [a, b, c] = lifetimes([4, 6, 8], W, 4)
    expect(a).toBeCloseTo(0.04 * W)
    expect(c).toBeCloseTo(W)
    expect(b).toBeCloseTo(W * (0.04 + 0.96 * 0.25)) // m = 0.5
  })
  it('uses m = 1 for all events when Mmax == Mmin', () => {
    expect(lifetimes([5, 5, 5], W, 5)).toEqual([W, W, W])
  })
  it('uses m = 0 for a null magnitude', () => {
    const [a, b] = lifetimes([null, 7], W, 5)
    expect(a).toBeCloseTo(0.04 * W)
    expect(b).toBeCloseTo(W)
  })
  it('clamps magnitudes below Mmin', () => {
    expect(lifetimes([3, 7], W, 5)[0]).toBeCloseTo(0.04 * W)
  })
})

describe('fadeOpacity', () => {
  it('follows 1 - (age/life)^2 and hides outside [0, life]', () => {
    expect(fadeOpacity(0, 100)).toBe(1)
    expect(fadeOpacity(50, 100)).toBeCloseTo(0.75)
    expect(fadeOpacity(100, 100)).toBe(0)
    expect(fadeOpacity(101, 100)).toBe(0)
    expect(fadeOpacity(-1, 100)).toBe(0)
  })
})
