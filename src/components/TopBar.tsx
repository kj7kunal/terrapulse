import { t, type MessageKey } from '../i18n'
import { DEPTH_BANDS } from '../lib/quake'
import { REGIONS } from '../lib/regions'
import { TZS, type Tz } from '../lib/time'
import { MINMAGS, type DepthFilter, type UrlState, type ViewMode } from '../lib/url'
import { Segmented } from './Segmented'

interface Props { url: UrlState; setUrl: (p: Partial<UrlState>) => void; onAbout: () => void }

export function TopBar({ url, setUrl, onAbout }: Props) {
  const regionOptions = (group: 'area' | 'ring') =>
    REGIONS.filter((r) => r.group === group).map((r) => (
      <option key={r.id} value={r.id}>{t(`region.${r.id}` as MessageKey)}</option>
    ))
  return (
    <header className="topbar">
      <div className="brand">
        <svg className="logo" viewBox="0 0 32 32" aria-hidden="true">
          <circle cx="16" cy="16" r="4" fill="var(--accent)" />
          <circle cx="16" cy="16" r="9" fill="none" stroke="var(--accent)" strokeOpacity="0.55" strokeWidth="1.5" />
          <circle cx="16" cy="16" r="14" fill="none" stroke="var(--accent)" strokeOpacity="0.22" strokeWidth="1.5" />
        </svg>
        <div>
          <h1>{t('app.name')}</h1>
          <p className="tagline">{t('app.tagline')}</p>
        </div>
      </div>
      <div className="controls" role="group" aria-label={t('controls.label')}>
        <label className="field">
          <span>{t('controls.region')}</span>
          <select value={url.region} onChange={(e) => setUrl({ region: e.target.value })}>
            <optgroup label={t('controls.regionGroupAreas')}>{regionOptions('area')}</optgroup>
            <optgroup label={t('controls.regionGroupRing')}>{regionOptions('ring')}</optgroup>
          </select>
        </label>
        <label className="field">
          <span>{t('controls.minmag')}</span>
          <select value={String(url.minmag)} onChange={(e) => setUrl({ minmag: Number(e.target.value) })}>
            {MINMAGS.map((m) => <option key={m} value={m}>{t('minmag.option', { value: m })}</option>)}
          </select>
        </label>
        <label className="field">
          <span>{t('controls.depth')}</span>
          <select value={url.depth} onChange={(e) => setUrl({ depth: e.target.value as DepthFilter })}>
            {(['all', ...DEPTH_BANDS] as DepthFilter[]).map((d) => <option key={d} value={d}>{t(`depth.${d}` as MessageKey)}</option>)}
          </select>
        </label>
        <Segmented<Tz>
          label={t('controls.tz')} value={url.tz} onChange={(tz) => setUrl({ tz })}
          options={TZS.map((z) => ({ value: z, label: t(`tz.${z}` as MessageKey) }))}
        />
        <Segmented<ViewMode>
          label={t('controls.view')} value={url.view} onChange={(view) => setUrl({ view })}
          options={[{ value: 'map', label: t('view.map') }, { value: 'globe', label: t('view.globe') }]}
        />
        <button type="button" className="btn ghost" onClick={onAbout}>{t('controls.about')}</button>
      </div>
    </header>
  )
}
