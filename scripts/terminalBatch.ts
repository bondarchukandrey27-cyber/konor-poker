import { readFileSync, readdirSync } from 'node:fs'
import { terminalMttPreflopEv, TerminalRangeCache, type PreflopEquityTable } from '../src/lib/mttPreflopEv'
import type { MttFullHandScript } from '../src/lib/mttFullHands'
import type { MttRangeSets } from '../src/lib/mttHandSim'
import type { Card } from '../src/lib/cards'

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'))
export function terminalBatch() {
  const table: PreflopEquityTable = read('data/equity/georgelipoker-preflop-equity.json')
  const ranges: MttRangeSets = { 5: read('public/ranges/MTT_5_GTO.json'), 10: read('public/ranges/MTT_10_GTO.json') }
  const seen = new Set<string>()
  const rows = []
  const dir = 'public/mtt-full-hands'
  for (const file of readdirSync(dir).sort()) {
    if (!/^mtt-.*\.json$/.test(file)) continue
    const hand: MttFullHandScript = read(dir + '/' + file)
    for (const decision of hand.preflop.decisions) {
      if (!decision.ev) continue
      const state = structuredClone(decision.state)
      const hero = state.seats[state.toAct!]
      const setup = { players: hand.players, rangeType: hand.rangeType }
      const cache = new TerminalRangeCache()
      const original = terminalMttPreflopEv(state, setup, ranges, decision, table, cache)
      if (!original || Math.abs(original.action_evs[0] - decision.ev.action_evs[0]) > 1e-7 ||
          state.seats.reduce((sum, seat) => sum + seat.committed, 0) !== state.pot) throw Error(file)
      for (const label of table.data.classes) {
        hero.cards = [{ rank: label[0].toUpperCase(), suit: 's' },
          { rank: label[1].toUpperCase(), suit: label.endsWith('s') ? 's' : 'h' }] as [Card, Card]
        // Only the legal action mask is used. Never export the template's chart frequencies.
        const ev = terminalMttPreflopEv(state, setup, ranges, decision, table, cache)
        if (!ev) throw Error(file)
        const key = JSON.stringify([label, ev.call_cost, ev.showdown_pot, JSON.parse(ev.node_key).range])
        if (seen.has(key)) continue
        seen.add(key)
        rows.push({ template: file, hero: label, villain: decision.villain, players: hand.players,
          stack: hand.stack, pot: ev.pot, call: ev.call_cost, returned: ev.uncalled_return,
          finalPot: ev.showdown_pot, equity: ev.equity, callEv: ev.action_evs[0],
          foldEv: ev.action_evs[1], rounding: ev.rounding_error_bound_bb })
      }
    }
  }
  return rows.sort((a,b) => Math.abs(a.callEv) - Math.abs(b.callEv))
}
