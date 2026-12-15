'use client'

import { useState } from 'react'
import { terminalReview } from '@/lib/terminalReview'
import { useLanguage } from '@/lib/i18n'
import { loadTerminalRows, type TerminalRow } from '@/lib/syntheticPushFold'

export function TerminalDrill({ onActive }: { onActive: (active: boolean) => void }) {
  const en = useLanguage().language === 'en'
  const [rows, setRows] = useState<TerminalRow[]>([])
  const [index, setIndex] = useState(0)
  const [answer, setAnswer] = useState<'call' | 'fold' | null>(null)
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle')
  const row = rows[index]
  async function start() {
    setStatus('loading')
    try {
      setRows(await loadTerminalRows())
      onActive(true)
      setStatus('idle')
    } catch {
      setStatus('error')
    }
  }
  if (!rows.length) return <button className="btn" disabled={status === 'loading'} onClick={start}>
    {status === 'error' ? (en ? 'Retry' : 'Повторити') : (en ? 'BB vs shove' : 'BB проти ол-іну')}
  </button>
  const back = <button className="btn" onClick={() => {
    setRows([])
    setAnswer(null)
    setIndex(0)
    onActive(false)
  }}>{en ? 'Back to preflop' : 'До префлопу'}</button>
  if (!row) return <section><p>{en ? 'Training complete' : 'Тренування завершено'}</p>{back}</section>
  return <section className="panel club-drill">
    <div className="club-drill-header"><strong>BB · {row.hero.slice(0,2).toUpperCase()}{row.hero.slice(2)} · {row.players}-max · {row.stack} BB</strong><span>{index+1}/{rows.length}</span></div>
    <p>{row.villain} {en ? 'shoves' : 'ол-ін'} {row.stack} BB · {en ? 'Pot' : 'Банк'} {row.pot} BB · BB ante 1</p>
    {!answer ? <div className="actions decision-grid actions--row actions--count-2">
      <button className="decision-button decision-button--fold" onClick={() => setAnswer('fold')}>{en ? 'Fold' : 'Фолд'}</button>
      <button className="decision-button decision-button--call" onClick={() => setAnswer('call')}>{en ? 'Call' : 'Кол'} {row.call} BB</button>
    </div> : <div aria-live="polite">
      <p>{answer === 'fold' ? '✓ ' : ''}{en ? 'Fold' : 'Фолд'} 0 BB · {answer === 'call' ? '✓ ' : ''}{en ? 'Call' : 'Кол'} {row.callEv.toFixed(4)} BB</p>
      <p>KONOR · {terminalReview(row, answer, en)}</p>
      <small>{en ? 'Returned' : 'Повернуто'} {row.returned} BB · {en ? 'Exact chipEV for this range' : 'Точний chipEV для цього діапазону'} ±{row.rounding.toFixed(6)} BB · {en ? 'No ICM' : 'Без ICM'}</small>
      <button className="btn" onClick={() => { setAnswer(null); setIndex(index + 1) }}>{en ? 'Next' : 'Далі'}</button>
    </div>}
    {back}
  </section>
}
