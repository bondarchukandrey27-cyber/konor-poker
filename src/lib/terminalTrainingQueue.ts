import type { TerminalBbV2Row } from './terminalBbV2'

export function terminalTrainingKey(row: TerminalBbV2Row): string {
  return `${row.template}:${row.hero}:${row.pot}:${row.call}:${row.finalPot}`
}

/** Select an exact terminal spot without repeating a persisted strategic key.
 * Rows remain separate from chart frequencies: the queue exposes only the
 * numeric terminal alternatives and provenance supplied by terminalBbV2. */
export function pickUnseenTerminalTraining(
  rows: readonly TerminalBbV2Row[],
  seen: ReadonlySet<string>,
  predicate: (row: TerminalBbV2Row) => boolean = () => true,
): TerminalBbV2Row | null {
  return rows.find(row => predicate(row) && !seen.has(terminalTrainingKey(row))) ?? null
}

export function terminalTrainingAlternatives(row: TerminalBbV2Row) {
  return [
    { action: 'call' as const, evBb: row.callEv, source: 'terminal-all-in-equity' as const, errorBoundBb: row.rounding },
    { action: 'fold' as const, evBb: row.foldEv, source: 'terminal-all-in-equity' as const, errorBoundBb: 0 },
  ]
}
