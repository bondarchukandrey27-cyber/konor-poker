import type { SolverNode } from './solver'
import { solverComboHandLabel, solverHandLabelFromCards } from './solver'
import type { SparseStrategySample } from './mttSparseRange'
import type { ActionWeights } from './range'

export interface PostflopHandFrequency {
  frequencies: number[]
  combos: number
  observations: number
}

/**
 * Converts an exact postflop solver node into the same three-way visual model
 * used by RangeGrid. Check is grouped with call (continue/pass), while every
 * bet/raise/all-in is grouped as aggression. No frequencies are invented: the
 * values are the normalized solver weights for each exact combo.
 */
export function postflopRangeWeights(node: SolverNode): Map<string, ActionWeights> {
  const result = new Map<string, ActionWeights>()
  const comboCount = node.combos.length
  if (!comboCount || node.strategy.length !== comboCount * node.actions.length) return result

  node.combos.forEach((combo, slot) => {
    const label = solverComboHandLabel(combo)
    if (!label) return
    let total = 0
    let raise = 0
    let call = 0
    let fold = 0
    node.actions.forEach((action, index) => {
      const frequency = node.strategy[index * comboCount + slot]
      if (!Number.isFinite(frequency) || frequency < 0) return
      total += frequency
      const kind = action.kind.toLowerCase()
      if (kind === 'fold') fold += frequency
      else if (kind === 'check' || kind === 'call') call += frequency
      else raise += frequency
    })
    if (!Number.isFinite(total) || total <= 0) return
    result.set(label, { raise: raise / total, call: call / total, fold: fold / total })
  })
  return result
}

export function aggregatePostflopRange(node: SolverNode): Map<string, PostflopHandFrequency> {
  const result = new Map<string, { sums: number[]; combos: number }>()
  const comboCount = node.combos.length
  if (!comboCount || node.strategy.length !== comboCount * node.actions.length) return new Map()

  node.combos.forEach((combo, slot) => {
    const label = solverComboHandLabel(combo)
    if (!label) return
    const cell = result.get(label) ?? { sums: node.actions.map(() => 0), combos: 0 }
    const total = node.actions.reduce((sum, _, action) => sum + node.strategy[action * comboCount + slot], 0)
    if (!Number.isFinite(total) || total <= 0) return
    cell.combos++
    node.actions.forEach((_, action) => {
      cell.sums[action] += node.strategy[action * comboCount + slot] / total
    })
    result.set(label, cell)
  })

  return new Map([...result].map(([label, cell]) => [label, {
    combos: cell.combos,
    observations: cell.combos,
    frequencies: cell.sums.map((sum) => sum / cell.combos),
  }]))
}

export function aggregateSparsePostflopRange(samples: readonly SparseStrategySample[]): Map<string, PostflopHandFrequency> {
  const result = new Map<string, { sums: number[]; combos: Set<string>; observations: number }>()
  for (const sample of samples) {
    const cards = sample.combo.match(/[2-9TJQKA][cdhs]/gi) ?? []
    if (cards.length !== 2 || sample.frequencies.length === 0 || sample.frequencies.some((value) => !Number.isFinite(value))) continue
    const label = solverHandLabelFromCards(cards[0], cards[1])
    if (!label) continue
    const cell = result.get(label) ?? { sums: sample.frequencies.map(() => 0), combos: new Set<string>(), observations: 0 }
    if (cell.sums.length !== sample.frequencies.length) continue
    cell.combos.add([...cards].sort().join(''))
    cell.observations++
    sample.frequencies.forEach((frequency, index) => { cell.sums[index] += frequency })
    result.set(label, cell)
  }
  return new Map([...result].map(([label, cell]) => [label, {
    combos: cell.combos.size,
    observations: cell.observations,
    frequencies: cell.sums.map((sum) => sum / cell.observations),
  }]))
}
