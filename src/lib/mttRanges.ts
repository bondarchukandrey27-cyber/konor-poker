import type { RangeEntry } from '@/data/types'
import {
  type PlayerCount,
  type Position,
} from './positions'
import {
  type RangeType,
  type Scenario,
  type Stack,
  SCENARIO_SHAPE,
} from './scenarios'
import {
  loadRangeSet,
} from './rangeSets'
import {
  resolveActions,
  type ActionWeights,
} from './range'

export type MttRangeType = Extract<RangeType, 'pto' | 'gto'>

export interface MttRangeQuery {
  stack: Stack
  rangeType: MttRangeType
  scenario: Scenario
  hero: Position
  villain?: Position
  players?: PlayerCount
}

function matchesMttRange(entry: RangeEntry, query: MttRangeQuery): boolean {
  if (!entry.formats?.includes('mtt')) return false
  if (entry.scenario !== query.scenario) return false
  if (!entry.rangeTypes.includes(query.rangeType)) return false
  if (!entry.hero.includes(query.hero)) return false
  if (entry.stacks && !entry.stacks.includes(query.stack)) return false

  if (entry.players && query.players !== undefined) {
    if (!entry.players.includes(query.players)) return false
  }

  if (entry.players && query.players === undefined) return false

  if (SCENARIO_SHAPE[query.scenario].needsVillain) {
    if (!query.villain || !entry.villain) return false
    if (!entry.villain.includes(query.villain)) return false
  }

  return true
}

export function resolveMttRange(
  entries: RangeEntry[],
  query: MttRangeQuery,
): RangeEntry | null {
  return entries.find((entry) => matchesMttRange(entry, query)) ?? null
}

export function mttRangeSetId(
  stack: Stack,
  rangeType: MttRangeType,
): string {
  return `MTT_${stack}_${rangeType.toUpperCase()}`
}

export async function loadMttRanges(
  stack: Stack,
  rangeType: MttRangeType,
): Promise<RangeEntry[]> {
  const id = mttRangeSetId(stack, rangeType)
  const entries = await loadRangeSet(id)

  if (entries.length === 0) {
    throw new Error(`MTT range set ${id} is empty.`)
  }

  const invalidEntry = entries.find((entry) => !entry.formats?.includes('mtt'))

  if (invalidEntry) {
    throw new Error(
      `Invalid MTT range set ${id}: entry ${invalidEntry.id} is not marked as MTT.`,
    )
  }

  return entries
}

export function mttActionWeights(
  entry: RangeEntry,
  hand: string,
): ActionWeights {
  const actions = resolveActions(entry.range)
  const weights = actions.get(hand)

  if (!weights) {
    throw new Error(`Unknown hand class: ${hand}`)
  }

  return weights
}

export function chooseMttAction(
  weights: ActionWeights,
  rng: () => number = Math.random,
): 'raise' | 'call' | 'fold' {
  const random = rng()

  if (!Number.isFinite(random) || random < 0 || random >= 1) {
    throw new Error('Random generator must return a value in [0, 1).')
  }

  if (random < weights.raise) return 'raise'
  if (random < weights.raise + weights.call) return 'call'

  return 'fold'
}