import type { EventsResponse } from '../../shared/contract'
import { t, type MessageKey } from '../i18n'
import { DEPTH_STYLE, depthBand } from '../lib/quake'
import { formatDateTime, type Tz } from '../lib/time'
import { IconClose } from './Icons'

interface Props { data: EventsResponse | null; index: number | undefined; tz: Tz; onClose: () => void }

const coord = (v: number, pos: string, neg: string) => `${Math.abs(v).toFixed(2)}°${v >= 0 ? pos : neg}`

export function DetailPanel({ data, index, tz, onClose }: Props) {
  if (!data) return null
  const close = (
    <button type="button" className="icon-btn" aria-label={t('detail.close')} onClick={onClose}><IconClose /></button>
  )
  if (index === undefined) {
    return (
      <aside className="detail" aria-labelledby="detail-title">
        <header className="detail-head"><h2 id="detail-title">{t('detail.title')}</h2>{close}</header>
        <p className="muted">{t('detail.missing')}</p>
      </aside>
    )
  }
  const e = data.events
  const id = e.id[index]
  const mag = e.mag[index]
  const depth = e.depth[index]
  const band = depthBand(depth)
  const status = e.status[index]
  const statusKey = `detail.status.${status}` as MessageKey
  return (
    <aside className="detail" aria-labelledby="detail-title">
      <header className="detail-head">
        <div>
          <p className="eyebrow">{t('detail.title')}</p>
          <h2 id="detail-title">
            {mag != null ? `M ${mag.toFixed(1)}` : t('detail.magUnknown')}
            {e.magType[index] && <span className="magtype">{e.magType[index]}</span>}
          </h2>
        </div>
        {close}
      </header>
      <p className="place">{e.place[index] ?? t('detail.unknownPlace')}</p>
      <dl className="facts">
        <dt>{t('detail.origin')}</dt>
        <dd>
          <time dateTime={new Date(e.t[index]).toISOString()}>{formatDateTime(e.t[index], 'utc')}</time>
          {tz !== 'utc' && <><br /><time>{formatDateTime(e.t[index], tz)}</time></>}
        </dd>
        <dt>{t('detail.location')}</dt>
        <dd>{coord(e.lat[index], 'N', 'S')}, {coord(e.lon[index], 'E', 'W')}</dd>
        <dt>{t('detail.depth')}</dt>
        <dd>
          <span className="swatch" style={{ background: DEPTH_STYLE[band].color }} aria-hidden="true" />
          {depth != null ? t('detail.km', { value: depth.toFixed(1) }) : t('detail.unknown')}
          <span className="muted"> · {t(`depth.short.${band}` as MessageKey)}</span>
        </dd>
        <dt>{t('detail.status')}</dt>
        <dd>{statusKey in { 'detail.status.automatic': 1, 'detail.status.reviewed': 1 } ? t(statusKey) : status}</dd>
        <dt>{t('detail.tsunami')}</dt>
        <dd>{e.tsunami[index] ? t('detail.tsunamiYes') : t('detail.tsunamiNo')} <span className="muted">({t('detail.tsunamiNote')})</span></dd>
        <dt>{t('detail.updated')}</dt>
        <dd>{formatDateTime(e.updated[index], tz, { seconds: false })}</dd>
        <dt>{t('detail.id')}</dt>
        <dd><code>{id}</code></dd>
      </dl>
      <a className="btn link-out" href={`https://earthquake.usgs.gov/earthquakes/eventpage/${encodeURIComponent(id)}`} target="_blank" rel="noopener noreferrer">
        {t('detail.link')} <span aria-hidden="true">↗</span>
      </a>
      <p className="note">{t('detail.note')}</p>
    </aside>
  )
}
