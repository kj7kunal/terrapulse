import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Analytics } from '@vercel/analytics/react'
import { AboutDialog } from './components/AboutDialog'
import { DetailPanel } from './components/DetailPanel'
import { Legend } from './components/Legend'
import { MapView } from './components/MapView'
import { Timeline } from './components/Timeline'
import { TopBar } from './components/TopBar'
import { t } from './i18n'
import { prepare } from './lib/api'
import { useEvents, useNow, usePlaybackLoop, usePrefersReducedMotion } from './lib/hooks'
import { relativeTime } from './lib/time'
import { ceilMinute, formatBbox, resolveWindow, useUrlState, type Bbox, type RangePreset } from './lib/url'
import { restartPlayback, stepPlayback, togglePlay, usePlayback } from './store'

const NO_TIMES: number[] = []

export function App() {
  const [url, setUrl] = useUrlState()
  const reduced = usePrefersReducedMotion()
  const now = useNow(30_000)
  const [anchor, setAnchor] = useState(() => ceilMinute(Date.now()))
  const [aboutOpen, setAboutOpen] = useState(false)
  const boundsRef = useRef<(() => Bbox) | null>(null)

  const { start, end } = useMemo(
    () => resolveWindow(url.range, url.start, url.end, anchor),
    [url.range, url.start, url.end, anchor],
  )
  const events = useEvents(start, end, url.minmag, url.bbox)
  const data = events.data
  const prepared = useMemo(() => (data ? prepare(data) : null), [data])
  const histTimes = useMemo(() => {
    if (!prepared) return NO_TIMES
    if (url.depth === 'all') return prepared.times
    return prepared.times.filter((_, i) => prepared.bands[i] === url.depth)
  }, [prepared, url.depth])

  // A new window starts with everything shown (playhead at the end). Region changes keep it.
  useEffect(() => { usePlayback.setState({ playhead: end, playing: false }) }, [start, end])
  usePlaybackLoop(start, end)

  // Opening the detail panel pauses playback (least surprising; documented in About).
  const selectEvent = useCallback((id: string | null) => {
    if (id) usePlayback.setState({ playing: false })
    setUrl({ event: id })
  }, [setUrl])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return
      const el = e.target as HTMLElement
      const tag = el.tagName
      const isRange = tag === 'INPUT' && (el as HTMLInputElement).type === 'range'
      if ((tag === 'INPUT' && !isRange) || tag === 'SELECT' || tag === 'TEXTAREA' || el.isContentEditable) return
      if (e.key === ' ') {
        if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return
        e.preventDefault()
        togglePlay(start, end)
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (el.classList.contains('maplibregl-canvas')) return // arrows pan the map there
        e.preventDefault()
        stepPlayback(e.key === 'ArrowLeft' ? -1 : 1, start, end)
      } else if (e.key === 'Home') {
        e.preventDefault()
        restartPlayback(start)
      } else if (e.key === 'Escape' && url.event) {
        selectEvent(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [start, end, url.event, selectEvent])

  const onPreset = (range: RangePreset) => {
    setAnchor(ceilMinute(Date.now()))
    setUrl({ range, start: null, end: null })
  }
  const onCustom = (s: string, e: string) => setUrl({ range: 'custom', start: s, end: e })

  const showSmaller = () => {
    const b = boundsRef.current?.()
    if (b) setUrl({ bbox: b.join(',') })
  }

  const effective = data?.query.minmag ?? url.minmag
  const requested = data?.requestedMinmag ?? url.minmag
  const empty = events.status === 'ok' && histTimes.length === 0

  return (
    <div className="app">
      <TopBar url={url} setUrl={setUrl} onAbout={() => setAboutOpen(true)} />
      <main className="stage">
        <MapView
          fc={prepared?.fc ?? null} times={prepared?.times ?? NO_TIMES} span={end - start}
          depth={url.depth} region={url.region} view={url.view} selectedId={url.event}
          reduced={reduced} bbox={url.bbox} boundsRef={boundsRef} onSelect={selectEvent} fade={url.fade} minmag={effective} windowMs={end - start}
        />
        <div className="notices" aria-live="polite">
          {events.status === 'loading' && (
            <div className="chip"><span className="spinner" aria-hidden="true" />{t('state.loading')}</div>
          )}
          {events.status === 'error' && (
            <div className="card error" role="alert">
              <p><strong>{t('state.error')}</strong></p>
              {events.error && <p className="muted small">{events.error}</p>}
              <button type="button" className="btn" onClick={events.retry}>{t('state.retry')}</button>
            </div>
          )}
          {empty && <div className="chip">{t('state.empty', { minmag: effective })}</div>}
          {data && effective > requested && (
            <div className="card note" role="note">
              <p>{t('threshold.note', { effective, requested })}</p>
              <button type="button" className="btn small" onClick={showSmaller}>{t('area.showSmaller')}</button>
            </div>
          )}
          {url.bbox && (
            <div className="chip area">
              <span>{t('area.chip', { bounds: formatBbox(url.bbox) })}</span>
              <button type="button" className="link" onClick={() => setUrl({ bbox: null })}>{t('area.clear')}</button>
            </div>
          )}
          {events.mock && <div className="chip mock">{t('state.mock')}</div>}
        </div>
        <Legend fade={url.fade} />
        {url.event && (
          <DetailPanel data={data} index={prepared?.byId.get(url.event)} tz={url.tz} onClose={() => selectEvent(null)} />
        )}
      </main>
      <Timeline
        start={start} end={end} histTimes={histTimes} prepared={prepared} data={data}
        depth={url.depth} tz={url.tz} minmag={effective} range={url.range}
        customStart={url.start} customEnd={url.end}
        fade={url.fade} onFade={(fade) => setUrl({ fade })}
        onPreset={onPreset} onCustom={onCustom} onSelectEvent={selectEvent}
      />
      <footer className="footer">
        <p>{t('footer.disclaimer')}</p>
        <p className="footer-meta">
          <span>{t('footer.source')}</span>
          {data && <span>{t('state.fetched', { when: relativeTime(Date.parse(data.generatedAt), now) })}</span>}
          <button type="button" className="link" onClick={() => setAboutOpen(true)}>{t('controls.about')}</button>
        </p>
      </footer>
      <AboutDialog open={aboutOpen} onClose={() => setAboutOpen(false)} effective={effective} requested={requested} />
      <Analytics />
    </div>
  )
}
