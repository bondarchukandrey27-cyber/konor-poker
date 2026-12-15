import { loadTerminalBbV2, type TerminalBbV2Row } from './terminalBbV2'
import { pickUnseenTerminalTraining, terminalTrainingAlternatives, validateTerminalTrainingRows } from './terminalTrainingQueue'

export interface VerifiedTerminalTrainingSpot {
  row: TerminalBbV2Row
  alternatives: ReturnType<typeof terminalTrainingAlternatives>
}

export async function loadVerifiedTerminalTraining(): Promise<VerifiedTerminalTrainingSpot[]> {
  const batch = await loadTerminalBbV2()
  validateTerminalTrainingRows(batch.rows)
  return batch.rows.map(row => ({ row, alternatives: terminalTrainingAlternatives(row) }))
}

export function pickVerifiedTerminalTrainingSpot(
  spots: readonly VerifiedTerminalTrainingSpot[],
  seen: ReadonlySet<string>,
): VerifiedTerminalTrainingSpot | null {
  const row = pickUnseenTerminalTraining(spots.map(spot => spot.row), seen)
  return row ? spots.find(spot => spot.row === row) ?? null : null
}
