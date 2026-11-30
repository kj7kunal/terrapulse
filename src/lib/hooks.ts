import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { EventsResponse } from '../../shared/contract'
import { BusyError, fetchEvents } from './api'
import { advancePlayhead } from './playback'
import { usePlayback } from '../store'

export function usePrefersReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)'
  const [reduced, setReduced] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const m = window.matchMedia(query)
    const onChange = () => setReduced(m.matches)
    m.addEventListener('change', onChange)
    return () => m.removeEventListener('change', onChange)
  }, [])
  return reduced
}

export function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}

export function useElementWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width]
}

/** Drives the playhead with requestAnimationFrame while playing. */
export function usePlaybackLoop(start: number, end: number): void {
  const playing = usePlayback((s) => s.playing)
  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(now - last, 100)
      last = now
      const { playhead, speed } = usePlayback.getState()
      const r = advancePlayhead(playhead, dt, start, end, speed)
      usePlayback.setState(r.ended ? { playhead: r.playhead, playing: false } : { playhead: r.playhead })
      if (!r.ended) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, start, end])
}

export interface EventsState {
  status: 'loading' | 'ok' | 'error'
  data: EventsResponse | null
  mock: boolean
  error: string | null
  retry: () => void
}

const DEBOUNCE_MS = 400
const BUSY_RETRY_MS = 5000

export function useEvents(start: number, end: number, minmag: number, bbox: string | null = null): EventsState {
  const [state, setState] = useState<Omit<EventsState, 'retry'>>({ status: 'loading', data: null, mock: false, error: null })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const ac = new AbortController()
    let timer = 0
    let autoRetried = false
    setState({ status: 'loading', data: null, mock: false, error: null })
    const run = () => {
      fetchEvents(start, end, minmag, bbox, ac.signal).then(
        (r) => setState({ status: 'ok', data: r.data, mock: r.mock, error: null }),
        (e: unknown) => {
          if (ac.signal.aborted || (e instanceof DOMException && e.name === 'AbortError')) return
          setState({ status: 'error', data: null, mock: false, error: e instanceof Error ? e.message : String(e) })
          if (e instanceof BusyError && !autoRetried) {
            autoRetried = true
            timer = window.setTimeout(run, BUSY_RETRY_MS)
          }
        },
      )
    }
    timer = window.setTimeout(run, DEBOUNCE_MS)
    return () => { window.clearTimeout(timer); ac.abort() }
  }, [start, end, minmag, bbox, attempt])
  const retry = useCallback(() => setAttempt((a) => a + 1), [])
  return { ...state, retry }
}
