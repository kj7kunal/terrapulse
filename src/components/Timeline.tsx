import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { max } from 'd3-array'
import { scaleLinear } from 'd3-scale'
import type { EventsResponse } from '../../shared/contract'
import { t, type MessageKey } from '../i18n'
import type { Prepared } from '../lib/api'
import { useElementWidth } from '../lib/hooks'
import { SPEEDS, bucketBounds, clamp, histogram, visibleCount } from '../lib/playback'
import { DAY_MS, formatDateTime, isoDateUTC, type Tz } from '../lib/time'
import { RANGE_PRESETS, type DepthFilter, type RangeId, type RangePreset } from '../lib/url'
import { restartPlayback, stepPlayback, togglePlay, usePlayback } from '../store'
import { IconBack, IconForward, IconPause, IconPlay, IconRestart } from './Icons'
import { Segmented } from './Segmented'

const HIST_H = 48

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
}

export function Timeline(props: Props) {
  const { start, end, histTimes, tz, range } = props
  const playhead = usePlayback((s) => s.playhead)
  const playing = usePlayback((s) => s.playing)
  const speed = usePlayback((s) => s.speed)
  const setPlayhead = usePlayback((s) => s.setPlayhead)
  const setSpeed = usePlayback((s) => s.setSpeed)
  const [histRef, width] = useElementWidth<HTMLDivElement>()
  const span = Math.max(1, end - start)

  const n = clamp(Math.floor(width / 8), 24, 160)
  const counts = useMemo(() => histogram(histTimes, start, end, n), [histTimes, start, end, n])
  const x = scaleLinear().domain([start, end]).range([0, width])
  const y = scaleLinear().domain([0, Math.max(1, max(counts) ?? 0)]).range([0, HIST_H - 4])
  const progress = `${((clamp(playhead, start, end) - start) / span) * 100}%`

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
        <div className="hist" ref={histRef}>
          <svg width={width} height={HIST_H} role="img" aria-label={t('play.histogram')}>
            {width > 0 && counts.map((c, i) => {
              const [a, b] = bucketBounds(i, start, end, n)
              const x0 = x(a)
              const w = Math.max(1, x(b) - x0 - 1.5)
              const h = c ? Math.max(2, y(c)) : 0
              const state = b <= playhead ? 'past' : a <= playhead ? 'current' : 'future'
              return (
                <g key={i} className={`bar ${state}`} onClick={() => setPlayhead(b)}>
                  <title>{t('play.barTitle', { count: c, from: formatDateTime(a, tz, { seconds: false }), to: formatDateTime(b, tz, { seconds: false }) })}</title>
                  <rect className="hit" x={x0} y={0} width={Math.max(1, x(b) - x0)} height={HIST_H} />
                  <rect className="fill" x={x0} y={HIST_H - h} width={w} height={h} rx={1} />
                </g>
              )
            })}
            {width > 0 && <line className="ph-line" x1={x(playhead)} x2={x(playhead)} y1={0} y2={HIST_H} />}
          </svg>
        </div>
        <input
          className="scrub" type="range" min={start} max={end} step={Math.max(1, Math.round(span / 2000))}
          value={clamp(playhead, start, end)} onChange={(e) => setPlayhead(Number(e.target.value))}
          aria-label={t('play.scrubber')} aria-valuetext={formatDateTime(playhead, tz)}
          style={{ '--p': progress } as CSSProperties}
        />
      </div>

      <div className="tl-labels">
        <span>{formatDateTime(start, tz, { seconds: false })}</span>
        <Latest {...props} playhead={playhead} />
        <span>{formatDateTime(end, tz, { seconds: false })}</span>
      </div>
    </section>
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
      <label className="field inline"><span>{t('range.start')}</span>
        <input type="date" value={s} max={e || today} onChange={(ev) => apply(ev.target.value, e)} aria-invalid={!valid} />
      </label>
      <label className="field inline"><span>{t('range.end')}</span>
        <input type="date" value={e} min={s} max={today} onChange={(ev) => apply(s, ev.target.value)} aria-invalid={!valid} />
      </label>
    </div>
  )
}
