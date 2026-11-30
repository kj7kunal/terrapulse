import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AttributionControl, Map as MlMap, NavigationControl, setWorkerUrl,
  type ExpressionSpecification, type FilterSpecification, type GeoJSONSource,
} from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { FeatureCollection } from 'geojson'
import type { QuakeCollection } from '../lib/api'
import { CLICK_MIN_FACTOR, fadeOpacity, lifetimes } from '../lib/fade'
import { HIGHLIGHT_FRACTION, clamp, visibleCount } from '../lib/playback'
import { DEPTH_STYLE, MAG_BASE, MAG_MAX, MAG_MIN, MAG_MIN_RADIUS, type DepthBand } from '../lib/quake'
import { regionById } from '../lib/regions'
import type { Bbox, DepthFilter, ViewMode } from '../lib/url'
import { usePlayback } from '../store'
import { viewToBbox } from '../lib/url'

// maplibre-gl 6 resolves its worker next to its own module URL, which breaks once Vite
// pre-bundles or bundles it. Point it at the worker file explicitly (works in dev and build).
setWorkerUrl(workerUrl)

const STYLE_URL = 'https://tiles.openfreemap.org/styles/dark'
const SRC = 'quakes'
const LAYERS = ['quakes', 'quakes-recent', 'quakes-selected'] as const
const BBOX_SRC = 'area'
const EMPTY: QuakeCollection = { type: 'FeatureCollection', features: [] }
const EMPTY_LINE: FeatureCollection = { type: 'FeatureCollection', features: [] }

const byBand = (pick: (b: DepthBand) => string | number) =>
  ['match', ['get', 'band'], 'shallow', pick('shallow'), 'intermediate', pick('intermediate'), 'deep', pick('deep'), pick('unknown')] as ExpressionSpecification

const magR: ExpressionSpecification = [
  'interpolate', ['exponential', MAG_BASE], ['number', ['get', 'mag'], MAG_MIN],
  MAG_MIN, MAG_MIN_RADIUS, MAG_MAX, MAG_MIN_RADIUS * MAG_BASE ** (MAG_MAX - MAG_MIN),
]
/** Scale markers a little with zoom; `extra` is added after scaling. */
const zoomed = (extra: ExpressionSpecification | number = 0): ExpressionSpecification => [
  'interpolate', ['linear'], ['zoom'],
  0, ['+', ['*', 0.8, magR], extra], 4, ['+', ['*', 1.25, magR], extra], 8, ['+', ['*', 2, magR], extra],
]
// feature-state drives playback: no data rebuilds and no worker relayout per frame.
const hidden: ExpressionSpecification = ['boolean', ['feature-state', 'hidden'], false]
const age: ExpressionSpecification = ['number', ['feature-state', 'age'], 1]

/** Fade factor at playhead `ph` (a literal, updated via setPaintProperty): 0 before the event, else max(0, 1 - (age/life)^2). */
const fadeFactor = (ph: number): ExpressionSpecification =>
  ['case', ['<', ph, ['get', 't']], 0, ['max', 0, ['-', 1, ['^', ['/', ['-', ph, ['get', 't']], ['get', 'life']], 2]]]]

// Each layer's base opacities; fade multiplies into them.
const BASE_PAINT = {
  quakes: {
    'circle-opacity': ['case', hidden, 0, byBand((b) => DEPTH_STYLE[b].fillOpacity)],
    'circle-stroke-opacity': ['case', hidden, 0, 0.95],
  },
  'quakes-recent': { 'circle-stroke-opacity': ['case', hidden, 0, ['*', 0.9, ['-', 1, age]]] },
  'quakes-selected': { 'circle-stroke-opacity': 1 },
} as Record<string, Record<string, ExpressionSpecification | number>>

function applyFade(map: MlMap, on: boolean, ph: number) {
  const f = on ? fadeFactor(ph) : null
  for (const [layer, props] of Object.entries(BASE_PAINT)) {
    for (const [prop, base] of Object.entries(props)) {
      map.setPaintProperty(layer, prop as 'circle-opacity', f ? (['*', f, base] as ExpressionSpecification) : base)
    }
  }
}

function depthFilter(depth: DepthFilter): FilterSpecification | null {
  return depth === 'all' ? null : ['==', ['get', 'band'], depth]
}

interface Props {
  fc: QuakeCollection | null
  times: number[]
  span: number
  depth: DepthFilter
  region: string
  view: ViewMode
  selectedId: string | null
  reduced: boolean
  fade: boolean
  minmag: number
  windowMs: number
  bbox: string | null
  /** Filled with a function that reads the current view as an API bbox. */
  boundsRef: { current: (() => Bbox) | null }
  onSelect: (id: string) => void
}

export function MapView({ fc, times, span, depth, region, view, selectedId, reduced, fade, minmag, windowMs, bbox, boundsRef, onSelect }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MlMap | null>(null)
  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect
  const fadeRef = useRef(fade)
  fadeRef.current = fade
  // life (ms) per event, computed once per data/window change and carried on the feature properties.
  const fcLife = useMemo<QuakeCollection | null>(() => {
    if (!fc) return null
    const lives = lifetimes(fc.features.map((f) => f.properties.mag), windowMs, minmag)
    return { ...fc, features: fc.features.map((f, i) => ({ ...f, properties: { ...f.properties, life: lives[i] } })) }
  }, [fc, windowMs, minmag])
  const [ready, setReady] = useState(false)
  const firstFit = useRef(true)

  useEffect(() => {
    const map = new MlMap({
      container: container.current!,
      style: STYLE_URL,
      center: [160, 20],
      zoom: 1,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
    })
    map.touchZoomRotate.disableRotation()
    map.addControl(new AttributionControl({ compact: true, customAttribution: 'Earthquakes: <a href="https://earthquake.usgs.gov/" target="_blank" rel="noopener">USGS</a>' }), 'bottom-right')
    map.addControl(new NavigationControl({ showCompass: false }), 'bottom-right')
    map.on('load', () => {
      map.addSource(SRC, { type: 'geojson', data: EMPTY })
      map.addLayer({
        id: 'quakes', type: 'circle', source: SRC,
        layout: { 'circle-sort-key': ['-', 0, ['number', ['get', 'mag'], 0]] },
        paint: {
          'circle-radius': zoomed(),
          'circle-color': byBand((b) => DEPTH_STYLE[b].color),
          'circle-opacity': ['case', hidden, 0, byBand((b) => DEPTH_STYLE[b].fillOpacity)],
          'circle-stroke-color': byBand((b) => DEPTH_STYLE[b].stroke),
          'circle-stroke-width': byBand((b) => DEPTH_STYLE[b].strokeWidth),
          'circle-stroke-opacity': ['case', hidden, 0, 0.95],
        },
      })
      map.addLayer({
        id: 'quakes-recent', type: 'circle', source: SRC,
        paint: {
          'circle-radius': zoomed(['+', 2, ['*', age, 14]]),
          'circle-color': 'rgba(0,0,0,0)',
          'circle-stroke-color': byBand((b) => DEPTH_STYLE[b].color),
          'circle-stroke-width': 1.5,
          'circle-stroke-opacity': ['case', hidden, 0, ['*', 0.9, ['-', 1, age]]],
        },
      })
      map.addLayer({
        id: 'quakes-selected', type: 'circle', source: SRC, filter: ['==', ['get', 'id'], ''],
        paint: {
          'circle-radius': zoomed(4),
          'circle-color': 'rgba(0,0,0,0)',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2,
        },
      })
      map.addSource(BBOX_SRC, { type: 'geojson', data: EMPTY_LINE })
      map.addLayer({
        id: BBOX_SRC, type: 'line', source: BBOX_SRC,
        paint: { 'line-color': '#b4bfcc', 'line-width': 1.5, 'line-dasharray': [3, 3] },
      })
      setReady(true)
    })
    // Pick the visible marker closest to the click, with a small tolerance for touch.
    map.on('click', (e) => {
      if (!map.getLayer('quakes')) return // style still loading
      const { x, y } = e.point
      const pad = 10
      const ph = usePlayback.getState().playhead
      let best: { id: string; d: number } | null = null
      for (const f of map.queryRenderedFeatures([[x - pad, y - pad], [x + pad, y + pad]], { layers: ['quakes'] })) {
        if ((f.properties.t as number) > ph || f.geometry.type !== 'Point') continue
        if (fadeRef.current && fadeOpacity(ph - (f.properties.t as number), f.properties.life as number) <= CLICK_MIN_FACTOR) continue
        const p = map.project(f.geometry.coordinates as [number, number])
        const d = Math.hypot(p.x - x, p.y - y)
        if (!best || d < best.d) best = { id: String(f.properties.id), d }
      }
      if (best) onSelectRef.current(best.id)
    })
    map.on('mouseenter', 'quakes', () => { map.getCanvas().style.cursor = 'pointer' })
    map.on('mouseleave', 'quakes', () => { map.getCanvas().style.cursor = '' })
    mapRef.current = map
    boundsRef.current = () => {
      const b = map.getBounds()
      return viewToBbox(b.getWest(), b.getSouth(), b.getEast(), b.getNorth())
    }
    return () => {
      boundsRef.current = null
      map.remove()
      mapRef.current = null
      setReady(false)
    }
  }, [])

  // Data + playhead sync. Feature ids are array indices; events [0, count) are visible.
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    ;(map.getSource(SRC) as GeoJSONSource).setData(fcLife ?? EMPTY)
    map.removeFeatureState({ source: SRC })
    const hw = span * HIGHLIGHT_FRACTION
    let shown = times.length // features without state are visible
    let ringed = new Set<number>()
    // Highlight rings only while playing, so a paused map stays calm.
    const apply = (ph: number, playing: boolean) => {
      const count = visibleCount(times, ph)
      for (let i = shown; i < count; i++) map.setFeatureState({ source: SRC, id: i }, { hidden: false })
      for (let i = count; i < shown; i++) map.setFeatureState({ source: SRC, id: i }, { hidden: true })
      shown = count
      const lo = playing ? visibleCount(times, ph - hw) : count
      const next = new Set<number>()
      for (let i = lo; i < count; i++) {
        next.add(i)
        map.setFeatureState({ source: SRC, id: i }, { age: reduced ? 0.35 : clamp((ph - times[i]) / hw, 0, 1) })
      }
      for (const i of ringed) if (!next.has(i)) map.setFeatureState({ source: SRC, id: i }, { age: 1 })
      ringed = next
    }
    const s0 = usePlayback.getState()
    apply(s0.playhead, s0.playing)
    return usePlayback.subscribe((s, prev) => {
      if (s.playhead !== prev.playhead || s.playing !== prev.playing) apply(s.playhead, s.playing)
    })
  }, [ready, fcLife, times, span, reduced])

  // Fade: one data-driven expression per paint property; the playhead is a literal, updated only when it changes.
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    applyFade(map, fade, usePlayback.getState().playhead)
    if (!fade) return
    return usePlayback.subscribe((s, prev) => {
      if (s.playhead !== prev.playhead) applyFade(map, true, s.playhead)
    })
  }, [ready, fade])

  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    for (const id of ['quakes', 'quakes-recent'] as const) map.setFilter(id, depthFilter(depth))
  }, [ready, depth])

  // Area outline (muted dashed line); empty when no bbox is set.
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    const src = map.getSource(BBOX_SRC) as GeoJSONSource
    const p = bbox?.split(',').map(Number)
    src.setData(p ? { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[p[0], p[1]], [p[2], p[1]], [p[2], p[3]], [p[0], p[3]], [p[0], p[1]]] } } : EMPTY_LINE)
  }, [ready, bbox])

  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    map.setFilter(LAYERS[2], ['==', ['get', 'id'], selectedId ?? ''])
  }, [ready, selectedId])

  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    map.fitBounds(regionById(region).bounds, { padding: 24, duration: firstFit.current || reduced ? 0 : 1200 })
    firstFit.current = false
  }, [ready, region])

  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    map.setProjection({ type: view === 'globe' ? 'globe' : 'mercator' })
  }, [ready, view])

  return <div ref={container} className="map" role="region" aria-label="Earthquake map" />
}
