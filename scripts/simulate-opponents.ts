import { createOpponentPool, opponentActionWeights } from '@/lib/intelligentOpponents'
const rng = (() => { let s = 0x12345678; return () => ((s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 0x100000000) })()
const rows = new Map<string, { hands: number; vpip: number; pfr: number; rfi: number; rfiOpp: number; threeBet: number; threeBetOpp: number; fold3: number; fold3Opp: number }>()
for (const profile of createOpponentPool()) {
  const row = rows.get(profile.archetype) ?? { hands: 0, vpip: 0, pfr: 0, rfi: 0, rfiOpp: 0, threeBet: 0, threeBetOpp: 0, fold3: 0, fold3Opp: 0 }
  for (let i = 0; i < 100000 / 30; i++) {
    const scenario = i % 5 === 0 ? 'vs-3bet' : 'open'; const position = i % 3 === 0 ? 'BTN' : 'UTG'; const base = scenario === 'open' ? { raise: .35, call: .05, fold: .6 } : { raise: .15, call: .35, fold: .5 }; const weights = opponentActionWeights(profile, base, { scenario, position, stack: 20 }); const n = rng(); const action = n < weights.raise ? 'raise' : n < weights.raise + weights.call ? 'call' : 'fold'; row.hands++; if (action !== 'fold') row.vpip++; if (action === 'raise') row.pfr++; if (scenario === 'open') { row.rfiOpp++; if (action === 'raise') row.rfi++ } else { row.threeBetOpp++; if (action === 'raise') row.threeBet++; row.fold3Opp++; if (action === 'fold') row.fold3++ }
  }
  rows.set(profile.archetype, row)
}
for (const [archetype, row] of rows) console.log(JSON.stringify({ archetype, hands: row.hands, VPIP: row.vpip / row.hands, PFR: row.pfr / row.hands, RFI: row.rfi / row.rfiOpp, threeBet: row.threeBet / row.threeBetOpp, foldTo3Bet: row.fold3 / row.fold3Opp }))
