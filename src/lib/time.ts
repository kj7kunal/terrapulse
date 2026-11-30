export type Tz = 'local' | 'utc' | 'jst'
export const TZS: Tz[] = ['local', 'utc', 'jst']
const IANA: Record<Tz, string | undefined> = { local: undefined, utc: 'UTC', jst: 'Asia/Tokyo' }
export const DAY_MS = 86_400_000

const cache = new Map<Tz, Intl.DateTimeFormat>()
function formatter(tz: Tz): Intl.DateTimeFormat {
  let f = cache.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: IANA[tz], year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
      ...(tz === 'local' ? { timeZoneName: 'short' as const } : {}),
    })
    cache.set(tz, f)
  }
  return f
}

function parts(ms: number, tz: Tz): Record<string, string> {
  const out: Record<string, string> = {}
  for (const p of formatter(tz).formatToParts(ms)) out[p.type] = p.value
  return out
}

/** Zone label shown next to every time: "UTC", "JST", or the browser's short zone name. */
export function zoneLabel(tz: Tz, ms = Date.now()): string {
  if (tz === 'utc') return 'UTC'
  if (tz === 'jst') return 'JST'
  return parts(ms, 'local').timeZoneName ?? 'Local'
}

/** "2026-11-30 14:03:22 JST" */
export function formatDateTime(ms: number, tz: Tz, opts: { seconds?: boolean } = {}): string {
  const p = parts(ms, tz)
  const time = opts.seconds === false ? `${p.hour}:${p.minute}` : `${p.hour}:${p.minute}:${p.second}`
  return `${p.year}-${p.month}-${p.day} ${time} ${zoneLabel(tz, ms)}`
}

export function isoDateUTC(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10)
}

export function parseIsoDateUTC(s: string | null | undefined): number | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null
  const v = Date.parse(`${s}T00:00:00Z`)
  return Number.isFinite(v) ? v : null
}

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
export function relativeTime(ms: number, now: number): string {
  const s = Math.round((Math.min(ms, now) - now) / 1000) // clock skew: never say "in N seconds"
  const abs = Math.abs(s)
  if (abs < 60) return rtf.format(Math.round(s / 1), 'second')
  if (abs < 3600) return rtf.format(Math.round(s / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(s / 3600), 'hour')
  return rtf.format(Math.round(s / 86400), 'day')
}
