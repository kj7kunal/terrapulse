import { describe, expect, it } from 'vitest'
import sample from './usgs-sample.json'
import { GET } from '../api/events.js'
import { buildUrl, fetchEvents, normalizeQuery, parseBbox, QueryError, toColumns, type Fetch, type Query } from '../lib/usgs.js'

const NOW = new Date('2026-11-30T12:00:00Z')
const ok = (features: unknown[]) => new Response(JSON.stringify({ features }), { status: 200 })
const feat = (id: string, time: number, extra: Record<string, unknown> = {}) => ({
  id, properties: { time, updated: time + 1, mag: 5, magType: 'mww', place: 'x', status: 'reviewed', tsunami: 0, ...extra },
  geometry: { coordinates: [10, 20, 30] },
})

describe('normalizeQuery', () => {
  it('defaults to last 30 days at M5', () => {
    const r = normalizeQuery({}, NOW)
    expect(r.query).toEqual({ start: '2026-11-01', end: '2026-12-01', minmag: 5 })
    expect(r.requestedMinmag).toBe(5)
  })
  it('rounds and clamps minmag', () => {
    expect(normalizeQuery({ minmag: '5.3' }, NOW).requestedMinmag).toBe(5.5)
    expect(normalizeQuery({ minmag: '1' }, NOW).requestedMinmag).toBe(2.5)
    expect(normalizeQuery({ minmag: '12' }, NOW).requestedMinmag).toBe(9)
  })
  it('no longer raises minmag by window length (the adaptive step does that)', () => {
    const r = normalizeQuery({ start: '1900-01-01', end: '2026-01-01', minmag: '2.5' }, NOW)
    expect(r.query.minmag).toBe(2.5)
    expect(r.requestedMinmag).toBe(2.5)
  })
  it('quantizes bbox outward to a 5 degree grid', () => {
    expect(normalizeQuery({ bbox: '-9.5,36.2,28.1,59.9' }, NOW).query.bbox).toEqual([-10, 35, 30, 60])
    expect(normalizeQuery({ bbox: '-10,35,30,60' }, NOW).query.bbox).toEqual([-10, 35, 30, 60])
    expect(normalizeQuery({}, NOW).query.bbox).toBeUndefined()
  })
  it('keeps a dateline box with east above 180, and wraps east < west by +360', () => {
    expect(parseBbox('151,30,238,60')).toEqual([150, 30, 240, 60])
    expect(parseBbox('170,-20,-170,20')).toEqual([170, -20, 190, 20])
  })
  it('clamps dates and rejects bad input', () => {
    expect(normalizeQuery({ start: '1800-01-01', end: '2099-01-01' }, NOW).query).toMatchObject({ start: '1900-01-01', end: '2026-12-01' })
    expect(() => normalizeQuery({ start: '2026-02-01', end: '2026-01-01' }, NOW)).toThrow(QueryError)
    expect(() => normalizeQuery({ start: '2026-02-30' }, NOW)).toThrow(QueryError)
    expect(() => normalizeQuery({ start: '2026-01-01T00:00:00Z' }, NOW)).toThrow(QueryError)
    expect(() => normalizeQuery({ minmag: 'abc' }, NOW)).toThrow(QueryError)
  })
})

const over = (n: number) => new Response(`Error 400: Bad Request\n\n${n} matching events exceeds search limit of 20000.\nModify the search to match fewer events.`, { status: 400 })
const magOf = (url: string) => Number(/minmagnitude=([^&]+)/.exec(url)![1])

describe('fetchEvents', () => {
  it('builds the FDSN URL with User-Agent', async () => {
    const calls: Array<{ url: string; ua?: string }> = []
    const f: Fetch = async (url, init) => { calls.push({ url, ua: init?.headers?.['User-Agent'] }); return ok([]) }
    await fetchEvents({ start: '2011-03-01', end: '2011-04-01', minmag: 6 }, f)
    expect(calls[0].url).toBe('https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&eventtype=earthquake&orderby=time-asc&starttime=2011-03-01&endtime=2011-04-01&minmagnitude=6')
    expect(calls[0].ua).toBe('TerraPulse/0.1 (hobby project)')
  })
  it('under the limit: exactly one request at the requested magnitude', async () => {
    const mags: number[] = []
    const f: Fetch = async (url) => { mags.push(magOf(url)); return ok([feat('a', 1)]) }
    const r = await fetchEvents({ start: '2010-01-01', end: '2020-01-01', minmag: 6 }, f)
    expect(mags).toEqual([6])
    expect(r.minmag).toBe(6)
    expect(r.events.id).toEqual(['a'])
  })
  // An area query starts at the requested magnitude, so these tests exercise the step-up alone.
  const q: Query = { start: '2016-11-30', end: '2026-12-01', minmag: 4.5, bbox: [-180, -90, 180, 90] }
  it('over the limit: floors the Gutenberg-Richter step to 0.5', async () => {
    // 66000 / 20000 = 3.3 -> log10 = 0.52 -> floor to 0.5
    const mags: number[] = []
    const f: Fetch = async (url) => { mags.push(magOf(url)); return mags.length === 1 ? over(66_000) : ok([feat('a', 1)]) }
    const r = await fetchEvents(q, f)
    expect(mags).toEqual([4.5, 5])
    expect(r.minmag).toBe(5)
  })
  it('over the limit by a hair: steps at least +0.5', async () => {
    const mags: number[] = []
    const f: Fetch = async (url) => { mags.push(magOf(url)); return mags.length === 1 ? over(20_001) : ok([]) }
    expect((await fetchEvents(q, f)).minmag).toBe(5)
  })
  it('still over the limit: adds +0.5 per retry, at most 3 times', async () => {
    const mags: number[] = []
    const f: Fetch = async (url) => { mags.push(magOf(url)); return mags.length <= 2 ? over(500_000) : ok([]) }
    // 500000/20000 = 25 -> 1.39 -> +1.0 -> 5.5; still over -> 6
    expect((await fetchEvents(q, f)).minmag).toBe(6)
    expect(mags).toEqual([4.5, 5.5, 6])
    const calls: number[] = []
    const never: Fetch = async (url) => { calls.push(magOf(url)); return over(500_000) }
    await expect(fetchEvents(q, never)).rejects.toThrow(/limit/)
    expect(calls).toEqual([4.5, 5.5, 6, 6.5, 7]) // first + estimate + 3 extra
  })
  it('clamps to M9', async () => {
    const calls: number[] = []
    const f: Fetch = async (url) => { calls.push(magOf(url)); return over(1e9) }
    await expect(fetchEvents(q, f)).rejects.toThrow(/limit/)
    expect(calls).toEqual([4.5, 9])
  })
  it('sends bbox on every request, including a dateline box with east above 180', async () => {
    const urls: string[] = []
    const f: Fetch = async (url) => { urls.push(url); return urls.length === 1 ? over(30_000) : ok([]) }
    await fetchEvents({ ...q, bbox: [150, 30, 240, 60] }, f)
    for (const u of urls) expect(u).toContain('&minlatitude=30&maxlatitude=60&minlongitude=150&maxlongitude=240')
    expect(buildUrl('2020-01-01', '2020-02-01', 5, [-10, 35, 30, 60])).toContain('&minlatitude=35&maxlatitude=60&minlongitude=-10&maxlongitude=30')
  })
  it('retries once after a 429 and succeeds', async () => {
    let n = 0
    const f: Fetch = async () => { n++; return n === 1 ? new Response('', { status: 429, headers: { 'Retry-After': '0' } }) : ok([feat('a', 1)]) }
    const r = await fetchEvents({ start: '2024-01-01', end: '2024-02-01', minmag: 4 }, f)
    expect(n).toBe(2)
    expect(r.events.id).toEqual(['a'])
  })
  it('throws after two 429s', async () => {
    let n = 0
    const f: Fetch = async () => { n++; return new Response('', { status: 429, headers: { 'Retry-After': '0' } }) }
    await expect(fetchEvents({ start: '2024-01-01', end: '2024-02-01', minmag: 4 }, f)).rejects.toThrow(/429/)
    expect(n).toBe(2)
  })
  it('throws on other upstream errors and on an unparseable over-limit 400', async () => {
    await expect(fetchEvents(q, async () => new Response('x', { status: 500 }))).rejects.toThrow(/500/)
    await expect(fetchEvents(q, async () => new Response('bad', { status: 400 }))).rejects.toThrow(/400/)
    await expect(fetchEvents(q, async () => new Response('events exceeds search limit of 20000', { status: 400 }))).rejects.toThrow(/not understood/)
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

describe('bbox validation', () => {
  it.each(['1,2,3', 'a,b,c,d', '0,-91,10,10', '0,10,10,91', '0,20,10,10', '-181,0,10,10', '0,0,361,10', '10,0,10,10', '100,0,50,10', ',,,'])('rejects %s', (bbox) => {
    expect(() => parseBbox(bbox)).toThrow(QueryError)
  })
  it('API answers 400 without calling USGS', async () => {
    const res = await GET(new Request('http://x/api/events?bbox=0,-95,10,10'))
    expect(res.status).toBe(400)
    expect(((await res.json()) as { error: string }).error).toMatch(/latitude/)
  })
})

describe('globalStartMinmag', () => {
  it('starts long global windows higher and leaves area queries at the requested magnitude', async () => {
    const { globalStartMinmag } = await import('../lib/usgs.js')
    expect(globalStartMinmag({ start: '2016-11-30', end: '2026-12-01', minmag: 4.5 })).toBe(5.5)
    expect(globalStartMinmag({ start: '2023-11-30', end: '2026-12-01', minmag: 4.5 })).toBe(5)
    expect(globalStartMinmag({ start: '2026-11-01', end: '2026-12-01', minmag: 4.5 })).toBe(4.5)
    expect(globalStartMinmag({ start: '2016-11-30', end: '2026-12-01', minmag: 6 })).toBe(6)
    expect(globalStartMinmag({ start: '2016-11-30', end: '2026-12-01', minmag: 4.5, bbox: [-10, 35, 30, 60] })).toBe(4.5)
  })
})
