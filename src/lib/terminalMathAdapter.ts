import { makeTreeKey, validateMathResult, type MathResult } from './mathEngineV1'
import { exactTerminalAllInEv, type TerminalAllInInput } from './terminalAllInEv'
import type { TerminalBbV2Row } from './terminalBbV2'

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

/** Import one validated terminal catalog row. The row already contains the
 * exact equity-matrix result, so this adapter never recomputes or fabricates
 * strategy frequencies. */
export function terminalRowToMathResult(row: TerminalBbV2Row, completedAt = new Date().toISOString()): MathResult {
  const treeKey = makeTreeKey({ version: 2, source: 'terminal-bb-v2', row })
  const actionEvs = { call: row.callEv, fold: row.foldEv }
  const result: MathResult = {
    schemaVersion: 'sharky-math-v1', treeKey,
    solver: { name: 'terminal-all-in-equity', version: 'georgelipoker-equity-matrix/1' },
    kind: 'exact', unit: 'bb', model: 'terminal-equity-matrix', simulations: null,
    errorBoundBb: row.rounding, actionErrorBounds: { call: row.rounding, fold: 0 },
    assumptions: [
      'Validated terminal-bb-v2 row from the archived all-in state.',
      '169x169 preflop equity matrix with chart-conditioned opponent range.',
      `Decision pot ${row.pot} BB, call cost ${row.call} BB, uncalled return ${row.returned} BB.`,
      'No strategy frequency is inferred from this terminal EV row.',
    ],
    actions: [
      { action: 'call', ev: row.callEv, kind: 'exact', frequency: null },
      { action: 'fold', ev: row.foldEv, kind: 'exact', frequency: null },
    ],
    decisionNodes: [{ nodeKey: 'terminal-root', actionEvs, actionFrequencies: { call: null, fold: null } }],
    completedAt,
  }
  validateMathResult(result)
  return result
}

export function terminalRowsToMathResults(rows: readonly TerminalBbV2Row[], completedAt = new Date().toISOString()): MathResult[] {
  const results = rows.map(row => terminalRowToMathResult(row, completedAt))
  if (new Set(results.map(result => result.treeKey)).size !== results.length) throw Error('Duplicate terminal math tree keys')
  return results
}
