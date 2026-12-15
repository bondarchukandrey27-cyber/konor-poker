import type { continuationEv } from './continuationEv'
import type { MttSolverAction, MttSolverEvent } from './mttSolverClient'
import type { MultiwayPostflopHand } from './multiwayPostflopFallback'
import { liveBet } from './postflopBetting'
import { playUnifiedPostflopAction, unifiedLegalActions, type UnifiedHandState } from './unifiedHandEngine'
import { assessModelEv } from './strategyAssessment'

export type PostflopPrice = ReturnType<typeof continuationEv>[number][]
export type ModelMove = { action: MttSolverAction; actor?: string }

export function modelPostflopHistory(terms: PostflopPrice, selected: number, pot: number) {
  const term = terms[selected]
  const evs = terms.map(item => item.evBb)
  const errors = terms.map(item => item.standardErrorBb)
  const assessment = assessModelEv(evs, selected, pot, errors)
  if (!term || !assessment) throw new Error('Invalid postflop comparison')
  return {
    grade: term.uncertain && term.gapBb > 1e-9 ? null : assessment.grade,
    action_evs: evs, selected_action: selected, decision_pot_bb: pot,
    best_ev_bb: assessment.bestEv, selected_ev_bb: term.evBb, ev_loss_bb: term.gapBb,
    ev_source: 'postflop-continuation-model', ev_standard_errors_bb: errors,
    ev_gap_standard_error_bb: term.gapErrorBb, ev_samples: term.samples,
    ev_effective_samples: term.effectiveSamples,
  }
}

export function modelMoves(events: readonly MttSolverEvent[], oop: string, ip: string): ModelMove[] {
  return events.flatMap(event => event.type === 'decision' && event.actions[event.selected]
    ? [{ actor: event.player === 0 ? oop : ip, action: event.actions[event.selected] }] : [])
}

export function movesFromSolverLine(line: string): ModelMove[] {
  return line.split(',').flatMap<ModelMove>(token => {
    const [kind, amount] = token.split(':')
    if (kind === 'bet' || kind === 'raise') return [{ action: { kind, amount_to: Number(amount) } }]
    if (kind === 'fold' || kind === 'check' || kind === 'call' || kind === 'allin') return [{ action: { kind, amount_to: null } }]
    return []
  })
}

/** Replay accepted solver actions from the original ledger, including dead money. */
export function replayModelMoves(initial: UnifiedHandState, moves: readonly ModelMove[]): UnifiedHandState {
  let hand = initial
  for (const { actor, action } of moves) {
    const post = hand.postflop
    const player = post?.nextPlayer
    if (!post || !player || (actor && actor !== player)) throw new Error('Solver actions are out of order')
    const legal = unifiedLegalActions(hand)
    const sized = action.kind === 'bet' || action.kind === 'raise'
    const match = legal.find(candidate => candidate.kind === action.kind &&
      (!sized || ('amountTo' in candidate && Math.abs(candidate.amountTo - (action.amount_to ?? 0)) < 1e-8)))
    if (match) {
      hand = playUnifiedPostflopAction(hand, match)
    } else if (sized && action.amount_to !== null) {
      const seat = post.betting.seats.find(item => item.id === player)!
      const amountTo = action.amount_to
      const max = seat.stack + seat.streetCommitted
      const wager = liveBet(post.betting)
      const allin = legal.find(candidate => candidate.kind === 'allin')
      const imported = allin && Math.abs(amountTo - max) < 1e-8 ? allin : {
        kind: action.kind, amountTo, amount: amountTo - seat.streetCommitted,
        fullRaise: amountTo - wager >= post.betting.lastFullRaise - 1e-9,
      }
      hand = playUnifiedPostflopAction(hand, imported)
    } else {
      throw new Error('Solver action cannot be restored on the live ledger')
    }
  }
  return hand
}

export function publicModelInput(hand: MultiwayPostflopHand): MultiwayPostflopHand {
  const hero = hand.nextPlayer
  if (!hero || hand.terminal) throw new Error('No current decision')
  const count = hand.betting.street === 'flop' ? 3 : hand.betting.street === 'turn' ? 4 : 5
  return { ...hand, board: hand.board.slice(0, count), holeCards: { [hero]: hand.holeCards[hero] } }
}

export function priceModelPostflop(hand: UnifiedHandState, samples: number, seed: number, signal: AbortSignal): Promise<PostflopPrice> {
  const post = hand.postflop
  if (!post || signal.aborted) return Promise.reject(signal.reason ?? new Error('No postflop decision'))
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./modelPostflop.worker.ts', import.meta.url), { type: 'module' })
    const cleanup = () => {
      signal.removeEventListener('abort', abort)
      worker.terminate()
    }
    const abort = () => { cleanup(); reject(signal.reason) }
    signal.addEventListener('abort', abort, { once: true })
    worker.onmessage = ({ data }: MessageEvent<{ result: PostflopPrice } | { error: string }>) => {
      cleanup()
      if ('result' in data) resolve(data.result)
      else reject(new Error(data.error))
    }
    const failed = () => { cleanup(); reject(new Error('Postflop EV worker failed')) }
    worker.onerror = failed
    worker.onmessageerror = failed
    try { worker.postMessage({ hand: publicModelInput(post), profiles: hand.profiles, samples, seed }) }
    catch (error) { cleanup(); reject(error) }
  })
}
