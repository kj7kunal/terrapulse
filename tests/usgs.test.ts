import { describe, expect, it } from 'vitest'
import sample from './usgs-sample.json'
import { fetchEvents, normalizeQuery, QueryError, toColumns, type Fetch } from '../lib/usgs.js'

const NOW = new Date('2026-11-30T12:00:00Z')
const ok = (features: unknown[]) => new Response(JSON.stringify({ features }), { status: 200 })
const feat = (id: string, time: number, extra: Record<string, unknown> = {}) => ({
  id, properties: { time, updated: time + 1, mag: 5, magType: 'mww', place: 'x', status: 'reviewed', tsunami: 0, ...extra },
  geometry: { coordinates: [10, 20, 30] },
})

describe('normalizeQuery', () => {
  it('defaults to last 30 days, M5 floor-adjusted to 5 (<=1y floor 4)', () => {
    const r = normalizeQuery({}, NOW)
    expect(r.query).toEqual({ start: '2026-11-01', end: '2026-12-01', minmag: 5 })
    expect(r.requestedMinmag).toBe(5)
  })
  it('rounds and clamps minmag', () => {
    expect(normalizeQuery({ minmag: '5.3' }, NOW).requestedMinmag).toBe(5.5)
    expect(normalizeQuery({ minmag: '1' }, NOW).requestedMinmag).toBe(2.5)
    expect(normalizeQuery({ minmag: '12' }, NOW).requestedMinmag).toBe(9)
  })
  it('applies floors by window length', () => {
    const q = (s: string, e: string) => normalizeQuery({ start: s, end: e, minmag: '2.5' }, NOW)
    expect(q('2026-01-01', '2026-06-01').query.minmag).toBe(4)
    expect(q('2020-01-01', '2026-01-01').query.minmag).toBe(5)
    expect(q('1990-01-01', '2026-01-01').query.minmag).toBe(6)
    expect(q('1900-01-01', '2026-01-01').query.minmag).toBe(6.5)
    expect(q('1900-01-01', '2026-01-01').requestedMinmag).toBe(2.5)
  })
  it('keeps requested minmag above the floor', () => {
    expect(normalizeQuery({ start: '2026-01-01', end: '2026-02-01', minmag: '7' }, NOW).query.minmag).toBe(7)
  })
  it('clamps dates and rejects bad input', () => {
    expect(normalizeQuery({ start: '1800-01-01', end: '2099-01-01' }, NOW).query).toMatchObject({ start: '1900-01-01', end: '2026-12-01' })
    expect(() => normalizeQuery({ start: '2026-02-01', end: '2026-01-01' }, NOW)).toThrow(QueryError)
    expect(() => normalizeQuery({ start: '2026-02-30' }, NOW)).toThrow(QueryError)
    expect(() => normalizeQuery({ start: '2026-01-01T00:00:00Z' }, NOW)).toThrow(QueryError)
    expect(() => normalizeQuery({ minmag: 'abc' }, NOW)).toThrow(QueryError)
  })
})

describe('fetchEvents', () => {
  it('builds the FDSN URL with User-Agent', async () => {
    const calls: Array<{ url: string; ua?: string }> = []
    const f: Fetch = async (url, init) => { calls.push({ url, ua: init?.headers?.['User-Agent'] }); return ok([]) }
    await fetchEvents({ start: '2011-03-01', end: '2011-04-01', minmag: 6 }, f)
    expect(calls[0].url).toBe('https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&eventtype=earthquake&orderby=time-asc&starttime=2011-03-01&endtime=2011-04-01&minmagnitude=6')
    expect(calls[0].ua).toBe('TerraPulse/0.1 (hobby project)')
  })
  it('makes exactly one request for a 10-year window', async () => {
    let n = 0
    const f: Fetch = async () => { n++; return ok([]) }
    await fetchEvents({ start: '2010-01-01', end: '2020-01-01', minmag: 6 }, f)
    expect(n).toBe(1)
  })
  it('splits an over-limit 400 into 2 requests', async () => {
    let n = 0
    const f: Fetch = async () => {
      n++
      return n === 1 ? new Response('exceeds search limit of 20000.', { status: 400 }) : ok([])
    }
    await fetchEvents({ start: '2010-01-01', end: '2020-01-01', minmag: 6 }, f)
    expect(n).toBe(3) // 1 failed whole-window request + 2 halves
  })
  it('retries once after a 429 and succeeds', async () => {
    let n = 0
    const f: Fetch = async () => { n++; return n === 1 ? new Response('', { status: 429, headers: { 'Retry-After': '0' } }) : ok([feat('a', 1)]) }
    const cols = await fetchEvents({ start: '2024-01-01', end: '2024-02-01', minmag: 4 }, f)
    expect(n).toBe(2)
    expect(cols.id).toEqual(['a'])
  })
  it('throws after two 429s', async () => {
    let n = 0
    const f: Fetch = async () => { n++; return new Response('', { status: 429, headers: { 'Retry-After': '0' } }) }
    await expect(fetchEvents({ start: '2024-01-01', end: '2024-02-01', minmag: 4 }, f)).rejects.toThrow(/429/)
    expect(n).toBe(2)
  })
  it('splits recursively on over-limit 400', async () => {
    const t0 = Date.parse('2024-01-10T00:00:00Z')
    const urls: string[] = []
    const f: Fetch = async (url) => {
      urls.push(url)
      const s = /starttime=([^&]+)/.exec(url)![1], e = /endtime=([^&]+)/.exec(url)![1]
      const days = (Date.parse(e.length === 10 ? e + 'T00:00:00Z' : e + 'Z') - Date.parse(s.length === 10 ? s + 'T00:00:00Z' : s + 'Z')) / 86_400_000
      if (days > 10) return new Response('Error 400: Bad Request\n\n27515 matching events exceeds search limit of 20000.', { status: 400 })
      return ok([feat('a', t0)])
    }
    const cols = await fetchEvents({ start: '2024-01-01', end: '2024-02-01', minmag: 4 }, f)
    expect(urls.length).toBeGreaterThan(3)
    expect(cols.id).toEqual(['a']) // duplicates across halves merged
  })
  it('throws on other upstream errors and non-splittable 400s', async () => {
    await expect(fetchEvents({ start: '2024-01-01', end: '2024-02-01', minmag: 4 }, async () => new Response('x', { status: 500 }))).rejects.toThrow(/500/)
    await expect(fetchEvents({ start: '2024-01-01', end: '2024-02-01', minmag: 4 }, async () => new Response('bad', { status: 400 }))).rejects.toThrow(/400/)
  })
})

describe('toColumns', () => {
  it('maps a real sample (lon, lat, depth order)', () => {
    const c = toColumns(sample.features as never)
    const f = sample.features[0]
    expect(c.id[0]).toBe(f.id)
    expect(c.lon[0]).toBe(f.geometry.coordinates[0])
    expect(c.lat[0]).toBe(f.geometry.coordinates[1])
    expect(c.depth[0]).toBe(f.geometry.coordinates[2])
    expect(c.t[0]).toBe(f.properties.time)
    expect(c.mag[0]).toBe(f.properties.mag)
  })
  it('turns missing values into null, not 0', () => {
    const c = toColumns([{ id: 'n', properties: { time: 1000, mag: null, magType: null, place: null }, geometry: { coordinates: [1, 2, null] } }])
    expect(c.depth[0]).toBeNull()
    expect(c.mag[0]).toBeNull()
    expect(c.magType[0]).toBeNull()
    expect(c.place[0]).toBeNull()
  })
  it('dedups by id and sorts by time ascending', () => {
    const c = toColumns([feat('b', 3000), feat('a', 1000), feat('b', 3000), feat('c', 2000)])
    expect(c.id).toEqual(['a', 'c', 'b'])
    expect(c.t).toEqual([1000, 2000, 3000])
  })
})
