export type PrimaryPostflopAction = 'fold' | 'check-call' | 'bet-raise'

export const PRIMARY_POSTFLOP_ACTIONS: readonly PrimaryPostflopAction[] = ['fold', 'check-call', 'bet-raise']

type SolverAction = { kind: string }

function matches(kind: string, choice: PrimaryPostflopAction): boolean {
  const normalized = kind.toLowerCase().replace(/[^a-z]/g, '')
  if (choice === 'fold') return normalized === 'fold'
  if (choice === 'check-call') return normalized === 'check' || normalized === 'call'
  return normalized === 'bet' || normalized === 'raise' || normalized === 'allin'
}

/** Pick the best supported exact size, so the player is not graded on a size chosen by the UI. */
export function choosePrimaryPostflopAction(
  actions: readonly SolverAction[],
  frequencies: readonly number[],
  evs: readonly number[] | undefined,
  choice: PrimaryPostflopAction,
): number | null {
  const indices = actions.flatMap((action, index) => matches(action.kind, choice) ? [index] : [])
  if (indices.length === 0) return null
  if (indices.length === 1) return indices[0]

  const validStrategy = frequencies.length === actions.length &&
    frequencies.every((value) => Number.isFinite(value) && value >= 0 && value <= 1) &&
    Math.abs(frequencies.reduce((sum, value) => sum + value, 0) - 1) < 0.01
  const supported = validStrategy ? indices.filter((index) => frequencies[index] > 0) : []
  const candidates = supported.length ? supported : indices
  if (evs?.length === actions.length && evs.every(Number.isFinite)) {
    return candidates.reduce((best, index) =>
      evs[index] > evs[best] || (evs[index] === evs[best] && validStrategy && frequencies[index] > frequencies[best])
        ? index : best)
  }
  if (supported.length) {
    return supported.reduce((best, index) => frequencies[index] > frequencies[best] ? index : best)
  }
  return null
}
