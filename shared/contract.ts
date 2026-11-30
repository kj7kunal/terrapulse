// Contract between api/events.ts and the browser. Column arrays share one index per event.
export interface EventColumns {
  id: string[]          // USGS preferred event id
  t: number[]           // origin time, ms since epoch, UTC
  lat: number[]
  lon: number[]
  depth: (number | null)[] // km, positive down
  mag: (number | null)[]
  magType: (string | null)[]
  place: (string | null)[]
  status: string[]      // "automatic" | "reviewed"
  tsunami: number[]     // USGS flag 0/1, not a warning
  updated: number[]     // USGS last update, ms since epoch
}

export interface EventsResponse {
  source: 'USGS ComCat'
  generatedAt: string   // ISO UTC time the API fetched USGS
  query: { start: string; end: string; minmag: number; bbox?: [number, number, number, number] } // effective query: adaptive minmag; bbox [west, south, east, north] quantized outward to 5 degrees (east may exceed 180 across the dateline)
  requestedMinmag: number
  count: number
  events: EventColumns  // sorted by t ascending
}

export interface ApiError { error: string }
