import { useState } from 'react'
import { t, type MessageKey } from '../i18n'
import { DEPTH_BANDS, DEPTH_STYLE, magnitudeRadius } from '../lib/quake'

const MAGS = [4, 5, 6, 7, 8]

export function Legend({ fade }: { fade: boolean }) {
  const [open] = useState(() => window.matchMedia('(min-width: 720px)').matches)
  const radii = MAGS.map((m) => magnitudeRadius(m))
  const h = radii[radii.length - 1] * 2 + 2
  let cx = 0
  const circles = radii.map((r, i) => {
    cx += (i === 0 ? 0 : radii[i - 1] + 8) + r
    return { r, cx, m: MAGS[i] }
  })
  const w = cx + radii[radii.length - 1] + 2
  return (
    <details className="legend" open={open}>
      <summary>{t('legend.title')}</summary>
      <div className="legend-body">
        <p className="legend-h">{t('legend.size')}</p>
        <svg width={w} height={h + 14} aria-hidden="true">
          {circles.map((c) => (
            <g key={c.m}>
              <circle cx={c.cx} cy={h - c.r - 1} r={c.r} fill="var(--shallow)" fillOpacity={0.85} stroke="rgba(10,14,19,0.85)" strokeWidth={0.75} />
              <text x={c.cx} y={h + 11} textAnchor="middle">M{c.m}</text>
            </g>
          ))}
        </svg>
        <p className="legend-note">{t('legend.sizeNote')}</p>
        <p className="legend-h">{t('legend.depth')}</p>
        <ul className="legend-depth">
          {DEPTH_BANDS.map((b) => (
            <li key={b}>
              <svg width="18" height="18" aria-hidden="true">
                <circle cx="9" cy="9" r="6.5" fill={DEPTH_STYLE[b].color} fillOpacity={DEPTH_STYLE[b].fillOpacity}
                  stroke={b === 'shallow' ? DEPTH_STYLE[b].color : DEPTH_STYLE[b].stroke} strokeWidth={DEPTH_STYLE[b].strokeWidth} />
              </svg>
              {t(`depth.${b}` as MessageKey)}
            </li>
          ))}
          <li>
            <svg width="18" height="18" aria-hidden="true"><circle cx="9" cy="9" r="7" fill="none" stroke="var(--shallow)" strokeOpacity="0.7" strokeWidth="1.5" /></svg>
            {t('legend.recent')}
          </li>
          <li>
            <svg width="18" height="18" aria-hidden="true"><circle cx="9" cy="9" r="7" fill="none" stroke="#fff" strokeWidth="2" /></svg>
            {t('legend.selected')}
          </li>
        </ul>
        {fade && <p className="legend-note">{t('legend.fade')}</p>}
      </div>
    </details>
  )
}
