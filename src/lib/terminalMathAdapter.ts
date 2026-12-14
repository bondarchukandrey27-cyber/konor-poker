import { makeTreeKey, validateMathResult, type MathResult } from './mathEngineV1'
import { exactTerminalAllInEv, type TerminalAllInInput } from './terminalAllInEv'

/** Convert an exhaustive known-hand terminal calculation into the durable
 * Math Engine provenance contract. No strategy frequencies are inferred. */
export function terminalAllInToMathResult(input: TerminalAllInInput): MathResult {
  const estimate = exactTerminalAllInEv(input)
  const treeKey = makeTreeKey({ version: 1, source: estimate.source, input })
  const completedAt = new Date().toISOString()
  const actionEvs = { call: estimate.evBb, fold: 0 }
  const result: MathResult = {
    schemaVersion: 'sharky-math-v1', treeKey,
    solver: { name: estimate.source, version: 'v1' }, kind: 'exact', unit: 'bb',
    model: estimate.calculation, simulations: null, errorBoundBb: 0,
    actionErrorBounds: { call: 0, fold: 0 },
    assumptions: [
      'Known hole cards are exhaustive, not a hidden range estimate.',
      `Enumerated ${estimate.boards} legal board runouts.`,
      'EV is incremental from the hero contribution before the all-in decision.',
      'Main and side pots use exact eligibility and split settlement.',
    ],
    actions: [
      { action: 'call', ev: estimate.evBb, kind: 'exact', frequency: null },
      { action: 'fold', ev: 0, kind: 'exact', frequency: null },
    ],
    decisionNodes: [{ nodeKey: 'terminal-root', actionEvs, actionFrequencies: { call: null, fold: null } }],
    completedAt,
  }
  validateMathResult(result)
  return result
}
