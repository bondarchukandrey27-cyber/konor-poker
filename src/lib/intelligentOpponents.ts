import type { Position } from './positions'

export type OpponentArchetype = 'TAG' | 'LAG' | 'Nit' | 'Maniac' | 'Calling Station' | 'Loose Passive'
export interface OpponentProfile { id: string; nickname: string; archetype: OpponentArchetype; variant: number; base: { vpip: number; pfr: number; threeBet: number; call: number }; stats: OpponentStats }
export interface OpponentStats { observedHands: number; vpip: number; pfr: number; rfi: Partial<Record<Position, { opportunities: number; actions: number }>>; threeBet: number; threeBetOpportunities: number; foldToThreeBet: number; foldToThreeBetOpportunities: number; foldToSteal: number; foldToStealOpportunities: number; calls: number; callOpportunities: number }
export interface OpponentObservation { opponentId: string; userId: string; tournamentKey: string; position: Position; action: 'raise' | 'call' | 'fold'; scenario: string; opportunity: boolean; at: number }

const ARCHETYPES: OpponentArchetype[] = ['TAG', 'LAG', 'Nit', 'Maniac', 'Calling Station', 'Loose Passive']
const NAMES = ['Atlas','Kite','Moss','Nova','Rook','Pixel','Cedar','Vega','Bolt','Echo','Lumen','Quartz','Drift','Mango','Orbit','Pico','Sable','Tango','Wisp','Zed','Raven','Comet','Flint','Juno','Nox','Cobalt','Iris','Gizmo','Panda','Sonic']
const BASE: Record<OpponentArchetype, OpponentProfile['base']> = { TAG: { vpip: .24, pfr: .2, threeBet: .08, call: .2 }, LAG: { vpip: .34, pfr: .28, threeBet: .11, call: .24 }, Nit: { vpip: .14, pfr: .12, threeBet: .05, call: .12 }, Maniac: { vpip: .48, pfr: .38, threeBet: .18, call: .18 }, 'Calling Station': { vpip: .42, pfr: .12, threeBet: .03, call: .52 }, 'Loose Passive': { vpip: .36, pfr: .15, threeBet: .04, call: .46 } }

export function createOpponentPool(): OpponentProfile[] { return NAMES.map((nickname, index) => { const archetype = ARCHETYPES[index % ARCHETYPES.length]; const base = BASE[archetype]; const delta = ((index % 5) - 2) * .015; return { id: `opp-${String(index + 1).padStart(2, '0')}`, nickname, archetype, variant: index % 5, base: { vpip: Math.max(0, base.vpip + delta), pfr: Math.max(0, base.pfr + delta), threeBet: Math.max(0, base.threeBet + delta / 2), call: Math.max(0, base.call - delta) }, stats: emptyStats() } }) }
export function emptyStats(): OpponentStats { return { observedHands: 0, vpip: 0, pfr: 0, rfi: {}, threeBet: 0, threeBetOpportunities: 0, foldToThreeBet: 0, foldToThreeBetOpportunities: 0, foldToSteal: 0, foldToStealOpportunities: 0, calls: 0, callOpportunities: 0 } }
export function observeOpponent(profile: OpponentProfile, observation: OpponentObservation): OpponentProfile { const stats = structuredClone(profile.stats); stats.observedHands += 1; if (observation.action !== 'fold') stats.vpip += 1; if (observation.action === 'raise') stats.pfr += 1; if (observation.opportunity && observation.scenario === 'open') { const item = stats.rfi[observation.position] ?? { opportunities: 0, actions: 0 }; item.opportunities += 1; if (observation.action === 'raise') item.actions += 1; stats.rfi[observation.position] = item } if (observation.scenario === 'vs-3bet') { stats.threeBetOpportunities += 1; if (observation.action === 'raise') stats.threeBet += 1 } if (observation.scenario === 'facing-3bet') { stats.foldToThreeBetOpportunities += 1; if (observation.action === 'fold') stats.foldToThreeBet += 1 } if (observation.scenario === 'steal') { stats.foldToStealOpportunities += 1; if (observation.action === 'fold') stats.foldToSteal += 1 } if (observation.opportunity) { stats.callOpportunities += 1; if (observation.action === 'call') stats.calls += 1 } return { ...profile, stats } }
export function observedRate(actions: number, opportunities: number): number | null { return opportunities > 0 ? actions / opportunities : null }
export function opponentNote(profile: OpponentProfile, position: Position): string { const rfi = profile.stats.rfi[position]; if (!rfi || rfi.opportunities < 3) return 'Характер ещё не определён достоверно: недостаточно наблюдений.'; const rate = observedRate(rfi.actions, rfi.opportunities)!; return `Наблюдается открытие с ${position} в ${rfi.actions} из ${rfi.opportunities} случаев (${Math.round(rate * 100)}%). Это может указывать на ${rate > .5 ? 'повышенную агрессию' : 'сдержанную игру'}, но выборка всё ещё ограничена.` }
export function adaptOpponentDecision(profile: OpponentProfile, baseFrequency: number, scenario: string): number { const observed = scenario === 'open' ? observedRate(profile.stats.pfr, Math.max(profile.stats.observedHands, 1)) : observedRate(profile.stats.calls, profile.stats.callOpportunities); if (observed === null || profile.stats.observedHands < 5) return baseFrequency; return Math.min(1, Math.max(0, baseFrequency * .7 + observed * .3)) }
export function opponentActionWeights(profile: OpponentProfile, base: { raise: number; call: number; fold: number }, context: { scenario: string; position: Position; stack: number }): { raise: number; call: number; fold: number } {
  const aggression = { Nit: -.22, TAG: .04, LAG: .14, Maniac: .28, 'Calling Station': -.12, 'Loose Passive': -.08 }[profile.archetype]
  const callBias = { Nit: -.04, TAG: -.01, LAG: .02, Maniac: -.03, 'Calling Station': .24, 'Loose Passive': .16 }[profile.archetype]
  const positionBoost = ['CO', 'BTN', 'SB'].includes(context.position) ? .04 : 0
  const memoryBoost = profile.stats.observedHands >= 5 && profile.stats.calls / Math.max(1, profile.stats.callOpportunities) > .5 ? .04 : 0
  let raise = Math.max(0, base.raise + aggression + positionBoost)
  let call = Math.max(0, base.call + callBias + memoryBoost)
  if (context.scenario === 'vs-3bet') raise += aggression * .35
  const total = raise + call
  if (total > 1) { raise /= total; call /= total }
  return { raise, call, fold: Math.max(0, 1 - raise - call) }
}
export function opponentStorageKey(userId: string): string { return `sharky-opponents-v1:${userId}` }
