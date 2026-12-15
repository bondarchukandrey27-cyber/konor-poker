import { expect, it } from 'vitest'
import { continuationEv, continuationPolicy } from './continuationEv'
import { createBettingState } from './postflopBetting'
import { startMultiwayPostflop, playMultiwayPostflopAction, multiwayLegalActions } from './multiwayPostflopFallback'
import { createOpponentPool } from './intelligentOpponents'
import { determineShowdownWinner, referenceHoldemStrength } from './holdemEvaluator'

it('keeps 30 distinct virtual ranges, normalizes probabilities and prices a shorter shove differently', () => {
  const pool = createOpponentPool()
  function policy(stack: number, actor: string, profile = pool[0], raises = 1) {
    const state = createBettingState(['SB','BB','BTN'].map((id,i) => {
      const committed = [.5,raises,0][i]
      return {id,committed,streetCommitted:committed,stack:stack-committed}
    }))
    const options = continuationPolicy(state,actor,['As','7h'],[],profile)
    expect(options.every(a => a.probability>0)).toBe(true)
    expect(options.reduce((s,a)=>s+a.probability,0)).toBeCloseTo(1,12)
    return Object.fromEntries(options.map(o=>[o.action.kind,o.probability]))
  }
  expect(new Set(pool.map(p=>policy(15,'BTN',p).fold)).size).toBe(30)
  expect(policy(5,'BTN').allin).toBeGreaterThan(policy(20,'BTN').allin)
  expect(policy(15,'BTN',pool[0],3).fold).toBeGreaterThan(policy(15,'BTN').fold)
  expect(policy(15,'BTN',{...pool[0],base:{...pool[0].base,threeBet:.2}},3).allin)
    .toBeGreaterThan(policy(15,'BTN',pool[0],3).allin)
})

it('matches exhaustive river enumeration and analytic kicker counts', () => {
  const board = ['2c','2d','2s','2h','3s']
  const hero = ['Ks','4c']
  const unseen = [...'23456789TJQKA'].flatMap(rank => [...'cdhs'].map(s => rank + s))
    .filter(card => !board.includes(card) && !hero.includes(card))
  const counts = { hero: 0, villain: 0, split: 0 }
  for (let i = 0; i < unseen.length; i++) {
    for (const other of unseen.slice(i + 1)) {
      const result = determineShowdownWinner(hero, [unseen[i], other], board)
      if (!result) throw Error('Invalid showdown')
      counts[result]++
    }
  }
  // No ace or king: C(38,2). King without ace: C(41,2)-C(38,2).
  expect(counts).toEqual({ hero: 703, villain: 170, split: 117 })
  const exact = (703 * 10 + 117 * 2 - 170 * 6) / 990
  const river = { ...hand, board, holeCards: { BB: hero } }
  const exhaustive = continuationEv(river, {}, 256, 319)[1]
  expect(exhaustive.calculation).toBe('exhaustive-river')
  expect(exhaustive.method).toBe('exact')
  expect(exhaustive.evBb).toBeCloseTo(exact, 12)
  // Without observed actions a player's style conveys no information about
  // their cards. At this terminal node future policies cannot affect payoff.
  for (const BTN of createOpponentPool().slice(0, 2)) {
    expect(continuationEv(river, { BTN }, 256, 319)[1].evBb).toBeCloseTo(exact, 12)
  }
  expect(exhaustive.standardErrorBb).toBe(0)
  const [fold] = continuationEv(river, {}, 256, 319)
  expect(fold.gapBb).toBeCloseTo(exact, 12)
  expect(fold.gapErrorBb).toBe(0)
  expect(fold.uncertain).toBe(false)
  const noisy = continuationEv(river, {}, 24, 319, 'sample')
  expect(noisy[0].gapErrorBb).toBeCloseTo(noisy[1].standardErrorBb, 12)
  expect(noisy[0].uncertain).toBe(true)
  const estimates = [256, 1024, 4096].map(n => continuationEv(river, {}, n, 319, 'sample')[1])
  for (const estimate of estimates) {
    expect(Math.abs(estimate.evBb - exact)).toBeLessThan(4 * estimate.standardErrorBb)
  }
  expect(estimates[2].standardErrorBb).toBeLessThan(estimates[0].standardErrorBb / 3)
  console.log({ exact, estimates: estimates.map(({ samples, evBb, standardErrorBb }) => [samples, evBb, standardErrorBb]) })
}, 30000)

const hand = startMultiwayPostflop({
  seats: [
    { id: 'BB', stack: 6, committed: 2, streetCommitted: 0 },
    { id: 'BTN', stack: 0, committed: 8, streetCommitted: 6, allIn: true },
  ],
  board: ['As','Ks','Qs','Js','Ts'], street: 'river', firstPlayer: 'BB',
  holeCards: { BB: ['2h','3d'], BTN: ['5d','8d'] },
})

it('matches the exact policy tree after a river check, including the subsequent bet and response', () => {
  // Hero has the only royal flush. Check is NOT worth a guaranteed 2 BB:
  // after IP bets, hero's model calls 99% for +3 or folds 1% for 0.
  const board = ['Qs','Js','Ts','2c','3h']
  const cards = ['As','Ks']
  const root = startMultiwayPostflop({
    seats: ['BB','SB'].map(id => ({ id, stack:1, committed:1, streetCommitted:0 })),
    board, street:'river', firstPlayer:'BB', holeCards:{ BB:cards },
  })
  const unseen = [...'23456789TJQKA'].flatMap(rank => [...'cdhs'].map(s => rank+s))
    .filter(c => ![...cards,...board].includes(c))
  const SB = createOpponentPool()[3]
  let check = 0, shove = 0, pairs = 0
  for (let i=0;i<unseen.length;i++) for (const second of unseen.slice(i+1)) {
    const category = referenceHoldemStrength([unseen[i],second],board)![0]
    const bet = Math.min(.85, SB.base.pfr + category * .09)
    const fold = Math.max(.01, .25 + .25 - SB.base.call - category * .13)
    check += 2*(1-bet) + bet*.99*3
    shove += 2*fold + (1-fold)*3
    pairs++
  }
  expect(pairs).toBe(990)
  const prices = continuationEv(root,{SB},8192,189)
  expect(prices.map(t=>t.action.kind)).toEqual(['check','allin'])
  for (const [i,target] of [check/pairs,shove/pairs].entries()) {
    expect(target).toBeGreaterThan(2)
    expect(Math.abs(prices[i].evBb-target)).toBeLessThan(4*prices[i].standardErrorBb)
  }
  console.log({oracle:[check/pairs,shove/pairs], estimates:prices.map(t=>[t.evBb,t.standardErrorBb])})
}, 30000)

it('prices an inevitable split from the decision point', () => {
  const terms = continuationEv(hand, {}, 16, 4)
  expect(terms.map(t => [t.action.kind, t.evBb])).toEqual([['fold',0],['call',2]])
})

it('enumerates labelled three-way hands with distinct main and side pot eligibility', () => {
  const river = startMultiwayPostflop({
    seats: [
      {id:'SB',stack:6,committed:2,streetCommitted:0},
      {id:'BB',stack:0,committed:4,streetCommitted:2,allIn:true},
      {id:'BTN',stack:0,committed:10,streetCommitted:8,allIn:true},
    ],
    board:hand.board, street:'river', firstPlayer:'SB', holeCards:{SB:['2c','3d']},
  })
  const [,split] = continuationEv(river,{},2,0)
  expect(split.runouts).toBe(990*903)
  // Royal on board. Split 12 three ways and 8 two ways, then subtract call 6.
  expect(split.evBb).toBeCloseTo(2,10)
  const [,nuts] = continuationEv({...river, board:['Qs','Js','Ts','2c','3d'], holeCards:{SB:['As','Ks']}},{},2,0)
  expect(nuts.evBb).toBeCloseTo(14,10)
  const [,king] = continuationEv({...river, board:['2s','2h','2c','2d','3d'], holeCards:{SB:['Kh','4c']}},{},2,0)
  // Four deuces and a king kicker. An ace wins against us. Count
  // opponents holding a king conditional on neither having an ace.
  const c2 = (n:number)=>n*(n-1)/2
  const total = c2(45)*c2(43)
  const noAce = c2(41)*c2(39)
  const neither = c2(38)*c2(36)
  const one = 2*c2(38)*(c2(39)-c2(36))
  const both = noAce-neither-one
  const main = 12*(neither+one/2+both/3)/total
  const side = 8*(c2(38)+(c2(41)-c2(38))/2)/c2(45)
  expect(king.evBb).toBeCloseTo(main+side-6,10)
})

it('enumerates 45,540 turn all-in runouts and returns uncalled excess', () => {
  const turn = startMultiwayPostflop({
    seats: [
      { id:'BB', stack:4, committed:2, streetCommitted:0 },
      { id:'BTN', stack:0, committed:12, streetCommitted:10, allIn:true },
    ],
    board:['Qs','Js','Ts','2c'], street:'turn', firstPlayer:'BB',
    holeCards:{ BB:['As','Ks'] },
  })
  const [fold,call] = continuationEv(turn, {}, 2, 9)
  expect(fold.evBb).toBe(0)
  expect(call.calculation).toBe('exhaustive-turn')
  expect(call.method).toBe('exact')
  expect(call.runouts).toBe(45540)
  expect(call.evBb).toBe(8)
  expect(call.standardErrorBb).toBe(0)
})

it('samples folded blockers from their public line without peeking or claiming exhaustive HU', () => {
  const root = startMultiwayPostflop({
    street: 'river', firstPlayer: 'SB', board: ['Ah','9s','8d','4c','2s'],
    seats: ['SB','BB','BTN'].map(id => ({ id, stack: 6, committed: 2, streetCommitted: 0 })),
    holeCards: { BB: ['Ad','Jd'], SB: ['As','Ac'], BTN: ['Kd','Ks'] },
  })
  const shove = multiwayLegalActions(root).find(a => a.kind === 'allin')!
  const facing = playMultiwayPostflopAction(playMultiwayPostflopAction(root, shove), { kind: 'fold' })
  const [SB, BB] = createOpponentPool()
  const result = continuationEv(facing, { SB, BB }, 256, 82)
  expect(result[1].calculation).toBe('monte-carlo')
  expect(result[1].method).toBe('model')
  expect(result[1].effectiveSamples).toBeLessThan(256)
  expect(continuationEv({ ...facing, holeCards: { BTN: root.holeCards.BTN } }, { SB, BB }, 256, 82)).toEqual(result)
  const withoutFold = { ...facing, publicLine: facing.publicLine?.slice(0, 1) }
  expect(continuationEv(withoutFold, { SB, BB }, 256, 82)[1].calculation).toBe('exhaustive-river')
})

it('conditions river calls on the visible shove without consulting the actual shover cards', () => {
  const root = startMultiwayPostflop({
    seats: ['BB', 'BTN'].map(id => ({ id, stack: 6, committed: 2, streetCommitted: 0 })),
    street: 'river', board: ['Ah','9s','8d','4c','2s'], firstPlayer: 'BB',
    holeCards: { BB: ['Ad','Jd'], BTN: ['As','Ac'] },
  })
  const checked = playMultiwayPostflopAction(root, { kind: 'check' })
  const shove = multiwayLegalActions(checked).find(a => a.kind === 'allin')!
  const facing = playMultiwayPostflopAction(checked, shove)
  const profiles = { BTN: createOpponentPool()[0] }
  const call = continuationEv(facing, profiles, 10, 1)[1]
  const prior = continuationEv({ ...facing, publicLine: [] }, profiles, 10, 1)[1]
  expect(call.evBb).toBeLessThan(prior.evBb)
  expect(continuationEv({ ...facing, holeCards: { BB: root.holeCards.BB } }, profiles, 10, 9)[1]).toEqual(call)
})

it('reprices all flop alternatives without reading the runout or actual opponents', () => {
  const [BTN, SB] = createOpponentPool()
  const flop = startMultiwayPostflop({
    seats: ['SB','BB','BTN'].map(id => ({ id, stack: 6, committed: 2, streetCommitted: 0 })),
    board: hand.board, street: 'flop', firstPlayer: 'BB', holeCards: hand.holeCards,
  })
  const terms = continuationEv(flop, { BTN, SB }, 24, 98)
  expect(terms.map(t => t.action.kind)).toEqual(['check','bet','bet','allin'])
  expect(terms).toEqual(continuationEv({ ...flop, board: flop.board.slice(0,3), holeCards: { BB: ['2h','3d'] } }, { BTN, SB }, 24, 98))
  expect(terms.every(t => t.evBb >= -6 && t.evBb <= 18 && t.standardErrorBb >= 0)).toBe(true)
})
