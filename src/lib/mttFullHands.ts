import type { MttTerminalEv } from './mttPreflopEv'
import { cardLabel } from './cards'
import type { MttHandState } from './mttHandSim'
import type { MttSolverDecision, MttSolverEvent, MttSolverStep } from './mttSolverClient'
import type { Action } from './range'
import type { Stack } from './scenarios'
import type { PlayerCount, Position } from './positions'

export interface MttFullHandPreflopDecision {
  ev?: MttTerminalEv
  state: MttHandState
  scenario: string
  villain?: Position
  effectiveStack: number
  weights: { raise: number; call: number; fold: number }
  expectedAction: Action
}

export interface MttFullHandScript {
  version: 1
  id: string
  format: 'mtt'
  rangeType: 'gto'
  stack: Stack
  players: PlayerCount
  hero: Position
  villain: Position
  heroCards: string[]
  villainCards: string[]
  board: string[]
  preflop: {
    decisions: MttFullHandPreflopDecision[]
    completed: MttHandState
  }
  postflop: {
    allInPreflop: boolean
    events: MttSolverEvent[]
    result?: { winner: 'hero' | 'villain' | 'split'; heroHand: string; villainHand: string }
    solver: {
      iterations: number
      exploitability_pct_of_pot: number | null
      payoff_unit: 'chips' | 'cste'
    } | null
  }
}

export interface MttFullHandIndexEntry {
  id: string
  stack: Stack
  players: PlayerCount
  hero: Position
  villain: Position
  board: string[]
  allInPreflop: boolean
}

export interface MttFullHandIndex {
  format: 'konor-mtt-full-hands'
  version: 1
  count: number
  rangeType: 'gto'
  solver: 'chipEV'
  includesICM: false
  hands: MttFullHandIndexEntry[]
}

export interface MttFullHandPreflopEvIndex {
  version: 1
  source: 'mtt-full-hands'
  count: number
  policy: 'exact-terminal-only'
  nodes: Array<{
    handId: string
    decisionIndex: number
    stack: Stack
    players: PlayerCount
    hero: Position
    villain?: Position
    scenario: string
    handClass?: string
    evSource: 'terminal-all-in-equity'
    nodeKey: string
  }>
}

/** Return terminal preflop EV only for the exact archived state. */
export function exactMttFullHandPreflopEv(
  script: MttFullHandScript | null | undefined,
  hand: MttHandState | null | undefined,
): MttTerminalEv | undefined {
  if (!script || !hand || hand.ended || hand.toAct === null) return undefined
  const currentHero = hand.seats[hand.toAct]
  if (!currentHero || currentHero.position !== hand.hero || currentHero.folded || currentHero.allIn) return undefined

  // Match the public decision, not merely its history depth. Opponent hole cards,
  // sampled outcomes and display-only/replay bookkeeping are deliberately excluded.
  // Replay sums the same chips in a different order; normalize only negligible
  // floating point noise (well below the game's smallest wager increment).
  const chips = (value: number) => Number.isFinite(value) ? value.toFixed(8) : 'invalid'
  const publicNode = (state: MttHandState) => JSON.stringify({
    hero: state.hero,
    toAct: state.toAct,
    pot: chips(state.pot),
    seats: state.seats.map(s => [s.position, chips(s.startingStack), chips(s.remainingStack),
      chips(s.streetCommitted), chips(s.committed), s.folded, s.allIn]),
    history: state.actionHistory.map(a => [a.position, a.action, chips(a.amount),
      chips(a.stack_before), chips(a.stack_after), a.scenario, a.villain, a.effective_stack]),
  })
  const currentNode = publicNode(hand)
  const currentCards = currentHero.cards.map(cardLabel).sort().join('|')
  return script.preflop.decisions.find((candidate) => {
    const state = candidate.state
    if (!candidate.ev || state.ended || publicNode(state) !== currentNode) return false
    const hero = state.seats[state.toAct ?? -1]
    return hero?.position === state.hero && hero.cards.map(cardLabel).sort().join('|') === currentCards
  })?.ev
}

const BASE = '/mtt-full-hands'
const cache = new Map<string, Promise<unknown>>()

function loadJson<T>(url: string): Promise<T> {
  let pending = cache.get(url) as Promise<T> | undefined
  if (!pending) {
    pending = fetch(url).then(async (response) => {
      if (!response.ok) throw new Error(`Could not load ${url} (${response.status}).`)
      return response.json() as Promise<T>
    })
    pending.catch(() => cache.delete(url))
    cache.set(url, pending)
  }
  return pending
}

/** Restore the flop/turn/river display order when the solver canonicalizes a board's card order. */
export function normalizeMttFullHandBoards(hand: MttFullHandScript): MttFullHandScript {
  let dealtBoard = hand.board.slice(0, 3)
  const events = hand.postflop.events.map((event): MttSolverEvent => {
    if (event.type === 'deal') {
      const expected = new Set(dealtBoard)
      const eventBoard = new Set(event.board)
      const board = eventBoard.size === expected.size && [...expected].every((card) => eventBoard.has(card))
        ? [...dealtBoard]
        : event.board
      dealtBoard = [...dealtBoard, event.card]
      return { ...event, board }
    }

    if (event.type === 'decision') {
      const expected = new Set(dealtBoard)
      const eventBoard = new Set(event.board)
      if (eventBoard.size === expected.size && [...expected].every((card) => eventBoard.has(card))) {
        return { ...event, board: [...dealtBoard] }
      }
    }
    return event
  })

  return { ...hand, postflop: { ...hand.postflop, events } }
}

export function loadMttFullHandIndex(): Promise<MttFullHandIndex> {
  return loadJson<MttFullHandIndex>(`${BASE}/index.json`)
}

export function loadMttFullHandPreflopEvIndex(): Promise<MttFullHandPreflopEvIndex> {
  return loadJson<MttFullHandPreflopEvIndex>(`${BASE}/preflop-ev-index.json`)
}

/**
 * Select the next exact EV node without revisiting a node already dealt to
 * this user. The cursor is deliberately supplied by the caller so the UI can
 * persist it or randomise the first position without making this policy
 * depend on browser state.
 */
export function pickUnseenMttFullHandPreflopEvNode(
  index: MttFullHandPreflopEvIndex,
  consumed: ReadonlySet<string>,
  cursor = 0,
): MttFullHandPreflopEvIndex['nodes'][number] | null {
  const nodes = index.nodes
  if (!nodes.length) return null
  const start = Number.isSafeInteger(cursor) && cursor >= 0 ? cursor % nodes.length : 0
  for (let offset = 0; offset < nodes.length; offset += 1) {
    const node = nodes[(start + offset) % nodes.length]
    if (!consumed.has(`${node.handId}:${node.decisionIndex}`)) return node
  }
  return null
}

export function loadMttFullHand(id: string): Promise<MttFullHandScript> {
  if (!/^[a-z0-9-]+$/i.test(id)) throw new Error('Invalid MTT hand id.')
  return loadJson<MttFullHandScript>(`${BASE}/${id}.json`).then(normalizeMttFullHandBoards)
}

export function pickMttFullHand(
  index: MttFullHandIndex,
  filter: { stack?: Stack; players?: PlayerCount; hero?: Position } = {},
  rng: () => number = Math.random,
): MttFullHandIndexEntry | null {
  const eligible = index.hands.filter((hand) =>
    (filter.stack === undefined || hand.stack === filter.stack) &&
    (filter.players === undefined || hand.players === filter.players) &&
    (filter.hero === undefined || hand.hero === filter.hero),
  )
  if (eligible.length === 0) return null
  const value = rng()
  if (!Number.isFinite(value) || value < 0 || value >= 1) {
    throw new Error('Random generator must return a value in [0, 1).')
  }
  return eligible[Math.floor(value * eligible.length)]
}

/** A saved continuation is valid only for the exact action taken at its parent node. */
export function followsRecordedMttAction(events: readonly MttSolverEvent[], nextIndex: number, player: 0 | 1, selected: number): boolean {
  const event = events[nextIndex - 1]
  return event?.type === 'decision' && event.player === player && event.selected === selected
}

export function nextMttFullHandSolverStep(
  events: readonly MttSolverEvent[],
  fromIndex: number,
  heroPlayer: 0 | 1,
): { step: MttSolverStep; nextIndex: number } {
  let index = fromIndex
  const preceding: MttSolverEvent[] = []

  while (index < events.length) {
    const event = events[index]
    index++
    if (event.type === 'decision' && event.player === heroPlayer) {
      const decision: MttSolverDecision = {
        street: event.street,
        board: event.board,
        pot: event.pot,
        stacks: event.stacks,
        player: event.player,
        combo: event.combo,
        actions: event.actions,
        frequencies: event.frequencies,
        expected: event.expected,
        action_evs: event.action_evs,
        best_ev: event.best_ev,
        action_ev_losses: event.action_ev_losses,
        ev_unit: event.ev_unit,
        solver_node_id: event.solver_node_id,
      }
      return { step: { events: preceding, decision, terminal: null }, nextIndex: index }
    }

    preceding.push(event)
    if (event.type === 'terminal') {
      return { step: { events: preceding, decision: null, terminal: event.result }, nextIndex: index }
    }
  }

  return { step: { events: preceding, decision: null, terminal: null }, nextIndex: index }
}
