'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { TopNav } from './TopNav'
import { HistoryPage } from './HistoryPage'
import { useLanguage } from '@/lib/i18n'

interface Bucket { decisions: number; correctDecisions: number; partialDecisions: number }
interface ReviewStats { hands: number; ratedDecisions: number; evLossBb: number; verifiedEvDecisions?: number; modelEvLossBb?: number; modelEvDecisions?: number; byStreet: Record<string, Bucket> }
const streets = ['preflop', 'flop', 'turn', 'river'] as const

export function ReviewPage() {
  const { language, t } = useLanguage()
  const ua = language === 'ua'
  const [stats, setStats] = useState<ReviewStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [street, setStreet] = useState<typeof streets[number]>('preflop')
  const [metric, setMetric] = useState<'decisions' | 'correct'>('decisions')
  const [history, setHistory] = useState(true)

  useEffect(() => {
    let cancelled = false
    async function load() {
      const initData = window.Telegram?.WebApp?.initData
      if (!initData) {
        setError('Profile data is available only inside Telegram.')
        setLoading(false)
        return
      }
      try {
        const response = await fetch('/api/profile', { headers: { 'X-Telegram-Init-Data': initData } })
        const data = await response.json()
        if (!response.ok || !data.stats) throw new Error('Could not load profile data')
        if (!cancelled) setStats(data.stats as ReviewStats)
      } catch {
        if (!cancelled) setError('Could not load profile data')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [])

  const label = (s: string) => t(s[0].toUpperCase() + s.slice(1))
  const max = Math.max(1, ...streets.map(s => stats?.byStreet?.[s]?.decisions ?? 0))
  const selected = stats?.byStreet?.[street]
  return <main className="page">
    <TopNav active="review" setupParams={new URLSearchParams()} />
    <div className="blue-review-title"><div><h1>{ua ? 'Розбір гри' : 'Game review'}</h1><p>{ua ? 'Рішення, помилки та прогрес' : 'Decisions, mistakes and progress'}</p></div><Link className="btn" href="/history">{t('history')}</Link></div>
    {loading ? <section className="card">{t('Loading history…')}</section> : error ? <section className="card">{t(error)}</section> : stats && <>
      <div className="blue-review-metrics">
        <div className="blue-review-metric"><span>{t('Rated decisions')}</span><strong>{stats.ratedDecisions}</strong><span>{t('Played hands')}: {stats.hands}</span></div>
        <div className="blue-review-metric"><span>{t('Verified EV loss')}</span><strong>{(stats.verifiedEvDecisions ?? 0) > 0 && Number.isFinite(stats.evLossBb) ? stats.evLossBb.toFixed(2) + ' BB' : '—'}</strong><span>{ua ? 'Збережені результати' : 'Saved results'}</span></div>
        <div className="blue-review-metric"><span>{ua ? 'Оцінені втрати Model EV' : 'Estimated Model EV loss'}</span><strong>{typeof stats.modelEvLossBb === 'number' && Number.isFinite(stats.modelEvLossBb) && (stats.modelEvDecisions ?? 0)>0 ? stats.modelEvLossBb.toFixed(2) + ' BB' : '—'}</strong><span>{stats.modelEvDecisions ?? 0} {t('Decisions')}</span></div>
        <div className="blue-review-metric"><span>{ua ? 'Модельні оцінки' : 'Model estimates'}</span><strong>{stats.modelEvDecisions ?? 0}</strong><span>{ua ? 'Окремо від підтвердженого EV' : 'Separate from verified EV'}</span></div>
      </div>
      <section className="card">
        <h2>{ua ? 'Рішення за вулицями' : 'Decisions by street'}</h2>
        <div className="blue-review-filter">
          <button className="btn" aria-pressed={metric === 'decisions'} onClick={() => setMetric('decisions')}>{t('Decisions')}</button>
          <button className="btn" aria-pressed={metric === 'correct'} onClick={() => setMetric('correct')}>{ua ? 'Правильні рішення' : 'Correct decisions'}</button>
        </div>
        <div className="blue-review-bars">{streets.map(s => {
          const bucket = stats.byStreet?.[s]
          const count = bucket?.decisions ?? 0
          const correct = count > 0 ? Math.max(0, Math.min(100, Math.round((bucket?.correctDecisions ?? 0) * 100 / count))) : null
          const percent = metric === 'decisions' ? count * 100 / max : correct ?? 0
          return <button key={s} className="blue-review-bar" type="button" aria-pressed={street === s} onClick={() => setStreet(s)}>
            <b>{label(s)}</b><span>{metric === 'decisions' ? count : correct === null ? '—' : correct + '%'}</span>
            <span className={'blue-review-track blue-review-track--' + s}><i style={{ width: percent + '%' }} /></span>
            <small>{count} {t('Decisions')}</small>
          </button>
        })}</div>
        <div className="blue-review-detail">
          <strong>{label(street)}</strong>
          <div><span>{t('Decisions')}</span><b>{selected?.decisions ?? 0}</b></div>
          <div><span>{ua ? 'Правильні' : 'Correct'}</span><b>{selected?.correctDecisions ?? 0}</b></div>
          <div><span>{ua ? 'Частково правильні' : 'Partial'}</span><b>{selected?.partialDecisions ?? 0}</b></div>
          <div><span>{ua ? 'Помилки' : 'Mistakes'}</span><b className="club-mistake">{Math.max(0,(selected?.decisions ?? 0)-(selected?.correctDecisions ?? 0)-(selected?.partialDecisions ?? 0))}</b></div>
        </div>
        <p className="blue-review-hint">{ua ? 'Показані збережені оцінки. Частота правильних рішень не є EV.' : 'Saved ratings only. Correct-decision frequency is not EV.'}</p>
        <Link className="btn btn--primary blue-review-link" href="/play">{ua ? 'Продовжити тренування' : 'Continue training'}</Link>
      </section>
    </>}
    <section className="card">
      <h2>{ua ? 'Розбір роздач' : 'Hand review'}</h2>
      <button className="btn" type="button" aria-expanded={history} onClick={() => setHistory(v => !v)}>{history ? (ua ? 'Згорнути історію' : 'Close history') : (ua ? 'Показати історію' : 'Show history')}</button>
    </section>
    {history && <HistoryPage embedded />}
  </main>
}
