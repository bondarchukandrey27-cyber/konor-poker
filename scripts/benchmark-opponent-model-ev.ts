import { createOpponentPool, opponentActionWeights } from '@/lib/intelligentOpponents'
import { estimateOpponentModelEv } from '@/lib/opponentModelEv'

const base = { heroCards: ['As', 'Kd'] as [string, string], board: ['7c', '2d', 'Jh'], position: 'BTN', effectiveStackBb: 40, actionHistory: ['open:2.2bb'], villainRange: [{ cards: ['Qs', 'Qh'] as [string, string], weight: 1 }], simulations: 500, seed: 20261213 }
const profiles = createOpponentPool()
const rows = profiles.map((profile) => {
  const weights = opponentActionWeights(profile, { raise: .25, call: .25, fold: .5 }, { scenario: 'open', position: 'BTN', stack: 40 })
  const result = estimateOpponentModelEv({ ...base, opponentId: profile.id, alternatives: [{ action: 'raise', foldProbability: weights.fold, foldValue: 1, winValue: 5, tieValue: 2.5, lossValue: -3 }] })
  return { id: profile.id, archetype: profile.archetype, foldProbability: weights.fold, ev: result.actions[0].ev, errorBound95: result.actionErrorBounds95.raise }
})
console.log(JSON.stringify({ profiles: rows.length, rows, kind: 'model', note: 'Control benchmark only; explicit payoffs and weighted range are educational inputs, not GTO.' }, null, 2))
