export type Point = readonly [number, number]

/** y of a polyline (points sorted by x) at `x`, linearly interpolated between neighbours; clamped to the end points outside the range. */
export function pointOnPolyline(points: readonly Point[], x: number): number {
  if (!points.length) return 0
  if (x <= points[0][0]) return points[0][1]
  for (let k = 1; k < points.length; k++) {
    const [x1, y1] = points[k]
    if (x <= x1) {
      const [x0, y0] = points[k - 1]
      return x1 === x0 ? y1 : y0 + ((x - x0) / (x1 - x0)) * (y1 - y0)
    }
  }
  return points[points.length - 1][1]
}
