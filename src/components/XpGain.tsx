'use client'

import styles from './XpGain.module.css'
import { rankRequirements } from '@/lib/playerProgress'

export function XpGain({ amount, totalXp = 0 }: { amount: number; totalXp?: number }) {
  if (!Number.isFinite(amount) || amount <= 0) return null
  const xp = Math.max(0, totalXp)
  const current = [...rankRequirements].reverse().find((item) => xp >= item.xp) ?? rankRequirements[0]
  const next = rankRequirements.find((item) => item.xp > xp)
  const percent = next ? Math.min(100, ((xp - current.xp) / Math.max(1, next.xp - current.xp)) * 100) : 100
  return <div className={styles.panel} role="status" aria-label={`+${amount} XP`}><div className={styles.gain}><span>+{amount}</span><small>XP</small></div><strong>{current.rank}</strong><div className={styles.track}><i style={{ width: `${percent}%` }} /></div><small>{next ? `${Math.max(0, next.xp - xp)} XP to ${next.rank}` : 'Maximum rank'}</small></div>
}
