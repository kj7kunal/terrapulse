import { useEffect, useRef } from 'react'
import { t } from '../i18n'
import { IconClose } from './Icons'

interface Props { open: boolean; onClose: () => void; effective: number; requested: number }

export function AboutDialog({ open, onClose, effective, requested }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog ref={ref} className="about" aria-labelledby="about-title" onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose() }}>
      <div className="about-body">
        <header className="detail-head">
          <h2 id="about-title">{t('about.title')}</h2>
          <button type="button" className="icon-btn" aria-label={t('about.close')} onClick={onClose}><IconClose /></button>
        </header>
        <p>{t('about.intro')}</p>
        <h3>{t('about.disclaimerHeading')}</h3>
        <p className="callout">{t('about.disclaimer')}</p>
        <h3>{t('about.dataHeading')}</h3>
        <p>{t('about.data')}</p>
        <p>{t('about.cache')}</p>
        <p>{t('about.analytics')}</p>
        <p>
          {t('about.threshold', { effective, requested })}
          {effective > requested && <> {t('about.thresholdRaised')}</>}
        </p>
        <h3>{t('about.magnitudeHeading')}</h3>
        <p>{t('about.magnitude')}</p>
        <h3>{t('about.readingHeading')}</h3>
        <p>{t('about.encoding')}</p>
        <p>{t('about.regions')}</p>
        <p>{t('about.playback')}</p>
        <h3>{t('about.linksHeading')}</h3>
        <ul>
          <li><a href="https://earthquake.usgs.gov/" target="_blank" rel="noopener noreferrer">{t('about.linkUsgs')}</a></li>
          <li><a href="https://www.jma.go.jp/jma/indexe.html" target="_blank" rel="noopener noreferrer">{t('about.linkJma')}</a></li>
        </ul>
      </div>
    </dialog>
  )
}
