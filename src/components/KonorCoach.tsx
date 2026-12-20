'use client'

import { useId } from 'react'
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
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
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
      <svg className={`${styles.coachArt} ${styles[`mood--${mood}`]}`} viewBox="0 0 220 200" aria-hidden="true">
        <defs>
          <linearGradient id={`${id}-bg`} x2="1" y2="1"><stop stopColor="#213c55"/><stop offset=".55" stopColor="#15283d"/><stop offset="1" stopColor="#0b1725"/></linearGradient>
          <radialGradient id={`${id}-light`} cx="50%" cy="37%" r="60%"><stop stopColor="#83a8c0" stopOpacity=".34"/><stop offset="1" stopColor="#13243a" stopOpacity="0"/></radialGradient>
          <linearGradient id={`${id}-skin`} x1=".15" y1="0" x2=".8" y2="1"><stop stopColor="#f0c7a8"/><stop offset=".55" stopColor="#d9a17e"/><stop offset="1" stopColor="#b97761"/></linearGradient>
          <linearGradient id={`${id}-beard`} x1="0" y1="0" x2=".7" y2="1"><stop stopColor="#493a36"/><stop offset=".55" stopColor="#2e2b2d"/><stop offset="1" stopColor="#1e242b"/></linearGradient>
          <linearGradient id={`${id}-jacket`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#243d58"/><stop offset="1" stopColor="#101b2b"/></linearGradient>
          <linearGradient id={`${id}-shirt`} x2="0" y2="1"><stop stopColor="#f1eee8"/><stop offset="1" stopColor="#aab9c3"/></linearGradient>
          <filter id={`${id}-shadow`} x="-30%" y="-20%" width="160%" height="160%"><feGaussianBlur stdDeviation="5"/></filter>
        </defs>
        <rect width="220" height="200" rx="18" fill={`url(#${id}-bg)`}/>
        <rect width="220" height="200" rx="18" fill={`url(#${id}-light)`}/>
        <path d="M23 201q4-37 35-53l27-11h50l27 11q31 16 35 53z" fill="#030912" opacity=".45" filter={`url(#${id}-shadow)`}/>
        <path d="M15 201q4-36 38-54l34-13h52l34 13q34 18 38 54z" fill={`url(#${id}-jacket)`} stroke="#58718a" strokeWidth="1.5"/>
        <path d="m76 137 34 37 34-37-18-12H94z" fill={`url(#${id}-shirt)`} stroke="#9fb0bc" strokeWidth="1.1"/>
        <path d="m105 155-7 9 12 21 12-21-7-9-5 5z" fill="#35658b" stroke="#80a3bb" strokeWidth="1"/>
        <path d="m75 139 35 35-14 5-31-31zm70 0-35 35 14 5 31-31z" fill="#192e46" stroke="#607b92" strokeWidth="1.1"/>
        <path d="M49 69q0-47 61-50 60 2 61 52l-6 44q-9 34-34 47l-21 8-22-8q-27-15-34-48z" fill={`url(#${id}-skin)`} stroke="#f1c7aa" strokeWidth="1.5"/>
        <path d="M48 70q-4-45 42-55 33-10 61 6 27 16 23 53l-10-13-8-18-19 3-24-12-25 12-22 1-12 20z" fill="#302a29" stroke="#6d5b55" strokeWidth="2"/>
        <path d="M55 55q9-23 31-31m15-6q29-9 50 10" fill="none" stroke="#5a4841" strokeWidth="3" strokeLinecap="round" opacity=".75"/>
        <path d="M50 73q-13-10-15 7 1 16 17 17m115-24q13-10 15 7-1 16-17 17" fill="#d39576" stroke="#efc0a1" strokeWidth="2"/>
        <path d={mood === 'impressed' ? 'M69 77q13-11 28-2m27 0q15-9 28 2' : mood === 'thinking' ? 'M69 80q13-5 28-1m27 2q15-9 28 0' : mood === 'disappointed' ? 'M69 76q13 2 28 6m27 0q15-8 28-8' : mood === 'happy' ? 'M69 79q13-7 28-2m27 0q15-6 28 2' : 'M69 80q13-8 28-1m27 0q15-7 28 1'} fill="none" stroke="#49352e" strokeWidth="4" strokeLinecap="round"/>
        <path d="M70 91q12-8 26 0m28 0q14-8 27 0" fill="none" stroke="#f8eee6" strokeWidth="4.5" strokeLinecap="round"/>
        <ellipse cx="83" cy="91" rx="3.1" ry="4.1" fill="#493e39"/><ellipse cx="137" cy="91" rx="3.1" ry="4.1" fill="#493e39"/>
        <circle cx="84" cy="90" r="1" fill="#fff"/><circle cx="138" cy="90" r="1" fill="#fff"/>
        <path d="M73 84q-17 0-17 12v2q0 11 15 11h17q12 0 12-12v-2q0-11-12-11zm47 11q0-11 12-11h17q15 0 15 12v2q0 11-17 11h-15q-12 0-12-12z" fill="none" stroke="#283746" strokeWidth="3.4"/>
        <path d="M100 91h10m42 0 10-2" fill="none" stroke="#283746" strokeWidth="3" strokeLinecap="round"/>
        <path d="M108 94q-2 16-9 24 7 5 16 1" fill="none" stroke="#a96653" strokeWidth="2.4" strokeLinecap="round"/>
        <path d="M83 123q27-9 54 0l-5 21q-22 12-44 0z" fill={`url(#${id}-beard)`} stroke="#66504a" strokeWidth="1.4"/>
        <path d="M87 124q22 7 46 0m-37 14q13 5 27 0" fill="none" stroke="#77615a" strokeWidth="1.3" opacity=".7"/>
        <path className={styles.mouth} d={mood === 'happy' ? 'M96 130q14 11 28 0' : mood === 'impressed' ? 'M99 128q11 14 22 0' : mood === 'disappointed' ? 'M98 134q13-9 26 0' : mood === 'thinking' ? 'M101 132q8-3 17 0' : 'M99 131q12 2 24 0'} fill="none" stroke="#f0c6aa" strokeWidth="2.7" strokeLinecap="round"/>
        <path d="M20 185q14-7 30-6m150 0q-16-2-30 6" fill="none" stroke="#708ba3" strokeWidth="1.3" opacity=".7"/>
        <text x="49" y="187" fill="#d7e2eb" fontFamily="Arial, sans-serif" fontSize="8.5" fontWeight="700" letterSpacing="1.55">SHARKY</text>
        <path d="m170 176 4 5 4-5-4-3z" fill="#a9c1d1"/>
        <path d="M17 168h186" stroke="#b4cad8" strokeOpacity=".1"/>
      </svg>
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
