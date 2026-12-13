'use client'

import { useState } from 'react'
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
  const close = Math.abs(row.callEv) <= row.rounding
  return <section className="panel">
    <strong>BB · {row.hero.slice(0,2).toUpperCase()}{row.hero.slice(2)} · {row.players}-max · {row.stack} BB</strong>
    <p>{row.villain} {en ? 'shoves' : 'ол-ін'} {row.stack} BB · {en ? 'Pot' : 'Банк'} {row.pot} BB · BB ante 1</p>
    {!answer ? <>
      <button className="btn" onClick={() => setAnswer('fold')}>{en ? 'Fold' : 'Фолд'}</button>
      <button className="btn btn--primary" onClick={() => setAnswer('call')}>{en ? 'Call' : 'Кол'} {row.call} BB</button>
    </> : <div aria-live="polite">
      <p>{answer === 'fold' ? '✓ ' : ''}{en ? 'Fold' : 'Фолд'} 0 BB · {answer === 'call' ? '✓ ' : ''}{en ? 'Call' : 'Кол'} {row.callEv.toFixed(4)} BB</p>
      <p>KONOR · {en ? 'Range equity' : 'Еквіті проти діапазону'} {(100 * row.equity).toFixed(2)}% ·
        {en ? ' Required' : ' Потрібно'} {(100 * row.call / row.finalPot).toFixed(2)}%
        {close && (en ? ' · Within rounding error' : ' · У межах округлення')}</p>
      <small>{en ? 'Returned' : 'Повернуто'} {row.returned} BB · {en ? 'Final pot' : 'Підсумковий банк'} {row.finalPot} BB · chipEV ±{row.rounding.toFixed(6)} BB</small>
      <button className="btn" onClick={() => { setAnswer(null); setIndex(index + 1) }}>{en ? 'Next' : 'Далі'}</button>
    </div>}
    {back}
  </section>
}
