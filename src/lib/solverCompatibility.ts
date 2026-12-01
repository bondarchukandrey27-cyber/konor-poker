import type { HandScript, SuitMap } from './fullHands'
import { mapHole } from './fullHands'
import type { TrainerSetup } from './trainer'
import type { HoleCards, Suit } from './cards'
import { MTT_SOLVER_SPOT } from './solver'

const SOLVER_BOARD = MTT_SOLVER_SPOT.board

export interface SolverCompatibleHand {
  heroCards: [string, string]
  villainCards: [string, string]
  board: string[]
}

function inverseSuitMap(map: SuitMap): Record<Suit, Suit> {
  const inverse = {} as Record<Suit, Suit>

  for (const original of Object.keys(map) as Suit[]) {
    inverse[map[original]] = original
  }

  return inverse
}

function canonicalCard(
  card: HoleCards[number],
  inverse: Record<Suit, Suit>,
): string {
  return `${card.rank}${inverse[card.suit]}`
}

function canonicalHand(
  cards: HoleCards,
  inverse: Record<Suit, Suit>,
): [string, string] {
  return [
    canonicalCard(cards[0], inverse),
    canonicalCard(cards[1], inverse),
  ]
}

export function isSolverCompatible(
  script: Pick<HandScript, 'hero' | 'villain' | 'stack' | 'pot' | 'board'>,
  setup: TrainerSetup,
): boolean {
  const supportedTableSize =
    setup.players === 6 ||
    setup.players === 8 ||
    setup.players === 9

  return (
    setup.format === 'mtt' &&
    supportedTableSize &&
    ((script.hero === 'BTN' && script.villain === 'BB') ||
      (script.hero === 'BB' && script.villain === 'BTN')) &&
    script.stack === MTT_SOLVER_SPOT.effectiveStack &&
    script.pot === MTT_SOLVER_SPOT.startingPot &&
    script.board.length === 5 &&
    SOLVER_BOARD.every(
      (card, index) => script.board[index] === card,
    )
  )
}

export function getSolverCompatibleCards(
  script: Pick<HandScript, 'hero' | 'villain' | 'stack' | 'pot' | 'board' | 'heroCards' | 'villainCards'>,
  suitMap: SuitMap,
  setup: TrainerSetup,
  heroCards: HoleCards,
): SolverCompatibleHand | null {
  if (!isSolverCompatible(script, setup)) return null

  const inverse = inverseSuitMap(suitMap)

  const board = script.board.map((card) => `${card[0]}${card[1]}`)

  const hero = canonicalHand(heroCards, inverse)
  const villain = canonicalHand(
    mapHole(script.villainCards, suitMap),
    inverse,
  )

  const used = new Set([...board, ...hero, ...villain])

  if (used.size !== 9) return null

  return {
    heroCards: hero,
    villainCards: villain,
    board,
  }
}
