import type { SolverNode } from './solver'
import { solverComboHandLabel, solverHandLabelFromCards } from './solver'
import type { SparseStrategySample } from './mttSparseRange'

export interface PostflopHandFrequency {
  frequencies: number[]
  combos: number
  observations: number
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
