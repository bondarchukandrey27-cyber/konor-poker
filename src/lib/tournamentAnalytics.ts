import type { TournamentProgress } from './mttTournaments'

export interface TournamentSummary {
  played: number; correct: number; wrong: number; partial: number; evLossBb: number | null
  byStreet: Record<string, { decisions: number; correct: number; wrong: number }>
  byPosition: Record<string, { decisions: number; correct: number; wrong: number }>
  commonErrors: string[]; bestDecisions: number; weakness: string | null
}

export function summarizeTournament(progress: TournamentProgress): TournamentSummary {
  const hands = Object.values(progress.hands)
  const byStreet: TournamentSummary['byStreet'] = {}; const byPosition: TournamentSummary['byPosition'] = {}
  const errors = new Map<string, number>(); let ev = 0; let hasEv = false
  for (const hand of hands) {
    if (typeof hand.evLossBb === 'number' && Number.isFinite(hand.evLossBb)) { ev += hand.evLossBb; hasEv = true }
    for (const [key, value] of Object.entries(hand.byStreet ?? {})) { const b = byStreet[key] ??= { decisions: 0, correct: 0, wrong: 0 }; b.decisions += value.decisions; b.correct += value.correct; b.wrong += value.wrong }
    for (const [key, value] of Object.entries(hand.byPosition ?? {})) { const b = byPosition[key] ??= { decisions: 0, correct: 0, wrong: 0 }; b.decisions += value.decisions; b.correct += value.correct; b.wrong += value.wrong }
    for (const error of hand.errors ?? []) errors.set(error, (errors.get(error) ?? 0) + 1)
  }
  const weak = Object.entries(byStreet).filter(([, b]) => b.decisions > 0).sort((a, b) => a[1].correct / a[1].decisions - b[1].correct / b[1].decisions)[0]?.[0] ?? null
  return { played: hands.length, correct: hands.reduce((n, h) => n + h.correct, 0), partial: hands.reduce((n, h) => n + h.partial, 0), wrong: hands.reduce((n, h) => n + h.wrong, 0), evLossBb: hasEv ? Number(ev.toFixed(2)) : null, byStreet, byPosition, commonErrors: [...errors.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([key]) => key), bestDecisions: hands.reduce((n, h) => n + h.correct, 0), weakness: weak }
}

export interface Achievement { id: string; title: string; description: string; earned: boolean }
export function achievementsFor(summary: TournamentSummary, previous?: TournamentSummary): Achievement[] {
  const improvement = previous && summary.evLossBb !== null && previous.evLossBb !== null && summary.evLossBb < previous.evLossBb
  return [
    { id: 'first-50', title: 'First 50 hands', description: 'Complete your first tournament.', earned: summary.played >= 50 },
    { id: 'quality-streak', title: 'Quality decisions', description: 'Make at least 10 correct decisions.', earned: summary.correct >= 10 },
    { id: 'flop-improvement', title: 'Flop progress', description: 'Improve your flop accuracy.', earned: !!improvement && (summary.byStreet.flop?.correct ?? 0) > (previous?.byStreet.flop?.correct ?? 0) },
    { id: 'turn-improvement', title: 'Turn progress', description: 'Improve your turn accuracy.', earned: !!improvement && (summary.byStreet.turn?.correct ?? 0) > (previous?.byStreet.turn?.correct ?? 0) },
    { id: 'river-improvement', title: 'River progress', description: 'Improve your river accuracy.', earned: !!improvement && (summary.byStreet.river?.correct ?? 0) > (previous?.byStreet.river?.correct ?? 0) },
    { id: 'ev-down', title: 'EV recovery', description: 'Reduce verified EV loss versus the previous tournament.', earned: !!improvement },
  ]
}
