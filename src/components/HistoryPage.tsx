'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useLanguage } from '@/lib/i18n'
import { TopNav } from './TopNav'
import { tournamentName } from '@/lib/mttTournaments'

interface HistoryAction {
  position?: string
  action?: string
  selected?: string
  grade?: string | null
  street?: string
  tournament?: { number: number; handNumber: number; handCount: number; handId: string }
}
interface HistoryHand {
  id: string | number
  format: string
  range_type: string | null
  players: number
  hero_position: string
  stack_bb: number
  hero_hand: string
  board: string[]
  actions: unknown[]
  result: string
  is_correct: boolean | null
  created_at: string
}

export function HistoryPage({ embedded = false }: { embedded?: boolean }) {
  const { t, language } = useLanguage()
  const [hands, setHands] = useState<HistoryHand[]>([])
  const [filter, setFilter] = useState<'all' | 'mistakes' | 'correct'>('mistakes')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function loadHistory() {
      const initData = window.Telegram?.WebApp?.initData
      if (!initData) {
        setError('Open Konor Poker inside Telegram to view your history')
        setLoading(false)
        return
      }
      try {
        const response = await fetch('/api/history', { headers: { 'X-Telegram-Init-Data': initData } })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Could not load hand history')
        if (!cancelled) setHands(data.hands ?? [])
      } catch {
        if (!cancelled) setError('Could not load hand history')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void loadHistory()
    return () => { cancelled = true }
  }, [])

  const actionLabel = (value: unknown) => {
    if (!value || typeof value !== 'object') return ''
    const action = value as HistoryAction
    const selected = typeof action.selected === 'string' ? action.selected : typeof action.action === 'string' ? action.action : ''
    return [action.street ? t(action.street[0].toUpperCase() + action.street.slice(1)) : '', action.position ?? '', selected ? t(selected[0].toUpperCase() + selected.slice(1)) : '', action.grade ? t(action.grade[0].toUpperCase() + action.grade.slice(1)) : ''].filter(Boolean).join(' · ')
  }

  const visibleHands = hands.filter(hand => filter === 'all' || hand.is_correct === (filter === 'correct'))
  return (
    <>
      {!embedded && <TopNav active="history" setupParams={new URLSearchParams()} />}
      <section className="card">
        <h1>{t('Hand history')}</h1>
        <p className="muted">{t('Last 100 saved hands')}</p>
        <div className="blue-review-filter">{(['mistakes','all','correct'] as const).map(option => <button className="btn" key={option} type="button" aria-pressed={filter === option} onClick={() => setFilter(option)}>{language === 'ua' ? ({ mistakes:'Помилки',all:'Усі',correct:'Правильні' })[option] : ({mistakes:'Mistakes',all:'All',correct:'Correct'})[option]}</button>)}</div>
      </section>
      {loading ? <section className="card"><p>{t('Loading history…')}</p></section>
        : error ? <section className="card"><p>{t(error)}</p></section>
          : hands.length === 0 ? <section className="card"><p>{t('No hands saved yet.')}</p></section>
            : visibleHands.length === 0 ? <section className="card">{language === 'ua' ? 'Немає роздач за цим фільтром.' : 'No hands match this filter.'}</section>
            : visibleHands.map((hand) => {
              const tagged = hand.actions.find((value) => value && typeof value === 'object' && 'tournament' in value) as HistoryAction | undefined
              return (
              <section className="card club-history-hand" key={hand.id}>
                <div className="club-history-head">
                  <strong>{hand.format.toUpperCase()} · {hand.hero_position}</strong>
                  <span className={hand.is_correct === false ? "club-mistake" : hand.is_correct === true ? "club-correct" : "muted"}>{hand.is_correct === null ? t('Not graded') : hand.is_correct ? t('All decisions correct') : t('Mistakes found')}</span>
                </div>
                <div className="club-history-summary"><strong>{hand.hero_hand}</strong><span>{hand.stack_bb} BB · {hand.players} {t('players')}</span></div>
                {tagged?.tournament && <p className="muted">{tournamentName(tagged.tournament.number)}</p>}
                {hand.format === 'mtt' && tagged?.tournament?.handId && <Link className="btn" href={`/play?replayHand=${encodeURIComponent(tagged.tournament.handId)}`}>{hand.is_correct === false ? t('Practice this decision again') : t('Replay this hand')}</Link>}
                {hand.board.length > 0 && <p>{t('Board:')} {hand.board.join(' ')}</p>}
                <p>{t('Result:')} {t(hand.result)}</p>
                <p className="muted">{hand.created_at ? new Date(hand.created_at).toLocaleString(language === 'ua' ? 'uk-UA' : 'en-US') : ''}</p>
                <details>
                  <summary>{t('Actions ({{count}})', { count: hand.actions.length })}</summary>
                  <ul className="club-action-log">{hand.actions.map((action, index) => {
                    const item = action && typeof action === 'object' ? action as {ev_loss_bb?: unknown; position?: unknown; rating_version?: unknown; ev_source?: unknown} : null
                    const loss = item && (typeof item.position !== 'string' || item.position === hand.hero_position) && typeof item.ev_loss_bb === 'number' && Number.isFinite(item.ev_loss_bb) && item.ev_loss_bb >= 0 ? item.ev_loss_bb : null
                    return <li key={index}><span>{actionLabel(action) || t('Saved action')}</span>{loss !== null && <b>{item?.rating_version === 'model-ev-v1' || item?.ev_source === 'preflop-full-hand-model' || item?.ev_source === 'postflop-continuation-model' ? (language === 'ua' ? 'Оцінені втрати Model EV' : 'Estimated Model EV loss') : t('EV loss')}: {loss.toFixed(2)} BB</b>}</li>
                  })}</ul>
                </details>
              </section>
              )
            })}
    </>
  )
}
