import type { MttFullHandScript } from './mttFullHands'
import { solverActionToken, type SolverAction } from './solver'

export interface SparseStrategySample {
  action_evs?: number[]
  best_ev?: number
  action_ev_losses?: number[]
  solver_node_id?: string
  combo: string
  frequencies: number[]
}

export interface SparseRangeNode {
  id: string
  board: string[]
  street: 'flop' | 'turn' | 'river'
  position: string
  opponent: string
  potType: 'single-raised' | '3-bet'
  pot: number
  stack: number
  opponentStack: number
  line: string[]
  actions: { kind: string; amount_to: number | null }[]
  samples: SparseStrategySample[]
}

function cardsKey(cards: readonly string[]): string {
  return cards.map((card) => card.toLowerCase()).sort().join('|')
}

function actorPosition(hand: MttFullHandScript, combo: string, player: number): string {
  const normalized = combo.toLowerCase().match(/[2-9tjqka][cdhs]/g) ?? []
  if (normalized.length === 2) {
    const key = cardsKey(normalized)
    if (key === cardsKey(hand.heroCards)) return hand.hero
    if (key === cardsKey(hand.villainCards)) return hand.villain
  }
  return `P${player}`
}

function potType(hand: MttFullHandScript): 'single-raised' | '3-bet' {
  const raises = hand.preflop.completed.actionHistory.filter((entry) => entry.action === 'raise').length
  return raises > 1 ? '3-bet' : 'single-raised'
}

export function collectSparsePostflopRanges(hands: readonly MttFullHandScript[]): SparseRangeNode[] {
  const groups = new Map<string, SparseRangeNode>()

  for (const hand of hands) {
    if (hand.postflop.allInPreflop) continue
    const path: string[] = []
    for (const event of hand.postflop.events) {
      if (event.type === 'deal') {
        path.push(event.card)
        continue
      }
      if (event.type !== 'decision') continue

      const position = actorPosition(hand, event.combo, event.player)
      const opponent = position === hand.hero ? hand.villain : position === hand.villain ? hand.hero : 'unknown'
      const street = event.street === 'turn' || event.street === 'river' ? event.street : 'flop'
      const canonicalLine = [...path]
      const pot = Math.round(event.pot * 100) / 100
      const stack = Math.round(event.stacks[event.player] * 100) / 100
      const opponentStack = Math.round(event.stacks[event.player === 0 ? 1 : 0] * 100) / 100
      const type = potType(hand)
      const actions = event.actions.map((action) => ({ kind: action.kind, amount_to: action.amount_to }))
      const id = JSON.stringify([event.solver_node_id ?? `unverified:${hand.id}`, event.board, street, position, opponent, type, pot, stack, opponentStack, canonicalLine, actions])
      let node = groups.get(id)
      if (!node) {
        node = {
          id,
          board: [...event.board],
          street,
          position,
          opponent,
          potType: type,
          pot,
          stack,
          opponentStack,
          line: canonicalLine,
          actions,
          samples: [],
        }
        groups.set(id, node)
      }
      node.samples.push({ combo: event.combo, frequencies: [...event.frequencies],
        action_evs: event.action_evs ? [...event.action_evs] : undefined,
        best_ev: event.best_ev, action_ev_losses: event.action_ev_losses ? [...event.action_ev_losses] : undefined,
        solver_node_id: event.solver_node_id })
      const chosen = event.actions[event.selected]
      if (chosen) path.push(solverActionToken({ kind: chosen.kind, amount: chosen.amount_to ?? undefined } as SolverAction))
    }
  }

  return [...groups.values()].sort((a, b) => a.street.localeCompare(b.street) || a.board.join(' ').localeCompare(b.board.join(' ')) || a.position.localeCompare(b.position) || a.line.join(',').localeCompare(b.line.join(',')))
}
