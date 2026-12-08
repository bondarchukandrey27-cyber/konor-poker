'use client'

import styles from './XpGain.module.css'

export function XpGain({ amount }: { amount: number }) {
  if (!Number.isFinite(amount) || amount <= 0) return null
  return <div className={styles.gain} role="status" aria-label={`+${amount} XP`}><span>+{amount}</span><small>XP</small></div>
}
