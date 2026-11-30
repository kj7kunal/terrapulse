import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { scaleLinear, scaleUtc } from 'd3-scale'
import type { EventsResponse } from '../../shared/contract'
import { t, type MessageKey } from '../i18n'
import type { Prepared } from '../lib/api'
import { amplitudeFractions, bucketStats, type BucketStat } from '../lib/amplitude'
import { useElementWidth } from '../lib/hooks'
import { pointOnPolyline } from '../lib/polyline'
import { SPEEDS, bucketBounds, clamp, visibleCount } from '../lib/playback'
import { DAY_MS, formatDateTime, isoDateUTC, type Tz } from '../lib/time'
import { RANGE_PRESETS, type DepthFilter, type RangeId, type RangePreset } from '../lib/url'
import { restartPlayback, stepPlayback, togglePlay, usePlayback } from '../store'
import { IconBack, IconForward, IconPause, IconPlay, IconRestart } from './Icons'
import { Segmented } from './Segmented'

/** Trace height: tall enough that small day-to-day differences show; shorter on narrow screens. */
const TRACE_H = 132
const TRACE_H_NARROW = 96
const TRACE_PAD = 8 // room above the trace for the playhead dot
/** Height reserved under the trace for the time axis (baseline, ticks, labels). */
const AXIS_H = 12

interface Props {
  start: number
  end: number
  histTimes: number[] // sorted, filtered by depth
  prepared: Prepared | null
  data: EventsResponse | null
  depth: DepthFilter
  tz: Tz
  minmag: number
  range: RangeId
  customStart: string | null
  customEnd: string | null
  onPreset: (r: RangePreset) => void
  onCustom: (start: string, end: string) => void
  onSelectEvent: (id: string) => void
  fade: boolean
  onFade: (on: boolean) => void
}

export function Timeline(props: Props) {
  const { start, end, histTimes, tz, range } = props
  const playhead = usePlayback((s) => s.playhead)
  const playing = usePlayback((s) => s.playing)
  const speed = usePlayback((s) => s.speed)
  const setPlayhead = usePlayback((s) => s.setPlayhead)
  const setSpeed = usePlayback((s) => s.setSpeed)
  const [histRef, width] = useElementWidth<HTMLDivElement>()
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const span = Math.max(1, end - start)

  const n = clamp(Math.floor(width / 8), 24, 160)
  const histH = width < 520 ? TRACE_H_NARROW : TRACE_H
  const x = scaleLinear().domain([start, end]).range([0, width])

  const stats = useMemo(() => {
    if (!props.prepared || !props.data) return null
    const { times, bands } = props.prepared
    const mags = props.data.events.mag
    const ts: number[] = []
    const ms: (number | null)[] = []
    for (let i = 0; i < times.length; i++) {
      if (props.depth !== 'all' && bands[i] !== props.depth) continue
      ts.push(times[i])
      ms.push(mags[i] ?? null)
    }
    return bucketStats(ts, ms, start, end, n)
  }, [props.prepared, props.data, props.depth, start, end, n])

  // Trace as slider: click/drag anywhere on it seeks; the pointer is captured for the whole drag.
  const svgRef = useRef<SVGSVGElement>(null)
  const dragging = useRef(false)
  const seek = (clientX: number) => {
    const r = svgRef.current?.getBoundingClientRect()
    if (!r || r.width <= 0) return
    setPlayhead(start + clamp((clientX - r.left) / r.width, 0, 1) * span)
  }
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    dragging.current = true
    e.currentTarget.setPointerCapture(e.pointerId)
    e.currentTarget.focus({ preventScroll: true })
    seek(e.clientX)
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => { if (dragging.current) seek(e.clientX) }
  const endDrag = (e: PointerEvent<HTMLDivElement>) => {
    dragging.current = false
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const k = e.key
    if (k === 'ArrowLeft' || k === 'ArrowDown') stepPlayback(-1, start, end)
    else if (k === 'ArrowRight' || k === 'ArrowUp') stepPlayback(1, start, end)
    else if (k === 'Home') restartPlayback(start)
    else if (k === 'End') setPlayhead(end)
    else return // Space and the rest fall through to the global handler
    e.preventDefault()
    e.stopPropagation() // arrows/Home are also bound globally; avoid a double step
  }
  const sliderProps = {
    role: 'slider', tabIndex: 0, 'aria-label': t('play.scrubber'),
    'aria-valuemin': start, 'aria-valuemax': end, 'aria-valuenow': Math.round(clamp(playhead, start, end)),
    'aria-valuetext': formatDateTime(playhead, tz), 'aria-orientation': 'horizontal' as const,
    onPointerDown, onPointerMove, onPointerUp: endDrag, onPointerCancel: endDrag, onKeyDown,
  }

  const windowLabel = range === 'custom'
    ? t('range.label.custom', { start: isoDateUTC(start), end: isoDateUTC(end - 1) })
    : t(`range.label.${range}` as MessageKey)

  return (
    <section className="timeline" aria-label={t('timeline.label')}>
      <div className="tl-controls">
        <div className="transport" role="group" aria-label={t('play.transport')}>
          <button type="button" className="icon-btn" aria-label={t('play.restart')} title={t('play.restart')} onClick={() => restartPlayback(start)}><IconRestart /></button>
          <button type="button" className="icon-btn" aria-label={t('play.back')} title={t('play.back')} onClick={() => stepPlayback(-1, start, end)}><IconBack /></button>
          <button type="button" className="play-btn" aria-label={playing ? t('play.pause') : t('play.play')} title={t('play.keys')} onClick={() => togglePlay(start, end)}>
            {playing ? <IconPause /> : <IconPlay />}
          </button>
          <button type="button" className="icon-btn" aria-label={t('play.forward')} title={t('play.forward')} onClick={() => stepPlayback(1, start, end)}><IconForward /></button>
        </div>
        <Segmented<string>
          className="speeds" label={t('play.speed')} title={t('play.speedHint')} value={String(speed)}
          onChange={(v) => setSpeed(Number(v))} options={SPEEDS.map((s) => ({ value: String(s), label: `${s}×` }))}
        />
        <button type="button" className="fade-btn" aria-pressed={props.fade} title={t('play.fadeHint')} onClick={() => props.onFade(!props.fade)}>
          {t('play.fade')}
        </button>
        <div className="tl-now">
          <span className="tl-window">{windowLabel} · M{props.minmag}+</span>
          <time className="tl-time" dateTime={new Date(playhead).toISOString()}>{formatDateTime(playhead, tz, { seconds: false })}</time>
        </div>
        <div className="tl-ranges">
          <Segmented<RangeId>
            label={t('range.group')} value={range}
            onChange={(r) => (r === 'custom' ? props.onCustom(isoDateUTC(start), isoDateUTC(end - 1)) : props.onPreset(r))}
            options={[...RANGE_PRESETS, 'custom' as const].map((r) => ({ value: r, label: t(`range.${r}` as MessageKey) }))}
          />
        </div>
      </div>

      {range === 'custom' && <CustomRange start={props.customStart} end={props.customEnd} onApply={props.onCustom} />}

      <div className="track">
        <div className="hist hist-slider" ref={histRef} style={{ height: histH }} {...sliderProps}>
          <svg ref={svgRef} width={width} height={histH} style={{ width: '100%', maxWidth: '100%' }} aria-hidden="true">
            {width > 0 && stats && <Trace stats={stats} h={histH} start={start} end={end} n={n} width={width} playhead={playhead} playing={playing} uid={uid} />}
            {width > 0 && stats && stats.map((st, i) => {
              const [a, b] = bucketBounds(i, start, end, n)
              const x0 = x(a)
              return (
                <g key={i} className="bar">
                  <title>{st.count && st.maxMag != null ? t('play.pulseTitle', { count: st.count, mag: st.maxMag.toFixed(1) }) : t('play.pulseTitleNone')}</title>
                  <rect className="hit" x={x0} y={0} width={Math.max(1, x(b) - x0)} height={histH} />
                </g>
              )
            })}
          </svg>
        </div>
      </div>

      <div className="tl-labels">
        <span>{formatDateTime(start, tz, { seconds: false })}</span>
        <Latest {...props} playhead={playhead} />
        <span>{formatDateTime(end, tz, { seconds: false })}</span>
      </div>
    </section>
  )
}

/** Seismogram-style trace: a mirrored line through bucket centres, a faint UTC axis underneath, and a dot riding the line at the playhead. */
function Trace({ stats, h, start, end, n, width, playhead, playing, uid }: { stats: BucketStat[]; h: number; start: number; end: number; n: number; width: number; playhead: number; playing: boolean; uid: string }) {
  const x = scaleLinear().domain([start, end]).range([0, width])
  const axisY = h - AXIS_H
  const mid = (axisY + TRACE_PAD) / 2
  const half = mid - TRACE_PAD
  const fr = amplitudeFractions(stats)
  const line: [number, number][] = [[0, mid]] // the exact points of the drawn path (signed y), used to place the playhead dot
  fr.forEach((f, i) => {
    const [a, b] = bucketBounds(i, start, end, n)
    const amp = stats[i].count ? Math.max(1.5, f * half) : 0.6
    const q = (x(b) - x(a)) / 4
    line.push([+(x(a) + q).toFixed(1), +(mid - amp).toFixed(1)], [+(x(b) - q).toFixed(1), +(mid + amp).toFixed(1)])
  })
  line.push([width, mid])
  const d = line.map(([lx, ly], i) => `${i ? 'L' : 'M'}${lx},${ly}`).join(' ')
  const px = clamp(x(playhead), 0, width)
  const py = pointOnPolyline(line, px)
  const time = scaleUtc().domain([start, end]).range([0, width])
  const tickCount = [5, 6, 4, 7].find((c) => { const k = time.ticks(c).length; return k >= 4 && k <= 7 }) ?? 5
  const ticks = time.ticks(tickCount)
  const fmt = time.tickFormat(tickCount)
  return (
    <g className="hist-trace" pointerEvents="none">
      <defs>
        <clipPath id={`${uid}-past`}><rect x={0} y={-2} width={px} height={h + 4} /></clipPath>
      </defs>
      <path className="trace future" d={d} />
      <path className="trace past" d={d} clipPath={`url(#${uid}-past)`} />
      <line className="trace-base" x1={0} x2={width} y1={axisY} y2={axisY} />
      {ticks.map((tk) => (
        <g key={tk.getTime()} transform={`translate(${time(tk).toFixed(1)},0)`}>
          <line className="trace-tick" y1={axisY} y2={axisY + 3} />
          <text className="trace-label" y={h - 1} textAnchor="middle">{fmt(tk)}</text>
        </g>
      ))}
      <g className={`pulse-dot${playing ? ' playing' : ''}`} transform={`translate(${px.toFixed(1)},${py.toFixed(1)})`}>
        <circle className="halo" r={9} />
        <circle className="core" r={4.5} />
        <circle className="dot-hit" r={16} pointerEvents="all" />
      </g>
    </g>
  )
}

function Latest({ prepared, data, depth, histTimes, playhead, onSelectEvent }: Props & { playhead: number }) {
  if (!prepared || !data) return <span className="tl-latest" />
  let i = visibleCount(prepared.times, playhead) - 1
  while (i >= 0 && depth !== 'all' && prepared.bands[i] !== depth) i--
  const shown = visibleCount(histTimes, playhead)
  const e = data.events
  return (
    <span className="tl-latest">
      <span className="muted">{t('play.shown', { shown, total: histTimes.length })}</span>
      {i >= 0 && (
        <button type="button" className="link latest-btn" onClick={() => onSelectEvent(e.id[i])}>
          {t('play.latest', { mag: e.mag[i]?.toFixed(1) ?? '?', place: e.place[i] ?? '' })}
        </button>
      )}
    </span>
  )
}

function CustomRange({ start, end, onApply }: { start: string | null; end: string | null; onApply: (s: string, e: string) => void }) {
  const [s, setS] = useState(start ?? '')
  const [e, setE] = useState(end ?? '')
  useEffect(() => { setS(start ?? ''); setE(end ?? '') }, [start, end])
  const today = isoDateUTC(Date.now())
  const valid = !!s && !!e && s <= e && Date.parse(e) - Date.parse(s) <= 3653 * DAY_MS
  const apply = (ns: string, ne: string) => {
    setS(ns)
    setE(ne)
    if (ns && ne && ns <= ne) onApply(ns, ne)
  }
  return (
    <div className="tl-custom">
      <label className="field inline"><span className="lbl-full">{t('range.start')}</span><span className="lbl-short" aria-hidden="true">{t('range.startShort')}</span>
        <input type="date" value={s} max={e || today} onChange={(ev) => apply(ev.target.value, e)} aria-invalid={!valid} />
      </label>
      <label className="field inline"><span className="lbl-full">{t('range.end')}</span><span className="lbl-short" aria-hidden="true">{t('range.endShort')}</span>
        <input type="date" value={e} min={s} max={today} onChange={(ev) => apply(s, ev.target.value)} aria-invalid={!valid} />
      </label>
    </div>
  )
}
