import type { ApiError, EventsResponse } from '../shared/contract.ts'
import { fetchEvents, normalizeQuery, QueryError, UpstreamError } from '../lib/usgs.js'

const json = (body: EventsResponse | ApiError, status: number, cache: string) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache } })

export async function GET(request: Request): Promise<Response> {
  const sp = new URL(request.url).searchParams
  let n
  try {
    n = normalizeQuery({ start: sp.get('start'), end: sp.get('end'), minmag: sp.get('minmag'), bbox: sp.get('bbox') })
  } catch (e) {
    if (e instanceof QueryError) return json({ error: e.message }, 400, 'no-store')
    throw e
  }
  try {
    const { events, minmag } = await fetchEvents(n.query)
    const query = { ...n.query, minmag }
    const recent = Date.parse(`${query.end}T00:00:00Z`) > Date.now() - 2 * 86_400_000
    const cache = recent
      ? 'public, s-maxage=3600, stale-while-revalidate=3600'
      : 'public, s-maxage=86400, stale-while-revalidate=86400'
    return json({ source: 'USGS ComCat', generatedAt: new Date().toISOString(), query, requestedMinmag: n.requestedMinmag, count: events.id.length, events }, 200, cache)
  } catch (e) {
    if (e instanceof UpstreamError && e.status === 429) {
      const res = json({ error: 'USGS is busy. Try again in a few seconds.' }, 503, 'no-store')
      res.headers.set('Retry-After', '5')
      return res
    }
    return json({ error: `Upstream failure: ${(e as Error).message}` }, 502, 'no-store')
  }
}
