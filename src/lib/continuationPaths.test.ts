import { expect, it } from 'vitest'
import { continuationEv } from './continuationEv'
import { createOpponentPool } from './intelligentOpponents'
import { multiwayLegalActions, playMultiwayPostflopAction, type MultiwayPostflopHand } from './multiwayPostflopFallback'
import { createBettingState } from './postflopBetting'

it('settles 1000 seeded HU and three-handed paths with every actor priced', () => {
  const pool = createOpponentPool()
  let seed = 19737
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const streets = new Set<string>()
  const kinds = new Set<string>()
  let nodes = 0, actions = 0, showdowns = 0
  for (let i = 0; i < 1000; i++) {
    const ids = i % 2 ? ['SB','BB','BTN'] : ['SB','BB']
    const cards = [...'23456789TJQKA'].flatMap(r => [...'cdhs'].map(s => r + s))
    const draw = () => cards.splice(Math.floor(random() * cards.length), 1)[0]
    const profiles = Object.fromEntries(ids.map((id,j) => [id, pool[(i+j)%30]]))
    const seats = ids.map((id,j) => {
      const committed = [0.5,1,0][j]
      return { id, committed, streetCommitted: committed, stack: 3 + Math.floor(random()*25) - committed }
    })
    const chips = seats.reduce((s,a) => s + a.stack + a.committed, 0)
    let hand: MultiwayPostflopHand = {
      betting: createBettingState(seats), board: Array.from({length:5},draw),
      holeCards: Object.fromEntries(ids.map(id => [id,[draw(),draw()]])),
      firstPostflopSeat: ids.length === 2 ? 'BB' : 'SB',
      nextPlayer: ids.length === 2 ? 'SB' : 'BTN', terminal: null,
    }
    for (let step = 0; !hand.terminal; step++) {
      if (step >= 128) throw Error('Stalled path ' + i)
      streets.add(hand.betting.street)
      const legal = multiwayLegalActions(hand)
      const terms = continuationEv(hand, profiles, 2, i * 256 + step)
      expect(terms.map(t => t.action)).toEqual(legal)
      expect(terms.every(t => Number.isFinite(t.evBb) && Number.isFinite(t.standardErrorBb))).toBe(true)
      nodes++
      actions += terms.length
      const passive = legal.find(a => a.kind === 'check' || a.kind === 'call')
      const action = passive && random() < .45 ? passive : legal[Math.floor(random()*legal.length)]
      kinds.add(action.kind)
      hand = playMultiwayPostflopAction(hand, action)
      expect(hand.betting.seats.every(s => s.stack >= -1e-8)).toBe(true)
      expect(hand.betting.seats.reduce((s,a) => s + a.stack, hand.betting.pot)).toBeCloseTo(chips, 7)
    }
    if (hand.terminal === 'showdown') showdowns++
    expect(hand.payouts).toBeDefined()
    expect(hand.betting.pot).toBe(0)
  }
  expect(streets.size).toBe(4)
  expect(kinds.size).toBe(6)
  console.log({ nodes, actions, showdowns })
}, 180000)
