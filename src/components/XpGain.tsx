'use client'

import type { CSSProperties } from 'react'
import styles from './XpGain.module.css'
import { rankRequirements } from '@/lib/playerProgress'
import { useLanguage } from '@/lib/i18n'

export function XpGain({ amount, totalXp = 0, compact = false }: { amount: number; totalXp?: number; compact?: boolean }) {
  const { language, t } = useLanguage()
  // A completed hand with unavailable/unrated strategy still deserves a
  // visible progress checkpoint.  Render +0 XP instead of hiding the bar so
  // the user can distinguish "no confirmed reward" from a stuck hand.
  if (!Number.isFinite(amount) || amount < 0) return null
  const xp = Math.max(0, totalXp)
  const current = [...rankRequirements].reverse().find((item) => xp >= item.xp) ?? rankRequirements[0]
  const next = rankRequirements.find((item) => item.xp > xp)
  const percent = next ? Math.min(100, ((xp - current.xp) / Math.max(1, next.xp - current.xp)) * 100) : 100
  const distance = Math.max(0, next ? next.xp - xp : 0)
  return <div className={`${styles.panel}${compact ? ` ${styles.compact}` : ''}`} role="status" aria-label={`+${amount} XP`}><div className={styles.gain}><span>+{amount}</span><small>XP</small></div><strong>{t(current.rank)}</strong><div className={styles.track} role="progressbar" aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${percent}%`, '--xp-fill': `${percent}%` } as CSSProperties} /></div><small>{next ? (language === 'ua' ? `До ${t(next.rank)} ще ${distance} XP` : `${distance} XP to ${t(next.rank)}`) : (language === 'ua' ? 'Максимальний ранг' : 'Maximum rank')}</small></div>
}
