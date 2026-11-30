// Dev-only deterministic mock of /api/events, shaped like shared/contract.ts. Not real data.
import type { EventsResponse } from '../../shared/contract'

// name, lon, lat, spread (deg), weight, share of intermediate/deep events
const HOTSPOTS: [string, number, number, number, number, number][] = [
  ['Honshu, Japan', 142.5, 38, 2.5, 10, 0.25], ['Hokkaido, Japan', 145, 42.5, 2, 4, 0.2],
  ['Izu Islands, Japan', 141, 31, 2, 3, 0.5], ['Kuril Islands', 151, 46, 3, 4, 0.3],
  ['Kamchatka, Russia', 160, 53, 2.5, 4, 0.2], ['Aleutian Islands, Alaska', -176, 51.5, 4, 5, 0.15],
  ['Southern Alaska', -150, 60, 2, 2, 0.2], ['Northern California', -124, 40.5, 1.5, 1.5, 0],
  ['Oaxaca, Mexico', -97, 16, 2, 3, 0.15], ['Central America', -88, 12.5, 3, 3, 0.2],
  ['Northern Chile', -70, -22, 3, 4, 0.4], ['Peru', -76, -10, 3, 3, 0.4],
  ['Sumatra, Indonesia', 97, 2, 3, 5, 0.2], ['Banda Sea', 128, -6.5, 3, 4, 0.5],
  ['Mindanao, Philippines', 126.5, 7, 2.5, 4, 0.25], ['Tonga', -174.5, -20, 2.5, 6, 0.6],
  ['Kermadec Islands', -178, -30, 2.5, 3, 0.4], ['Fiji region', 179, -18, 2, 3, 0.8],
  ['North Island, New Zealand', 177.5, -38.5, 2, 2, 0.3], ['Papua New Guinea', 150, -6, 3, 5, 0.3],
  ['Vanuatu', 168, -16, 2, 4, 0.2], ['Mid-Atlantic Ridge', -30, 10, 12, 2, 0],
  ['Iran', 55, 30, 4, 2, 0], ['Greece', 23, 37.5, 2.5, 1, 0], ['Hindu Kush, Afghanistan', 70.8, 36.5, 1, 1.5, 0.9],
]
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const ratePerDay = (m: number) => 4.5 * 10 ** -(m - 5) // Gutenberg-Richter with b = 1

export function mockEvents(start: number, end: number, requestedMinmag: number): EventsResponse {
  const days = (end - start) / 86_400_000
  let minmag = requestedMinmag
  if (days > 400 && minmag < 5) minmag = 5 // mimic an API floor for long windows
  while (days * ratePerDay(minmag) > 3000 && minmag < 7) minmag += 0.5
  const rand = mulberry32(Math.floor(start / 86_400_000) * 31 + Math.round(minmag * 10))
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand())
  const totalW = HOTSPOTS.reduce((s, h) => s + h[4], 0)
  const n = Math.round(days * ratePerDay(minmag))
  const rows = Array.from({ length: n }, (_, k) => {
    let w = rand() * totalW
    const h = HOTSPOTS.find((x) => (w -= x[4]) <= 0) ?? HOTSPOTS[0]
    const t = Math.round(start + rand() * (end - start))
    const mag = Math.round(Math.min(9.1, minmag - Math.log10(1 - rand())) * 10) / 10
    const depth = rand() < 0.015 ? null : Math.round((rand() < h[5] ? 70 + rand() ** 1.5 * 580 : 3 + rand() * 55) * 10) / 10
    return {
      id: `mock${(t % 1e9).toString(36)}${k.toString(36)}`, t, mag, depth,
      lon: ((h[1] + gauss() * h[3] + 540) % 360) - 180, lat: Math.max(-80, Math.min(80, h[2] + gauss() * h[3] * 0.6)),
      place: `${Math.round(10 + rand() * 140)} km ${DIRS[Math.floor(rand() * 8)]} of ${h[0]}`,
      status: Date.now() - t > 2 * 86_400_000 ? 'reviewed' : 'automatic',
      tsunami: mag >= 6.5 && depth != null && depth < 70 && rand() < 0.5 ? 1 : 0,
    }
  }).sort((a, b) => a.t - b.t)
  return {
    source: 'USGS ComCat',
    generatedAt: new Date(Date.now() - 4 * 60_000).toISOString(),
    query: { start: new Date(start).toISOString(), end: new Date(end).toISOString(), minmag },
    requestedMinmag,
    count: rows.length,
    events: {
      id: rows.map((r) => r.id), t: rows.map((r) => r.t), lat: rows.map((r) => r.lat), lon: rows.map((r) => r.lon),
      depth: rows.map((r) => r.depth), mag: rows.map((r) => r.mag),
      magType: rows.map((r) => (r.mag >= 5.5 ? 'mww' : 'mb')), place: rows.map((r) => r.place),
      status: rows.map((r) => r.status), tsunami: rows.map((r) => r.tsunami), updated: rows.map((r) => r.t + 3_600_000),
    },
  }
}
