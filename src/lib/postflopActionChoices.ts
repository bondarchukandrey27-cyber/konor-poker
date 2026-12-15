export type PrimaryPostflopAction = 'fold' | 'check-call' | 'bet-raise'

export const PRIMARY_POSTFLOP_ACTIONS: readonly PrimaryPostflopAction[] = ['fold', 'check-call', 'bet-raise']

import { createBettingState, legalPostflopActions, type PostflopAction, type BettingStreet } from './postflopBetting'

type SolverAction = { kind: string }

function matches(kind: string, choice: PrimaryPostflopAction): boolean {
  const normalized = kind.toLowerCase().replace(/[^a-z]/g, '')
  if (choice === 'fold') return normalized === 'fold'
  if (choice === 'check-call') return normalized === 'check' || normalized === 'call'
  return normalized === 'bet' || normalized === 'raise' || normalized === 'allin'
}

/** Pick the best supported exact size, so the player is not graded on a size chosen by the UI. */
export function choosePrimaryPostflopAction(
  actions: readonly SolverAction[],
  frequencies: readonly number[],
  evs: readonly number[] | undefined,
  choice: PrimaryPostflopAction,
): number | null {
  const indices = actions.flatMap((action, index) => matches(action.kind, choice) ? [index] : [])
  if (indices.length === 0) return null
  if (indices.length === 1) return indices[0]

  const validStrategy = frequencies.length === actions.length &&
    frequencies.every((value) => Number.isFinite(value) && value >= 0 && value <= 1) &&
    Math.abs(frequencies.reduce((sum, value) => sum + value, 0) - 1) < 0.01
  const supported = validStrategy ? indices.filter((index) => frequencies[index] > 0) : []
  const candidates = supported.length ? supported : indices
  if (evs?.length === actions.length && evs.every(Number.isFinite)) {
    return candidates.reduce((best, index) =>
      evs[index] > evs[best] || (evs[index] === evs[best] && validStrategy && frequencies[index] > frequencies[best])
        ? index : best)
  }
  if (supported.length) {
    return supported.reduce((best, index) => frequencies[index] > frequencies[best] ? index : best)
  }
  // The action is still a real, legal Solver size even when its profile is missing.
  return indices[0]
}

export interface PostflopChoice {
  legal: boolean
  index: number | null
  fallback?: PostflopAction
}

export function hasCompleteSolverEvs(input: { actions: readonly SolverAction[]; evs?: readonly number[] }): boolean {
  return input.actions.length > 0 && input.evs?.length === input.actions.length &&
    input.actions.every((_, index) => Number.isFinite(input.evs?.[index]))
}

/** Trainer controls must be bound to a complete numeric solver decision. */
export function resolvePricedPostflopChoice(input: Parameters<typeof resolvePostflopChoice>[0]): PostflopChoice {
  const choice = resolvePostflopChoice(input)
  return hasCompleteSolverEvs(input) ? choice : { legal: choice.legal, index: null }
}

export function applyPostflopChoiceToLedger(input: {
  bets: readonly [number, number]; stacks: readonly [number, number]; pot: number;
  heroPlayer: 0 | 1; kind: string; amountTo?: number
}) {
  const { bets, stacks, pot, heroPlayer, kind, amountTo } = input
  const current = bets[heroPlayer]
  const other = bets[heroPlayer === 0 ? 1 : 0]
  const maximum = current + stacks[heroPlayer]
  const target = kind === 'call' ? Math.min(other, maximum)
    : kind === 'fold' || kind === 'check' ? current
      : Math.min(Math.max(current, amountTo ?? current), maximum)
  const added = Math.max(0, target - current)
  const nextBets: [number, number] = [...bets]
  const nextStacks: [number, number] = [...stacks]
  nextBets[heroPlayer] = target
  nextStacks[heroPlayer] = Math.max(0, nextStacks[heroPlayer] - added)
  return { bets: nextBets, stacks: nextStacks, pot: pot + added, added }
}

/** Legality comes from the game's betting rules; Solver only picks an available size. */
export function resolvePostflopChoice(input: {
  actions: readonly { kind: string; amount_to?: number | null; amount?: number }[]
  frequencies: readonly number[]
  evs?: readonly number[]
  choice: PrimaryPostflopAction
  street: BettingStreet
  pot: number
  bets: readonly [number, number]
  stacks: readonly [number, number]
  heroPlayer: 0 | 1
}): PostflopChoice {
  const { actions, frequencies, evs, choice, street, pot, bets, stacks, heroPlayer } = input
  const state = createBettingState([
    { id: 'oop', stack: stacks[0], committed: 0, streetCommitted: bets[0] },
    { id: 'ip', stack: stacks[1], committed: 0, streetCommitted: bets[1] },
  ], street, Math.max(1, Math.abs(bets[0] - bets[1])))
  state.pot = pot
  const legal = legalPostflopActions(state, heroPlayer === 0 ? 'oop' : 'ip')
  const candidates = legal.filter((action) => matches(action.kind, choice))
  if (!candidates.length) return { legal: false, index: null }
  const index = choosePrimaryPostflopAction(actions, frequencies, evs, choice)
  if (index !== null) {
    const selected = actions[index]
    const amount = selected.amount_to ?? selected.amount
    const maxTo = bets[heroPlayer] + stacks[heroPlayer]
    const wager = Math.max(...bets)
    const validSize = choice !== 'bet-raise' || selected.kind === 'allin' ||
      (typeof amount === 'number' && Number.isFinite(amount) && amount > wager && amount <= maxTo + 1e-6)
    if (validSize) return { legal: true, index }
  }
  const fallback = choice === 'bet-raise'
    ? candidates.find((action) => action.kind === 'bet' || action.kind === 'raise') ?? candidates[0]
    : candidates[0]
  return { legal: true, index: null, fallback }
}
