import { DECK, type Card } from './cards'
import { determineShowdownWinner } from './holdemEvaluator'
import type { ActionEv } from './mathEngineV1'

/** A weighted, observable opponent range. Weights are not hidden cards. */
export interface WeightedOpponentHand { cards: readonly [string, string]; weight: number }
export interface OpponentModelAlternative {
  action: string
  foldProbability: number
  foldValue: number
  winValue: number
  tieValue: number
  lossValue: number
}
export interface OpponentModelEvConfig {
  heroCards: readonly [string, string]
  board?: readonly string[]
  position: string
  effectiveStackBb: number
  actionHistory: readonly string[]
  blockers?: readonly string[]
  opponentId: string
  villainRange: readonly WeightedOpponentHand[]
  simulations: number
  seed?: number
  alternatives: readonly OpponentModelAlternative[]
}
export interface OpponentModelEvEstimate {
  actions: ActionEv[]
  simulations: number
  errorBoundEv95: number
  actionErrorBounds95: Record<string, number>
  assumptions: string[]
}

const cardCodes = new Set(DECK.map((c) => `${c.rank}${c.suit}`.toUpperCase()))
const asCode = (value: string) => value.trim().toUpperCase()
function card(value: string): Card {
  const code = asCode(value)
  const found = DECK.find((item) => `${item.rank}${item.suit}`.toUpperCase() === code)
  if (!found) throw new Error(`Unknown card: ${value}`)
  return found
}
function seeded(seed: number): () => number { let state = seed >>> 0; return () => { state = Math.imul(state ^ (state >>> 16), 0x45d9f3b); state = Math.imul(state ^ (state >>> 13), 0x45d9f3b); state ^= state >>> 16; return (state >>> 0) / 0x100000000 } }
function sampleWeighted(range: readonly WeightedOpponentHand[], rng: () => number): WeightedOpponentHand {
  const total = range.reduce((sum, item) => sum + item.weight, 0)
  let cursor = rng() * total
  for (const item of range) { cursor -= item.weight; if (cursor <= 0) return item }
  return range[range.length - 1]
}
function sample<T>(items: readonly T[], count: number, rng: () => number): T[] { const pool = [...items]; for (let i = pool.length - 1; i > 0; i -= 1) { const j = Math.floor(rng() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]] } return pool.slice(0, count) }

/**
 * Bounded continuation-aware Model EV. Fold probabilities and terminal values
 * are supplied by the caller from the documented opponent model. This module
 * never invents solver/GTO values and is deliberately not a GTO calculation.
 */
export function estimateOpponentModelEv(config: OpponentModelEvConfig): OpponentModelEvEstimate {
  if (!Number.isInteger(config.simulations) || config.simulations < 100) throw new Error('At least 100 simulations are required')
  if (!config.position.trim() || !config.opponentId.trim() || !Number.isFinite(config.effectiveStackBb) || config.effectiveStackBb <= 0) throw new Error('Position, opponent and effective stack are required')
  if (config.actionHistory.some((action) => typeof action !== 'string' || action.length > 80)) throw new Error('Invalid action history')
  if (config.alternatives.length === 0 || new Set(config.alternatives.map((a) => a.action)).size !== config.alternatives.length) throw new Error('Alternative actions must be unique')
  const known = [...config.heroCards, ...(config.board ?? []), ...(config.blockers ?? [])].map(asCode)
  if (new Set(known).size !== known.length || known.some((c) => !cardCodes.has(c))) throw new Error('Invalid or duplicate known cards')
  const validRange = config.villainRange.filter((entry) => entry.weight > 0 && Number.isFinite(entry.weight))
  if (validRange.length === 0) throw new Error('Opponent range is empty')
  const seen = new Set<string>()
  for (const entry of validRange) { if (entry.cards.length !== 2) throw new Error('Opponent hands must contain two cards'); const pair = entry.cards.map(asCode); if (pair.some((c) => !cardCodes.has(c)) || pair[0] === pair[1] || seen.has(pair.join(':'))) throw new Error('Invalid or duplicate opponent hand'); seen.add(pair.join(':')); if (pair.some((c) => known.includes(c))) throw new Error('Opponent hand conflicts with known cards') }
  for (const alternative of config.alternatives) if (!Number.isFinite(alternative.foldProbability) || alternative.foldProbability < 0 || alternative.foldProbability > 1 || [alternative.foldValue, alternative.winValue, alternative.tieValue, alternative.lossValue].some((v) => !Number.isFinite(v))) throw new Error('Invalid alternative model')
  const rng = seeded(config.seed ?? 1); const board = (config.board ?? []).map(asCode); const sums = config.alternatives.map(() => 0); const squares = config.alternatives.map(() => 0)
  for (let i = 0; i < config.simulations; i += 1) {
    const villain = sampleWeighted(validRange, rng).cards.map(asCode) as [string, string]
    const blocked = new Set([...known, ...villain]); const available = DECK.filter((c) => !blocked.has(`${c.rank}${c.suit}`.toUpperCase())); const runout = [...board, ...sample(available, 5 - board.length, rng).map((c) => `${c.rank}${c.suit}`)]
    const outcome = determineShowdownWinner(config.heroCards, villain, runout)
    config.alternatives.forEach((alternative, index) => { const showdown = outcome === 'hero' ? alternative.winValue : outcome === 'split' ? alternative.tieValue : alternative.lossValue; const value = alternative.foldProbability * alternative.foldValue + (1 - alternative.foldProbability) * showdown; sums[index] += value; squares[index] += value * value })
  }
  const bounds = Object.fromEntries(config.alternatives.map((a, i) => { const mean = sums[i] / config.simulations; const variance = Math.max(0, squares[i] / config.simulations - mean * mean); return [a.action, 1.96 * Math.sqrt(variance / config.simulations)] }))
  return { actions: config.alternatives.map((a, i) => ({ action: a.action, ev: sums[i] / config.simulations, kind: 'model' as const, frequency: null })), simulations: config.simulations, errorBoundEv95: Math.max(...Object.values(bounds)), actionErrorBounds95: bounds, assumptions: ['educational continuation Model EV; not solver/GTO EV', `opponent=${config.opponentId}; position=${config.position}; effectiveStackBb=${config.effectiveStackBb}`, `action history supplied (${config.actionHistory.length} events); blockers supplied=${(config.blockers ?? []).length}`, 'weighted opponent range supplied by caller from observable model', 'per-action fold probability and terminal payoffs supplied by caller', 'unknown boards sampled uniformly without replacement', '95% normal approximation'] }
}
