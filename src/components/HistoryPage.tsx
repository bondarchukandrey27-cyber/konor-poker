'use client'

import { useEffect, useState } from 'react'
import { useLanguage } from '@/lib/i18n'
import { TopNav } from './TopNav'
import { readTournamentJournal, tournamentNoteCopy, type TournamentJournalEntry, type TournamentNote } from '@/lib/mttTournaments'

interface HistoryAction {
  position?: string
  action?: string
  grade?: string | null
  street?: string
  tournament?: { number: number; handNumber: number; handCount: number; handId: string }
  opponent_note?: TournamentNote & { playerName: string }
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
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [journal, setJournal] = useState<TournamentJournalEntry[]>([])

  useEffect(() => {
    let cancelled = false
    try { setJournal(readTournamentJournal(window.localStorage)) } catch { /* Saved hand history remains available. */ }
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
    return [action.street ? t(action.street[0].toUpperCase() + action.street.slice(1)) : '', action.position ?? '', action.action ? t(action.action[0].toUpperCase() + action.action.slice(1)) : '', action.grade ? t(action.grade[0].toUpperCase() + action.grade.slice(1)) : ''].filter(Boolean).join(' · ')
  }

  return (
    <>
      {!embedded && <TopNav active="history" setupParams={new URLSearchParams()} />}
      <section className="card">
        <h1>{t('Hand history')}</h1>
        <p className="muted">{t('Last 100 saved hands')}</p>
      </section>
      {journal.length > 0 && <section className="card">
        <details>
          <summary>{t('Opponent notes')} ({journal.length})</summary>
          {journal.map((entry) => {
            const copy = tournamentNoteCopy(entry.note, entry.playerName, language)
            return <div className="tournament-note" key={entry.id}>
              <strong>{t('Tournament #{{number}} · Hand {{hand}}/{{count}}', { number: entry.number, hand: entry.handNumber, count: entry.handCount })} · {entry.playerName} · {entry.note.position}</strong>
              <p>{copy.observation}</p>
              <small>{copy.advice}</small>
            </div>
          })}
        </details>
      </section>}
      {loading ? <section className="card"><p>{t('Loading history…')}</p></section>
        : error ? <section className="card"><p>{t(error)}</p></section>
          : hands.length === 0 ? <section className="card"><p>{t('No hands saved yet.')}</p></section>
            : hands.map((hand) => {
              const tagged = hand.actions.find((value) => value && typeof value === 'object' && 'tournament' in value) as HistoryAction | undefined
              const note = tagged?.opponent_note
              const noteText = note ? tournamentNoteCopy(note, note.playerName, language) : null
              return (
              <section className="card" key={hand.id}>
                <div className="row">
                  <strong>{hand.format.toUpperCase()} · {hand.hero_position}</strong>
                  <span>{hand.is_correct === null ? t('Not graded') : hand.is_correct ? t('All decisions correct') : t('Mistakes found')}</span>
                </div>
                <p>{hand.hero_hand} · {hand.stack_bb} BB · {hand.players} {t('players')}</p>
                {tagged?.tournament && <p className="muted">{t('Tournament #{{number}} · Hand {{hand}}/{{count}}', { number: tagged.tournament.number, hand: tagged.tournament.handNumber, count: tagged.tournament.handCount })}</p>}
                {hand.board.length > 0 && <p>{t('Board:')} {hand.board.join(' ')}</p>}
                <p>{t('Result:')} {t(hand.result)}</p>
                {noteText && note && <div className="tournament-note">
                  <strong>SHARKY · {note.playerName} · {note.position}</strong>
                  <p>{noteText.observation}</p>
                  <small>{noteText.advice}</small>
                </div>}
                <p className="muted">{hand.created_at ? new Date(hand.created_at).toLocaleString(language === 'ua' ? 'uk-UA' : 'en-US') : ''}</p>
                <details>
                  <summary>{t('Actions ({{count}})', { count: hand.actions.length })}</summary>
                  <ul>{hand.actions.map((action, index) => <li key={index}>{actionLabel(action) || t('Saved action')}</li>)}</ul>
                </details>
              </section>
              )
            })}
    </>
  )
}
