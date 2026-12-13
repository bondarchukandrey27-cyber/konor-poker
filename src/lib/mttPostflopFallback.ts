import { advanceBettingStreet, applyBettingAction, createBettingState, isBettingRoundComplete, legalPostflopActions, liveBet, refundUncalledContribution, type BettingState, type BettingStreet, type PostflopAction } from './postflopBetting'
import { DECK, SUIT_SYMBOLS } from './cards'
import type { OpponentProfile } from './intelligentOpponents'
import { determineShowdownWinner, holdemStrength, type ShowdownResult } from './holdemEvaluator'

export interface FallbackPostflopHand {
  betting: BettingState
  heroPlayer: 0 | 1
  board: string[]
  nextPlayer: 0 | 1 | null
  terminal: 'hero-fold' | 'villain-fold' | 'showdown' | null
  holeCards?: readonly [readonly string[], readonly string[]]
  showdownWinner?: ShowdownResult
}

export function startFallbackPostflop(input: {
  street: BettingStreet; pot: number; bets: readonly [number, number]; stacks: readonly [number, number];
  heroPlayer: 0 | 1; board: readonly string[]; holeCards?: readonly [readonly string[], readonly string[]]
}): FallbackPostflopHand {
  const blocked = input.holeCards ? input.holeCards.flat() : []
  const normalizedBoard = completeFallbackBoard(input.board, blocked)
  const base = Math.max(0, input.pot - input.bets[0] - input.bets[1]) / 2
  const betting = createBettingState([0, 1].map((player) => ({
    id: String(player), stack: input.stacks[player], committed: base + input.bets[player], streetCommitted: input.bets[player],
  })), input.street, Math.max(1, Math.abs(input.bets[0] - input.bets[1])))
  betting.pot = input.pot
  const other = input.heroPlayer === 0 ? 1 : 0
  if (input.bets[other] > input.bets[input.heroPlayer] || (input.bets[0] === input.bets[1] && input.heroPlayer === 1)) betting.acted = [String(other)]
  return { betting, heroPlayer: input.heroPlayer, board: normalizedBoard, nextPlayer: input.heroPlayer, terminal: null, holeCards: input.holeCards }
}

export function fallbackLegalActions(hand: FallbackPostflopHand, player: 0 | 1): PostflopAction[] {
  return hand.terminal || hand.nextPlayer !== player ? [] : legalPostflopActions(hand.betting, String(player))
}

/** Deterministic style signal for the educational fallback opponent.
 * It is intentionally qualitative: no hidden cards or fake EV are used. */
export function postflopBehaviorScore(profile: OpponentProfile | undefined, street: BettingStreet, context?: { stack?: number; pot?: number; facingBet?: number; handSignal?: number }): number {
  if (!profile) return 0
  const base: Record<OpponentProfile['archetype'], number> = {
    Nit: -0.28,
    TAG: 0.08,
    LAG: 0.22,
    Maniac: 0.42,
    'Calling Station': -0.2,
    'Loose Passive': -0.12,
  }
  const streetBoost = street === 'turn' ? (profile.archetype === 'Maniac' || profile.archetype === 'LAG' ? 0.04 : 0) : street === 'river' ? (profile.archetype === 'Nit' ? -0.05 : profile.archetype === 'Maniac' ? 0.03 : 0) : 0
  const variant = ((profile.variant % 5) - 2) * 0.025
  const callOpps = profile.stats.callOpportunities
  // Shrink small samples toward a neutral 50% prior. A single unusual
  // observation must not flip a bot's postflop personality.
  const observedCalls = callOpps > 4
    ? (profile.stats.calls + 4 * 0.5) / (callOpps + 4)
    : null
  const memoryAdjustment = observedCalls === null ? 0 : (observedCalls > 0.65 ? -0.04 : observedCalls < 0.2 ? 0.04 : 0)
  const stack = context?.stack
  const stackAdjustment = stack !== undefined && stack < 15
    ? (profile.archetype === 'Maniac' ? 0.05 : profile.archetype === 'Nit' || profile.archetype === 'Loose Passive' ? -0.04 : 0)
    : 0
  const pressure = context?.facingBet !== undefined && context.pot !== undefined && context.pot > 0
    ? Math.min(0.08, context.facingBet / context.pot * (profile.archetype === 'Calling Station' ? 0.04 : -0.02))
    : 0
  // The fallback is not a solver: this bounded signal only makes bot choices
  // react to their own visible hand strength instead of using personality
  // coefficients alone. It never reads Hero's private cards.
  const handSignal = context?.handSignal ?? 0
  return base[profile.archetype] + streetBoost + variant + memoryAdjustment + stackAdjustment + pressure + handSignal
}

function botHandSignal(hand: FallbackPostflopHand, bot: 0 | 1): number {
  const cards = hand.holeCards?.[bot]
  if (!cards || cards.length !== 2) return 0
  const ranks = cards.map((card) => '23456789TJQKA'.indexOf(card[0].toUpperCase()) + 2)
  if (ranks.some((rank) => rank < 2)) return 0
  const pair = ranks[0] === ranks[1]
  const suited = cards[0]?.[1]?.toLowerCase() === cards[1]?.[1]?.toLowerCase()
  const high = (Math.max(...ranks) - 10) * 0.018
  const paired = pair ? 0.16 + Math.max(...ranks) * 0.006 : 0
  const connected = Math.abs(ranks[0] - ranks[1]) <= 2 ? 0.025 : 0
  const suitedBonus = suited ? 0.025 : 0
  const visible = fallbackBoard(hand)
  const made = visible.length >= 5 ? holdemStrength(cards, visible)?.[0] : undefined
  const madeBonus = made === undefined ? 0 : made >= 2 ? 0.18 : made === 1 ? 0.07 : 0
  return Math.max(-0.12, Math.min(0.42, high + paired + connected + suitedBonus + madeBonus))
}

/** Preserve the Solver's exact legal amount when leaving a prerecorded line. */
export function fallbackActionFromSolver(hand: FallbackPostflopHand, kind: string, amountTo: number | null): PostflopAction | null {
  const player = hand.heroPlayer
  const legal = fallbackLegalActions(hand, player)
  const offered = legal.find((action) => action.kind === kind &&
    (!('amountTo' in action) || amountTo === null || Math.abs(action.amountTo - amountTo) < 1e-9))
  if (offered) return offered
  if ((kind !== 'bet' && kind !== 'raise') || amountTo === null) return null
  const current = hand.betting.seats[player].streetCommitted
  const maxTo = current + Math.max(0, hand.betting.seats[player].stack)
  const wager = liveBet(hand.betting)
  const target = Number(amountTo)
  if (!Number.isFinite(target) || target <= wager + 1e-9 || target > maxTo + 1e-9) return null
  if (kind === 'raise' && target < wager + Math.max(hand.betting.lastFullRaise, 1) - 1e-9) return null
  return { kind, amountTo, amount: amountTo - current,
    fullRaise: amountTo - wager >= hand.betting.lastFullRaise } as PostflopAction
}

export function fallbackBoard(hand: FallbackPostflopHand): string[] {
  const length = { preflop: 0, flop: 3, turn: 4, river: 5 }[hand.betting.street]
  return hand.board.slice(0, length)
}

const suitCodes = new Map(Object.entries(SUIT_SYMBOLS).map(([code, symbol]) => [symbol, code]))
function boardKey(raw: string) {
  return raw.trim().toLowerCase().replace(/[♠♥♦♣]/g, symbol => suitCodes.get(symbol)!)
}

export function completeFallbackBoard(board: readonly string[], blocked: readonly string[]): string[] {
  const cards: string[] = []
  const used = new Set<string>()
  const deckByKey = new Map(DECK.map((card) => [`${card.rank}${card.suit}`.toLowerCase(), `${card.rank}${card.suit}`]))
  const blockedKeys = new Set(blocked.map(boardKey).filter((card) => deckByKey.has(card)))
  for (const raw of board) {
    const key = boardKey(raw)
    const canonical = deckByKey.get(key)
    // Invalid cards and collisions with private cards must never reach the
    // evaluator; they are replaced by deterministic unused deck cards below.
    if (!canonical || blockedKeys.has(key) || used.has(key)) continue
    cards.push(canonical)
    used.add(key)
  }
  for (const key of blockedKeys) used.add(key)
  for (const card of DECK) {
    if (cards.length === 5) break
    const code = `${card.rank}${card.suit}`
    if (!used.has(code.toLowerCase())) { cards.push(code); used.add(code.toLowerCase()) }
  }
  return cards
}

export function playFallbackPostflop(hand: FallbackPostflopHand, player: 0 | 1, action: PostflopAction): FallbackPostflopHand {
  if (hand.terminal || hand.nextPlayer !== player) throw new Error('This player is not to act')
  let betting = applyBettingAction(hand.betting, String(player), action)
  if (action.kind === 'fold') return { ...hand, betting, nextPlayer: null, terminal: player === hand.heroPlayer ? 'hero-fold' : 'villain-fold' }
  const other = player === 0 ? 1 : 0
  const otherAllIn = betting.seats[other].allIn
  if (isBettingRoundComplete(betting) || otherAllIn) {
    betting = refundUncalledContribution(betting)
    if (betting.street === 'river' || betting.seats.some((seat) => seat.allIn)) {
      const showdownWinner = hand.holeCards ? determineShowdownWinner(hand.holeCards[hand.heroPlayer], hand.holeCards[hand.heroPlayer === 0 ? 1 : 0], hand.board) : null
      return { ...hand, betting, nextPlayer: null, terminal: 'showdown', showdownWinner: showdownWinner ?? undefined }
    }
    betting = advanceBettingStreet(betting)
    const first = betting.seats[0].allIn ? 1 : 0
    return { ...hand, betting, nextPlayer: first as 0 | 1 }
  }
  if (betting.seats[other].allIn) {
    const showdownWinner = hand.holeCards ? determineShowdownWinner(hand.holeCards[hand.heroPlayer], hand.holeCards[other], hand.board) : null
    return { ...hand, betting, nextPlayer: null, terminal: 'showdown', showdownWinner: showdownWinner ?? undefined }
  }
  return { ...hand, betting, nextPlayer: other as 0 | 1 }
}

export function chooseFallbackBotAction(hand: FallbackPostflopHand, profile?: OpponentProfile): PostflopAction {
  const bot = hand.heroPlayer === 0 ? 1 : 0
  const legal = fallbackLegalActions(hand, bot)
  const due = Math.max(0, liveBet(hand.betting) - hand.betting.seats[bot].streetCommitted)
  const score = postflopBehaviorScore(profile, hand.betting.street, {
    stack: hand.betting.seats[bot].stack,
    pot: hand.betting.pot,
    facingBet: due,
    handSignal: botHandSignal(hand, bot),
  })
  const highPrice = due > Math.max(hand.betting.pot * 0.75, hand.betting.seats[bot].stack * 0.45)
  if (highPrice) {
    if (score <= -0.08) return legal.find((action) => action.kind === 'call') ?? legal.find((action) => action.kind === 'fold') ?? legal[0]
    return legal.find((action) => action.kind === 'fold') ?? legal[0]
  }
  if (score >= 0.12) return legal.find((action) => action.kind === 'raise' || action.kind === 'bet') ?? legal.find((action) => action.kind === 'call' || action.kind === 'check') ?? legal[0]
  if (score <= -0.24 && due > 0) return legal.find((action) => action.kind === 'fold') ?? legal.find((action) => action.kind === 'call') ?? legal[0]
  return legal.find((action) => action.kind === 'call' || action.kind === 'check') ?? legal[0]
}
