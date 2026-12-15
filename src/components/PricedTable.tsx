'use client'

import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '@/lib/i18n'
import type { PricedHand } from '@/lib/pricedHand'
import type { dealSolverRiver, RiverSource } from '@/lib/solverRiver'
import type { BettingSeat, PostflopAction } from '@/lib/postflopBetting'

interface TableView {
  revision: number
  seats: (BettingSeat & { name: string })[]
  solver: RiverSource | null
  ranges: string[]
  terms: PricedHand['terms'] | ReturnType<typeof dealSolverRiver>['terms']
  cards: string[]
  board: string[]
  hero: string
  pot: number
  terminal: string | null
  payouts?: Record<string, number>
}

export function PricedTable() {
  const en = useLanguage().language === 'en'
  const worker = useRef<Worker | null>(null)
  const [view, setView] = useState<TableView>()
  const [review, setReview] = useState<Pick<TableView, 'terms' | 'board' | 'pot'> & { index: number }>()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => () => worker.current?.terminate(), [])
  function send(command: { players: number } | { index: number } | { river: RiverSource }) {
    if (busy) return
    setBusy(true)
    setFailed(false)
    const channel = worker.current ??= new Worker(new URL('../lib/pricedHand.worker.ts', import.meta.url))
    channel.onerror = () => {
      channel.terminate()
      worker.current = null
      setView(undefined)
      setReview(undefined)
      setBusy(false)
      setFailed(true)
    }
    channel.onmessage = ({ data }) => {
      setBusy(false)
      if (data.error) return setFailed(true)
      setReview(view && 'index' in command
        ? { terms: view.terms, index: command.index, board: view.board, pot: view.pot }
        : undefined)
      setView(data)
    }
    channel.postMessage({ ...command, revision: view?.revision ?? 0 })
  }
  function label(a: PostflopAction) {
    const name = en ? a.kind : { fold: 'Фолд', check: 'Чек', call: 'Кол', bet: 'Бет', raise: 'Рейз', allin: 'Ол-ін' }[a.kind]
    return name + ('amount' in a ? ' ' + Number(('amountTo' in a ? a.amountTo : a.amount).toFixed(2)) + ' BB' : '')
  }
  const chosen = review?.terms[review.index]
  const streets: Record<number, string> = en
    ? { 0: 'Preflop', 3: 'Flop', 4: 'Turn', 5: 'River' }
    : { 0: 'Префлоп', 3: 'Флоп', 4: 'Терн', 5: 'Рівер' }
  return <section className="panel">
    <strong>{view?.solver ? 'Solver EV · ' + view.solver : 'Model EV'} · {en ? 'Virtual table' : 'Віртуальний стіл'}</strong>
    {view?.solver && <p>BB · {view.ranges[0]}<br/>SB · {view.ranges[1]}</p>}
    {failed && <p role="alert">{en ? 'Please retry' : 'Спробуй ще раз'}</p>}
    {view && <>
      <p>{view.hero} · {view.cards.join(' ')} · {view.board.join(' ')}</p>
      {view.seats.map(s => <div key={s.id}>{s.id === view.hero ? (en ? 'You' : 'Ти') : s.name} · {s.id} · {Number(s.stack.toFixed(2))} BB
        {s.folded ? (en ? ' · Fold' : ' · Фолд') : s.streetCommitted > 0 ? ' · ' + Number(s.streetCommitted.toFixed(2)) + ' BB' : ''}
      </div>)}
      {view.terminal ? <p>{en ? 'Payouts' : 'Виплати'} · {Object.entries(view.payouts ?? {}).map(([id,v]) => id + ' ' + v.toFixed(2) + ' BB').join(' · ')}</p>
        : <p>{en ? 'Pot' : 'Банк'} {view.pot.toFixed(2)} BB</p>}
      {review && chosen?.method === 'solver' && <div role="status">
        <strong>KONOR · Solver EV · {streets[5]}</strong>
        <div>{en ? 'Pot before action' : 'Банк до дії'} {review.pot} BB</div>
        {review.terms.map((t,i) => t.method === 'solver' && <div key={i}>
          {i === review.index ? '✓ ' : ''}{label(t.action)} · {t.evBb.toFixed(4)} BB · {(100*t.frequency).toFixed(1)}%
        </div>)}
        <small>{view.solver} · {en ? 'Action error unknown. Mixed actions can be valid.' : 'Похибка дій невідома. Змішані дії можуть бути допустимими.'}</small>
      </div>}
      {review && chosen?.method === 'model' && <div role="status">
        <strong>KONOR · Model EV · {streets[review.board.length]}</strong>
        <div>{en ? 'Pot before action' : 'Банк до дії'} {review.pot.toFixed(2)} BB {review.board.join(' ')}</div>
        {review.terms.map((t,i) => t.method === 'model' && <div key={i}>{i === review.index ? '✓ ' : ''}{label(t.action)} · {t.exactPayoff
          ? (en ? 'Exact EV 0 BB' : 'Точний EV 0 BB')
          : t.evBb.toFixed(3) + (t.calculation === 'monte-carlo' ? ' ± ' + t.standardErrorBb.toFixed(3) : '') + ' BB'}</div>)}
        <small>{chosen.calculation !== 'monte-carlo'
          ? (en ? 'All opponent combinations in the model' : 'Усі комбінації суперника в моделі')
          : (en ? 'Sampling standard error' : 'Стандартна похибка вибірки')} · n={chosen.runouts}
          {chosen.calculation === 'monte-carlo' && ' · ESS ' + chosen.effectiveSamples.toFixed(0)}</small>
        <p>{chosen.best === review.index ? (en ? 'Highest estimate' : 'Найвища оцінка')
          : label(review.terms[chosen.best].action) + ' · +' + chosen.gapBb.toFixed(3) +
            (chosen.calculation === 'monte-carlo' ? ' ± ' + chosen.gapErrorBb.toFixed(3) : '') + ' BB'}
          {(chosen.best === review.index
            ? review.terms.some((t,i) => i !== review.index && t.method === 'model' && t.uncertain)
            : chosen.uncertain) && (en ? ' · Too close or too few samples to rank' : ' · Близькі оцінки або замала вибірка')}</p>
      </div>}
      {view.terms.map((term,i) => <button className="btn" disabled={busy} key={i} onClick={() => send({ index:i })}>{label(term.action)}</button>)}
    </>}
    {busy && <p role="status">{en ? 'Calculating…' : 'Розрахунок…'}</p>}
    {(!view || view.terminal) && (['GTOpen','Rust'] as const).map(source =>
      <button key={source} className="btn" disabled={busy} onClick={() => send({ river:source })}>
        Solver EV · {source} · {streets[5]}
      </button>)}
    {(!view || view.terminal) && [2,3].map(players => <button key={players} className="btn" disabled={busy} onClick={() => send({ players })}>
      {en ? 'Deal' : 'Роздати'} · {players}-max
    </button>)}
  </section>
}
