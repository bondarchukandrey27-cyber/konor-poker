'use client'

import { clubPortraitUri } from '@/lib/clubPortrait'
import styles from './KonorCoach.module.css'
import { useLanguage } from '@/lib/i18n'

export type SeaRating = 'fish' | 'octopus' | 'dolphin' | 'barracuda' | 'shark'
export type CoachRating = 'green' | 'yellow' | 'red' | 'unavailable'
type CoachMood = 'neutral' | 'happy' | 'impressed' | 'thinking' | 'disappointed'

export function SeaCharacter({ species, label }: { species: SeaRating; label?: string }) {
  return <svg className={styles.seaCharacter} viewBox="0 0 64 48" role="img" aria-label={label ?? species}>
    <g fill="#7893aa" stroke="#c5d5e2" strokeWidth="1.7" strokeLinejoin="round">
      {species === 'fish' && <><path d="M7 24Q23 7 46 24 23 41 7 24Z"/><path d="m45 24 12-10v20z"/><path d="m24 15 7-7 7 9" fill="#526e87"/><circle cx="19" cy="21" r="2" fill="#101a27"/></>}
      {species === 'octopus' && <><path d="M16 28V23a16 16 0 1 1 32 0v5q-8 8-16 0-8 8-16 0Z"/><path d="M18 30q-8 9 0 12m6-11q-5 12 2 13m8-13q0 12 7 13m8-14q8 8 3 12" fill="none"/><circle cx="27" cy="22" r="1.8" fill="#101a27"/><circle cx="37" cy="22" r="1.8" fill="#101a27"/></>}
      {species === 'dolphin' && <><path d="M6 28Q22 8 45 17l12-5-7 12 7 8-14-4Q27 43 6 28Z"/><path d="m25 19 8-11 3 14" fill="#526e87"/><circle cx="21" cy="23" r="1.7" fill="#101a27"/></>}
      {species === 'barracuda' && <><path d="M5 24q18-16 44-7l11 7-11 7Q23 40 5 24Z"/><path d="m48 24 11-9v18z"/><path d="m26 18 6-9 7 11" fill="#526e87"/><path d="m22 27 10 3 12-3" fill="none" stroke="#344d63"/><circle cx="17" cy="22" r="1.6" fill="#101a27"/></>}
      {species === 'shark' && <><path d="M5 28Q25 9 49 20l10 8-13 4Q25 44 5 28Z"/><path d="m47 23 12-10-3 14 3 12-14-8z"/><path d="m26 19 8-12 7 16" fill="#526e87"/><path d="m26 33 4 3 4-3 4 3 4-4" fill="none"/><circle cx="19" cy="23" r="1.7" fill="#101a27"/></>}
    </g>
  </svg>
}

/** SHARKY is an original, illustrated poker coach; expression changes preserve the same portrait. */
export function KonorCoach({ message, personalAdvice, rating = 'unavailable', coachTier, position, street, action, frequency, evActions, evLoss, evUnavailable, evSource, hidden = false }: {
  message: string
  personalAdvice?: string | null
  rating?: CoachRating
  coachTier?: SeaRating | null
  position?: string
  street?: string
  action?: string
  frequency?: number
  evActions?: { label: string; ev: number; frequency?: number; selected: boolean; error?: number }[]
  evLoss?: number
  evUnavailable?: boolean
  evSource?: 'all-in-equity' | 'preflop-full-hand-model' | 'postflop-continuation-model'
  hidden?: boolean
}) {
  const { t } = useLanguage()
  if (hidden) return null
  const displayRating: CoachRating = coachTier
    ? coachTier === 'shark' || coachTier === 'barracuda' ? 'green'
      : coachTier === 'dolphin' || coachTier === 'octopus' ? 'yellow' : 'red'
    : rating
  const mood: CoachMood = rating === 'green' && (frequency ?? 0) >= 50 ? 'impressed'
    : rating === 'green' ? 'happy'
      : rating === 'yellow' ? 'thinking'
        : rating === 'red' ? 'disappointed' : 'neutral'
  const creature: SeaRating | undefined = coachTier ?? (rating === 'unavailable' ? undefined
    : rating === 'red' ? 'fish'
      : (frequency ?? 0) >= 50 ? 'shark'
        : (frequency ?? 0) >= 20 ? 'barracuda'
          : (frequency ?? 0) >= 10 ? 'dolphin' : 'octopus')

  return <section className={`card ${styles.coach} ${styles[`coach--${displayRating}`]}`} aria-live="polite" key={`${position}-${street}-${action}-${displayRating}-${coachTier ?? ''}`}>
    <div className={styles.portrait} aria-label={t('SHARKY poker coach portrait')} role="img">
      <img className={`${styles.coachArt} ${styles[`mood--${mood}`]}`} src={clubPortraitUri('KONOR', mood === 'neutral' ? 'calm' : mood)} alt="" />
      <span className={styles.portraitGlow} />
    </div>
    <div className={styles.copy}>
      <div className={styles.heading}><div className={styles.title}>KONOR <span>{t('POKER COACH')}</span></div>
        {creature && <div className={styles.rank}><SeaCharacter species={creature} label={t(creature)} /><span>{t(creature)}</span></div>}
      </div>
      <div className={styles.ratingRow}><span className={`${styles.rating} ${styles[`rating--${displayRating}`]}`}><i />{coachTier ? t(coachTier.toUpperCase()) : rating === 'unavailable' ? t('Review') : t(rating.toUpperCase())}</span><span className={styles.context}>{[action, position, street].filter(Boolean).join(' · ')}</span></div>
      <p key={message} className={styles.comment}>{message}</p>
      {personalAdvice && <details className={styles.coachDetails}><summary>{t('Personal Coach')}</summary><p className={styles.comment}>{personalAdvice}</p></details>}
      {evActions && evActions.length > 0 && evLoss !== undefined && <details className={styles.evPanel} open>
        <summary className={styles.evHeader}><strong>{t('Decision EV')}</strong><span>{t('EV loss')}: {evLoss.toFixed(2)} BB</span></summary>
        <div className={styles.evRows}>
          {evActions.map((row) => {
            const best = row.ev >= Math.max(...evActions.map((item) => item.ev)) - 0.001
            const rowClass = [styles.evRow, row.selected && styles.evRowChosen, best && styles.evRowBest].filter(Boolean).join(' ')
            return <div key={row.label} className={rowClass}>
              <span>{row.label}{row.selected ? <i>{t('Your choice')}</i> : null}{best ? <i>{t('Best EV')}</i> : null}</span>
              <small>{row.frequency === undefined ? '—' : `${row.frequency.toFixed(1)}%`}{row.error !== undefined ? ` ±${row.error.toFixed(2)}` : ''}</small>
              <b>{row.ev >= 0 ? '+' : ''}{row.ev.toFixed(2)} BB</b>
            </div>
          })}
        </div>
        <p className={styles.evNote}>{t('Chip EV · BB (no ICM)')}{evSource === 'all-in-equity' && <> · All-in EV · <a href="https://georgelipoker.com/data" target="_blank" rel="noreferrer">George Li, georgelipoker.com</a> (CC BY 4.0)</>}{evSource === 'preflop-full-hand-model' && <> · Model EV · Monte Carlo continuation</>}{evSource === 'postflop-continuation-model' && <> · {t('Model EV')} · Monte Carlo</>}</p>
      </details>}
      {evUnavailable && <p className={styles.evNote}>{t('EV is unavailable for this decision.')}</p>}
    </div>
  </section>
}
