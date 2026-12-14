import type { TerminalBbV2Row } from './terminalBbV2'

export function terminalTrainingKey(row: TerminalBbV2Row): string {
  // Include every strategic input that can change the decision.  A template
  // may legitimately contain the same pot/call ledger for different player
  // counts, stacks or villain positions; collapsing those rows would cause
  // silent repeats in a persisted training sequence.
  return JSON.stringify([row.template, row.hero, row.villain, row.players, row.stack, row.pot, row.call, row.returned, row.finalPot])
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

export function terminalTrainingDecision(row: TerminalBbV2Row, action: 'call' | 'fold') {
  const alternatives = terminalTrainingAlternatives(row)
  const selected = alternatives.find(option => option.action === action)!
  const bestEvBb = Math.max(...alternatives.map(option => option.evBb))
  const gapBb = bestEvBb - selected.evBb
  return {
    action,
    selectedEvBb: selected.evBb,
    bestEvBb,
    gapBb,
    errorBoundBb: selected.errorBoundBb,
    uncertain: gapBb <= row.rounding * 2,
    source: selected.source,
    alternatives,
  }
}

/** Validate the complete queue before exposing it to a trainer.  This keeps
 * a malformed catalog row from becoming a user-visible spot with a missing
 * alternative or provenance label. */
export function validateTerminalTrainingRows(rows: readonly TerminalBbV2Row[]): void {
  const keys = new Set<string>()
  for (const row of rows) {
    const key = terminalTrainingKey(row)
    if (keys.has(key)) throw new Error(`Duplicate terminal training key: ${key}`)
    keys.add(key)
    const alternatives = terminalTrainingAlternatives(row)
    if (alternatives.length !== 2 || alternatives.some(option =>
      !Number.isFinite(option.evBb) || option.source !== 'terminal-all-in-equity' ||
      !Number.isFinite(option.errorBoundBb) || option.errorBoundBb < 0)) {
      throw new Error(`Terminal training row lacks complete EV coverage: ${key}`)
    }
  }
}
