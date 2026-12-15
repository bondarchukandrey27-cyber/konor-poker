import type { Grade } from './trainer'

export type StrategyTier = 'shark' | 'barracuda' | 'dolphin' | 'octopus' | 'fish'

export interface StrategyAssessment {
  tier: StrategyTier | null
  grade: Grade | null
  frequency: number | null
}

/** Rate only an exact strategy observation. A low but non-zero mix remains supported. */
export function assessStrategyFrequency(frequency: number | null | undefined, exact = true): StrategyAssessment {
  if (!exact || frequency == null || !Number.isFinite(frequency)) {
    return { tier: null, grade: null, frequency: null }
  }

  const value = Math.max(0, Math.min(100, frequency))
  if (value >= 100) return { tier: 'shark', grade: 'correct', frequency: value }
  if (value >= 75) return { tier: 'barracuda', grade: 'correct', frequency: value }
  if (value >= 25) return { tier: 'dolphin', grade: 'partial', frequency: value }
  if (value > 0) return { tier: 'octopus', grade: 'partial', frequency: value }
  return { tier: 'fish', grade: 'wrong', frequency: value }
}

export function strategyFeedbackKey(tier: StrategyTier): string {
  return `coach.strategy.${tier}`
}


export interface EvAssessment extends StrategyAssessment {
  bestEv: number
  loss: number
}

/** Values and frequencies must come from the same decision node and action order. */
export function assessActionEv(
  evs: readonly number[] | undefined,
  frequencies: readonly number[],
  selected: number,
  pot: number,
  exact = true,
): EvAssessment | null {
  if (!exact || !evs || evs.length === 0 || evs.length !== frequencies.length ||
      !Number.isInteger(selected) || selected < 0 || selected >= evs.length ||
      !Number.isFinite(pot) || pot <= 0 ||
      evs.some((value) => !Number.isFinite(value)) ||
      frequencies.some((value) => !Number.isFinite(value) || value < 0 || value > 1) ||
      Math.abs(frequencies.reduce((sum, value) => sum + value, 0) - 1) > 0.01) return null

  const bestEv = Math.max(...evs)
  const loss = Math.max(0, bestEv - evs[selected])
  const share = loss / pot
  const frequency = frequencies[selected] * 100
  // A mixed action close in EV remains a sound choice even at a low frequency.
  if (share <= 0.01) return { tier: frequency >= 50 ? 'shark' : 'barracuda', grade: 'correct', frequency, loss, bestEv }
  if (share <= 0.05) return { tier: 'barracuda', grade: 'correct', frequency, loss, bestEv }
  if (share <= 0.15) return { tier: 'dolphin', grade: 'partial', frequency, loss, bestEv }
  if (share <= 0.30) return { tier: 'octopus', grade: 'partial', frequency, loss, bestEv }
  return { tier: 'fish', grade: 'wrong', frequency, loss, bestEv }
}

/** Assess a numeric Model EV comparison without inventing strategy
 * frequencies.  Model EV alternatives have a sampling error, so the grade is
 * deliberately conservative when the EV gap is within two standard errors. */
export function assessModelEv(evs: readonly number[] | undefined, selected: number, pot: number, standardErrors?: readonly number[]): EvAssessment | null {
  if (!evs?.length || evs.some(value => !Number.isFinite(value)) || !Number.isInteger(selected) || selected < 0 || selected >= evs.length || !Number.isFinite(pot) || pot <= 0) return null
  const bestEv = Math.max(...evs)
  const loss = Math.max(0, bestEv - evs[selected])
  const best = evs.indexOf(bestEv)
  const uncertainty = standardErrors?.[best] !== undefined && standardErrors[selected] !== undefined
    ? 2 * Math.sqrt((standardErrors[best] ?? 0) ** 2 + (standardErrors[selected] ?? 0) ** 2)
    : 0
  if (loss <= uncertainty || loss / pot <= 0.01) return { tier: 'barracuda', grade: 'correct', frequency: null, loss, bestEv }
  if (loss / pot <= 0.05) return { tier: 'dolphin', grade: 'partial', frequency: null, loss, bestEv }
  if (loss / pot <= 0.15) return { tier: 'octopus', grade: 'partial', frequency: null, loss, bestEv }
  return { tier: 'fish', grade: 'wrong', frequency: null, loss, bestEv }
}


export interface EvHistoryFields {
  action_evs?: number[]
  action_frequencies?: number[]
  selected_action?: number
  decision_pot_bb?: number
  best_ev_bb?: number
  selected_ev_bb?: number
  ev_loss_bb?: number
  ev_source?: string
  ev_standard_errors_bb?: number[]
  ev_gap_standard_error_bb?: number
  ev_samples?: number
  ev_effective_samples?: number
  solver_node_id?: string
}

export function evHistoryFields(evs: readonly number[] | undefined, frequencies: readonly number[], selected: number, pot: number, source: string, exact = true): EvHistoryFields {
  const assessment = assessActionEv(evs, frequencies, selected, pot, exact)
  if (!assessment || !evs) return {}
  return { action_evs: [...evs], action_frequencies: [...frequencies], selected_action: selected,
    decision_pot_bb: pot, best_ev_bb: assessment.bestEv, selected_ev_bb: evs[selected],
    ev_loss_bb: assessment.loss, ev_source: source }
}
