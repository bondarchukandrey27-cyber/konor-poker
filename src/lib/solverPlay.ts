import {
  getMttSolverNode,
  getMttSolverActionEvs,
  getMttSolverStrategy,
  solverActionToken,
  solverActionToScript,
  sampleSolverAction,
  bestSolverAction,
  MTT_SOLVER_SPOT,
  type SolverNode,
  type SolverActionFrequency,
  type SolverScriptAction,
} from './solver'

export type SolverStreet = 'flop' | 'turn' | 'river'
export type SolverPlayer = 'ip' | 'oop'

export interface SolverPlay {
  line: string
  street: SolverStreet
  board: string[]
  pot: number
  bets: {
    ip: number
    oop: number
  }
  /** Total postflop investment on each side, across all streets. */
  invested: {
    ip: number
    oop: number
  }
  done: boolean
  /** The exported tree has no node for this continuation. */
  unsupported: boolean
  folded: SolverPlayer | null
}

export interface SolverDecision {
  action_evs?: number[]
  node: SolverNode
  strategy: SolverActionFrequency[]
  actions: SolverScriptAction[]
  probabilities: number[]
  expected: number
}

export interface SolverActionOverride {
  kind: string
  amountTo?: number
}

/** Exact actions win; otherwise pick the nearest same-kind size. */
export function matchSolverAction(
  wanted: SolverActionOverride,
  actions: readonly { kind: string; amount?: number }[],
): { index: number; exact: boolean } | null {
  const normalize = (kind: string) => kind.toLowerCase().replace('-', '')
  const kind = normalize(wanted.kind)
  const candidates = actions.map((action, index) => ({ action, index }))
    .filter(({ action }) => normalize(action.kind) === kind)
  if (!candidates.length) return null
  if (wanted.amountTo === undefined) return { index: candidates[0].index, exact: true }
  const ranked = candidates.map(({ action, index }) => ({
    index,
    distance: Math.abs((action.amount ?? 0) - wanted.amountTo!),
  })).sort((a, b) => a.distance - b.distance)
  return { index: ranked[0].index, exact: ranked[0].distance < 0.11 }
}

const STREETS: SolverStreet[] = ['flop', 'turn', 'river']

export function startSolverPlay(
  board: string[],
  startingPot: number = MTT_SOLVER_STARTING_POT,
): SolverPlay {
  if (board.length !== 5) {
    throw new Error('Solver requires a complete five-card board')
  }

  return {
    line: '',
    street: 'flop',
    board: [...board],
    pot: startingPot,
    bets: { ip: 0, oop: 0 },
    invested: { ip: 0, oop: 0 },
    done: false,
    unsupported: false,
    folded: null,
  }
}

export const MTT_SOLVER_STARTING_POT = MTT_SOLVER_SPOT.startingPot

export function solverNodePlayer(node: SolverNode): SolverPlayer {
  return node.player === 0 ? 'oop' : 'ip'
}

export async function loadSolverDecision(
  play: SolverPlay,
  hand: [string, string],
): Promise<SolverDecision | null> {
  if (play.done) return null

  const node = await getMttSolverNode(play.line)
  if (!node) return null

  const strategy = await getMttSolverStrategy(play.line, hand)
  if (!strategy || strategy.length !== node.actions.length) return null
  const actor = solverNodePlayer(node)
  const callTo = play.bets[actor === 'ip' ? 'oop' : 'ip']

  return {
    node,
    strategy,
    actions: node.actions.map((action) => solverActionToScript(action, callTo)),
    probabilities: strategy.map((item) => item.frequency),
    expected: bestSolverAction(strategy),
    action_evs: await getMttSolverActionEvs(node, hand),
  }
}

export function chooseSolverAction(
  strategy: SolverActionFrequency[],
  rng: () => number = Math.random,
): number {
  return sampleSolverAction(strategy, rng)
}

function appendLine(line: string, token: string): string {
  return line ? `${line},${token}` : token
}

function nextStreet(street: SolverStreet): SolverStreet | null {
  const index = STREETS.indexOf(street)
  return STREETS[index + 1] ?? null
}

function updateBets(
  play: SolverPlay,
  node: SolverNode,
  actionIndex: number,
  override?: SolverActionOverride,
): SolverPlay['bets'] {
  const bets = play.bets
  const action = node.actions[actionIndex]
  const player = solverNodePlayer(node)

  if (action.kind.toLowerCase() === 'call') {
    const opponent = player === 'ip' ? 'oop' : 'ip'
    return {
      ...bets,
      [player]: Math.max(bets[player], override?.amountTo ?? bets[opponent]),
    }
  }

  const remaining = Math.max(0, MTT_SOLVER_SPOT.effectiveStack - play.invested[player])
  const amount = override?.amountTo ?? (action.kind.toLowerCase() === 'allin' || action.kind.toLowerCase() === 'all-in'
    ? bets[player] + remaining
    : action.amount)
  if (amount === undefined) return bets

  return {
    ...bets,
    [player]: amount,
  }
}

function isFold(actionKind: string): boolean {
  return actionKind.toLowerCase() === 'fold'
}


export async function advanceSolverPlay(
  play: SolverPlay,
  node: SolverNode,
  actionIndex: number,
  actualAction?: SolverActionOverride,
): Promise<SolverPlay> {
  if (play.done) return play

  if (node.line !== play.line) {
    throw new Error('Solver node does not match the current game state')
  }

  const action = node.actions[actionIndex]

  if (!action) {
    throw new Error('Solver action index is invalid')
  }

  const nextLine = appendLine(
    play.line,
    solverActionToken(action),
  )

  const bets = updateBets(play, node, actionIndex, actualAction)
  const actor = solverNodePlayer(node)
  const added = Math.max(0, bets[actor] - play.bets[actor])
  const invested = {
    ...play.invested,
    [actor]: play.invested[actor] + added,
  }
  const pot = play.pot + added

  if (isFold(action.kind)) {
    return {
      ...play,
      line: nextLine,
      pot,
      bets,
      invested,
      done: true,
      folded: actor,
    }
  }

  // Continue on the same street whenever the exported tree has
  // another decision node for this action sequence.
  const directNext = await getMttSolverNode(nextLine)

  if (directNext) {
    return {
      ...play,
      line: nextLine,
      pot,
      bets,
      invested,
    }
  }

  // No more decisions on this street. Move to the next chance card.
  const street = nextStreet(play.street)

  if (!street) {
    return {
      ...play,
      line: nextLine,
      pot,
      bets,
      invested,
      done: true,
    }
  }

  const cardIndex = street === 'turn' ? 3 : 4
  const nextCard = play.board[cardIndex]

  if (!nextCard) {
    return {
      ...play,
      line: nextLine,
      pot,
      bets,
      invested,
      done: true,
      unsupported: true,
    }
  }

  const streetLine = appendLine(nextLine, nextCard)
  const nextNode = await getMttSolverNode(streetLine)

  if (!nextNode) {
    // The exported dataset has no continuation for this runout.
    // Do not invent a decision or silently switch to another line.
    return {
      ...play,
      line: nextLine,
      pot,
      bets,
      invested,
      done: true,
      unsupported: true,
    }
  }

  return {
    ...play,
    line: streetLine,
    street,
    pot,
    bets: { ip: 0, oop: 0 },
    invested,
  }
}
