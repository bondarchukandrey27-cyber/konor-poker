import { exactMttFullHandPreflopEv, type MttFullHandScript } from './mttFullHands'
import { terminalMttPreflopEv, type MttTerminalEv, type PreflopEquityTable } from './mttPreflopEv'
import type { MttDecision, MttHandSetup, MttHandState, MttRangeSets } from './mttHandSim'
import { assessActionEv } from './strategyAssessment'

const close = (a: number, b: number) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-8

/** Gate the CURRENT terminal-only contract. Do not treat chart frequencies or
 * incomplete, nonterminal or multiway results as priced user actions. A future
 * continuation solver must add a separate validated result contract. */
export function validateTerminalPreflopEv(
  ev: MttTerminalEv | null | undefined, hand: MttHandState, setup: MttHandSetup,
): MttTerminalEv | undefined {
  if (!ev || hand.ended || hand.toAct === null || hand.seats.length !== setup.players) return undefined
  const hero = hand.seats[hand.toAct]
  const opponents = hand.seats.filter(s => !s.folded && s.position !== hand.hero)
  if (!hero || hero.position !== hand.hero || hero.folded || hero.allIn ||
      opponents.length !== 1 || !opponents[0].allIn) return undefined
  const difference = opponents[0].streetCommitted - hero.streetCommitted
  const cost = Math.min(hero.remainingStack, difference)
  const returned = Math.max(0, difference - cost)
  const showdown = hand.pot + cost - returned
  if (!Number.isFinite(cost) || cost <= 0 || !Number.isFinite(showdown) || showdown <= 0) return undefined

  if (ev.source !== 'terminal-all-in-equity' || ev.unit !== 'bb' ||
      ev.convention !== 'incremental-from-decision' || ev.range_type !== setup.rangeType ||
      ev.includesICM !== false || ev.includesFoldedCardBunching !== false ||
      typeof ev.node_key !== 'string' || !ev.node_key.trim() ||
      !Array.isArray(ev.actions) || ev.actions.length !== 2 ||
      !ev.actions.includes('call') || !ev.actions.includes('fold') ||
      !Array.isArray(ev.action_evs) || !Array.isArray(ev.frequencies) ||
      ev.action_evs.length !== ev.actions.length || ev.frequencies.length !== ev.actions.length ||
      !close(ev.pot, hand.pot) || !close(ev.call_cost, cost) ||
      !close(ev.uncalled_return, returned) || !close(ev.showdown_pot, showdown) ||
      !Number.isFinite(ev.equity) || ev.equity < 0 || ev.equity > 1 ||
      !Number.isFinite(ev.rounding_error_bound_bb) || ev.rounding_error_bound_bb < 0 ||
      !close(ev.action_evs[ev.actions.indexOf('fold')], 0) ||
      !close(ev.action_evs[ev.actions.indexOf('call')], ev.equity * showdown - cost) ||
      !assessActionEv(ev.action_evs, ev.frequencies, 0, ev.pot)) return undefined
  if (!close(ev.best_ev, Math.max(...ev.action_evs)) ||
      !Array.isArray(ev.action_ev_losses) || ev.action_ev_losses.length !== 2 ||
      ev.action_ev_losses.some((loss, i) => !close(loss, ev.best_ev - ev.action_evs[i]))) return undefined
  return ev
}

export function resolvePricedPreflopEv(
  script: MttFullHandScript | null | undefined, hand: MttHandState | null | undefined,
  setup: MttHandSetup, ranges: MttRangeSets,
  decision: Pick<MttDecision, 'weights' | 'strategyAvailable'> | null | undefined,
  table: PreflopEquityTable | null | undefined,
): MttTerminalEv | undefined {
  if (!hand || !decision || decision.strategyAvailable === false) return undefined
  const archived = validateTerminalPreflopEv(exactMttFullHandPreflopEv(script, hand), hand, setup)
  if (archived) return archived
  return table ? validateTerminalPreflopEv(terminalMttPreflopEv(hand, setup, ranges, decision, table), hand, setup) : undefined
}
