import { describe, expect, it } from 'vitest'
import { chooseFallbackBotAction, completeFallbackBoard, fallbackActionFromSolver, fallbackBoard, fallbackLegalActions, playFallbackPostflop, postflopBehaviorScore, startFallbackPostflop } from './mttPostflopFallback'
import { callAmount } from './postflopBetting'
import { createOpponentPool } from './intelligentOpponents'

const board = ['As', 'Kd', '7h', '4c', '2s']

describe('postflop continuation without a matching Solver EV', () => {
  it('completes 10000 deterministic postflop trajectories without illegal states', () => {
    let completed = 0
    let seed = 0x41c6ce57
    const rng = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 0x100000000
    }
    for (let index = 0; index < 10000; index++) {
      let hand = startFallbackPostflop({ street: 'flop', pot: 10, bets: [0, 0], stacks: [20, 20], heroPlayer: index % 2 as 0 | 1, board })
      let guard = 0
      while (!hand.terminal && guard++ < 100) {
        const legal = fallbackLegalActions(hand, hand.nextPlayer as 0 | 1)
        expect(legal.length).toBeGreaterThan(0)
        const action = legal[Math.floor(rng() * legal.length)]
        hand = playFallbackPostflop(hand, hand.nextPlayer as 0 | 1, action)
        expect(hand.betting.pot).toBeGreaterThanOrEqual(0)
        expect(hand.betting.seats.every((seat) => seat.stack >= 0 && seat.committed >= 0 && seat.streetCommitted >= 0)).toBe(true)
      }
      expect(guard).toBeLessThan(100)
      expect(hand.terminal).not.toBeNull()
      expect(new Set(hand.board).size).toBe(hand.board.length)
      completed++
    }
    expect(completed).toBe(10000)
  }, 60000)

  it('keeps postflop style differences deterministic and street-aware', () => {
    const pool = createOpponentPool()
    const nit = pool.find((profile) => profile.archetype === 'Nit')!
    const maniac = pool.find((profile) => profile.archetype === 'Maniac')!
    expect(postflopBehaviorScore(maniac, 'turn')).toBeGreaterThan(postflopBehaviorScore(nit, 'turn'))
    expect(postflopBehaviorScore(nit, 'river')).toBeLessThan(postflopBehaviorScore(nit, 'flop'))
    expect(Number.isFinite(postflopBehaviorScore(maniac, 'river'))).toBe(true)
  })

  it('uses stack pressure and price context without hidden cards', () => {
    const pool = createOpponentPool()
    const nit = pool.find((profile) => profile.archetype === 'Nit')!
    const maniac = pool.find((profile) => profile.archetype === 'Maniac')!
    expect(postflopBehaviorScore(maniac, 'flop', { stack: 10 })).toBeGreaterThan(postflopBehaviorScore(maniac, 'flop', { stack: 30 }))
    expect(postflopBehaviorScore(nit, 'flop', { stack: 10 })).toBeLessThan(postflopBehaviorScore(nit, 'flop', { stack: 30 }))
    expect(postflopBehaviorScore(pool.find((profile) => profile.archetype === 'Calling Station'), 'flop', { pot: 10, facingBet: 8 }))
      .toBeGreaterThan(postflopBehaviorScore(pool.find((profile) => profile.archetype === 'Calling Station'), 'flop', { pot: 10, facingBet: 0 }))
  })

  it('shrinks small call samples toward a neutral prior', () => {
    const station = createOpponentPool().find((profile) => profile.archetype === 'Calling Station')!
    const sparse = { ...station, stats: { ...station.stats, callOpportunities: 5, calls: 0 } }
    const established = { ...station, stats: { ...station.stats, callOpportunities: 40, calls: 0 } }
    expect(postflopBehaviorScore(sparse, 'flop')).toBeCloseTo(postflopBehaviorScore(station, 'flop'))
    expect(postflopBehaviorScore(established, 'flop')).toBeGreaterThan(postflopBehaviorScore(sparse, 'flop'))
  })

  it('accepts an opponent profile for postflop style without using hidden cards', () => {
    const hand = startFallbackPostflop({ street: 'flop', pot: 6, bets: [0, 0], stacks: [20, 20], heroPlayer: 0, board: ['Ah', '7c', '2d'] })
    const maniac = createOpponentPool().find((profile) => profile.archetype === 'Maniac')!
    const station = createOpponentPool().find((profile) => profile.archetype === 'Calling Station')!
    const afterHeroCheck = playFallbackPostflop(hand, 0, { kind: 'check' })
    expect(chooseFallbackBotAction(afterHeroCheck, maniac).kind).toBe('bet')
    expect(chooseFallbackBotAction(afterHeroCheck, station).kind).toBe('check')
  })

  it('lets a bot react to its own private cards without reading Hero cards', () => {
    const nit = createOpponentPool().find((profile) => profile.archetype === 'Nit')!
    const weak = postflopBehaviorScore(nit, 'flop', { handSignal: -0.08 })
    const strong = postflopBehaviorScore(nit, 'flop', { handSignal: 0.28 })
    expect(strong).toBeGreaterThan(weak)
    const hand = startFallbackPostflop({ street: 'flop', pot: 8, bets: [0, 0], stacks: [20, 20], heroPlayer: 0, board: ['Ah', '7c', '2d'], holeCards: [['Ks', 'Qd'], ['As', 'Ad']] })
    const afterCheck = playFallbackPostflop(hand, 0, { kind: 'check' })
    const action = chooseFallbackBotAction(afterCheck, nit)
    expect(['check', 'bet', 'raise', 'call']).toContain(action.kind)
  })
  it.each(['flop', 'turn', 'river'] as const)('closes %s after a 2.8 BB bet and opponent call', (street) => {
    const start = startFallbackPostflop({ street, pot: 8, bets: [0, 0], stacks: [20, 20], heroPlayer: 0, board })
    const bet = fallbackActionFromSolver(start, 'bet', 2.8)!
    const wagered = playFallbackPostflop(start, 0, bet)
    expect(wagered.betting.seats.map((seat) => seat.streetCommitted)).toEqual([2.8, 0])
    expect(wagered.nextPlayer).toBe(1)
    expect(callAmount(wagered.betting, '1')).toBe(2.8)
    const called = playFallbackPostflop(wagered, 1, chooseFallbackBotAction(wagered))
    expect(called.betting.pot).toBeCloseTo(13.6)
    expect(fallbackLegalActions(called, 1)).toEqual([])
    expect(called.betting.seats.map((seat) => seat.streetCommitted)).toEqual(street === 'river' ? [2.8, 2.8] : [0, 0])
    expect(called.terminal).toBe(street === 'river' ? 'showdown' : null)
    expect(called.nextPlayer).toBe(street === 'river' ? null : 0)
    if (street !== 'river') expect(called.betting.street).toBe(street === 'flop' ? 'turn' : 'river')
  })

  it('offers the hero the correct call after a real raise, not after a call', () => {
    const start = startFallbackPostflop({ street: 'flop', pot: 8, bets: [0, 0], stacks: [20, 20], heroPlayer: 0, board })
    const bet = playFallbackPostflop(start, 0, fallbackActionFromSolver(start, 'bet', 2.8)!)
    const raise = fallbackLegalActions(bet, 1).find((action) => action.kind === 'raise')!
    if (!('amountTo' in raise)) throw new Error('Expected a sized raise')
    const raised = playFallbackPostflop(bet, 1, raise)
    expect(raised.nextPlayer).toBe(0)
    expect(raised.betting.seats[0].streetCommitted).toBe(2.8)
    expect(callAmount(raised.betting, '0')).toBeCloseTo(raise.amountTo - 2.8)
    expect(fallbackLegalActions(raised, 1)).toEqual([])
    const called = playFallbackPostflop(raised, 0, fallbackLegalActions(raised, 0).find((action) => action.kind === 'call')!)
    expect(called.betting.street).toBe('turn')
  })

  it('preserves a legal custom slider size instead of snapping to a preset', () => {
    const start = startFallbackPostflop({ street: 'flop', pot: 10, bets: [0, 0], stacks: [30, 30], heroPlayer: 0, board })
    const custom = fallbackActionFromSolver(start, 'bet', 4.7)
    expect(custom).toMatchObject({ kind: 'bet', amountTo: 4.7, amount: 4.7, fullRaise: true })
    const next = playFallbackPostflop(start, 0, custom!)
    expect(next.betting.seats[0].streetCommitted).toBeCloseTo(4.7)
  })

  it('rejects custom sizes outside stack and minimum-raise bounds', () => {
    const hand = startFallbackPostflop({ street: 'flop', pot: 6, bets: [0, 0], stacks: [5, 5], heroPlayer: 0, board: ['Qs', 'Jh', '2h'] })
    expect(fallbackActionFromSolver(hand, 'bet', 0)).toBeNull()
    expect(fallbackActionFromSolver(hand, 'bet', 6)).toBeNull()
    expect(fallbackActionFromSolver(hand, 'raise', 0.5)).toBeNull()
  })

  it('normalizes duplicate board cards before completing the street', () => {
    expect(completeFallbackBoard(['Qs', 'Jh', 'Qs'], ['As', 'Kd'])).toEqual(['Qs', 'Jh', 'Ah', 'Ad', 'Ac'])
    expect(completeFallbackBoard(['Q♠', 'J♥', '7♦', 'Qs', 'K♣'], ['A♠', 'Kc']))
      .toEqual(['Qs', 'Jh', '7d', 'Ah', 'Ad'])
  })

  it('drops invalid board cards and private-card collisions before runout completion', () => {
    const runout = completeFallbackBoard(['As', 'ZZ', 'Kd', 'As'], ['As', 'Qc'])
    expect(runout).toHaveLength(5)
    expect(new Set(runout).size).toBe(5)
    expect(runout).not.toContain('As')
    expect(runout).not.toContain('Qc')
    expect(runout.every((card) => /^[2-9TJQKA][cdhs]$/.test(card))).toBe(true)
  })

  it('normalizes the board at the fallback hand boundary and removes hole-card collisions', () => {
    const hand = startFallbackPostflop({ street: 'flop', pot: 8, bets: [0, 0], stacks: [20, 20], heroPlayer: 0, board: ['Qs', 'Jh', 'Qs'], holeCards: [['As', 'Kd'], ['Ah', 'Kc']] })
    expect(hand.board).toHaveLength(5)
    expect(new Set(hand.board).size).toBe(5)
    expect(new Set([...hand.board, 'As', 'Kd', 'Ah', 'Kc']).size).toBe(9)
  })

  it('accepts a legal raise, waits for the bot, then reaches the next street', () => {
    const start = startFallbackPostflop({ street: 'flop', pot: 12, bets: [0, 3], stacks: [30, 27], heroPlayer: 0, board })
    const raise = fallbackLegalActions(start, 0).find((action) => action.kind === 'raise')!
    const raised = playFallbackPostflop(start, 0, raise)
    expect(raised.terminal).toBeNull()
    expect(raised.nextPlayer).toBe(1)
    expect(raised.betting.pot).toBeGreaterThan(12)
    const response = chooseFallbackBotAction(raised)
    expect(response.kind).toBe('call')
    const continued = playFallbackPostflop(raised, 1, response)
    expect(continued.terminal).toBeNull()
    expect(continued.betting.street).toBe('turn')
    expect(fallbackBoard(continued)).toEqual(board.slice(0, 4))
    expect(continued.nextPlayer).toBe(0)
  })

  it('keeps check, bet and call legal until natural showdown', () => {
    let hand = startFallbackPostflop({ street: 'flop', pot: 10, bets: [0, 0], stacks: [20, 20], heroPlayer: 1, board })
    hand = playFallbackPostflop(hand, 1, fallbackLegalActions(hand, 1).find((action) => action.kind === 'bet')!)
    expect(hand.terminal).toBeNull()
    hand = playFallbackPostflop(hand, 0, chooseFallbackBotAction(hand))
    expect(hand.betting.street).toBe('turn')
    hand = playFallbackPostflop(hand, 0, chooseFallbackBotAction(hand))
    hand = playFallbackPostflop(hand, 1, fallbackLegalActions(hand, 1).find((action) => action.kind === 'check')!)
    expect(hand.betting.street).toBe('river')
    hand = playFallbackPostflop(hand, 0, chooseFallbackBotAction(hand))
    hand = playFallbackPostflop(hand, 1, fallbackLegalActions(hand, 1).find((action) => action.kind === 'check')!)
    expect(hand.terminal).toBe('showdown')
  })

  it('ends immediately on hero fold or a called all-in', () => {
    const start = startFallbackPostflop({ street: 'flop', pot: 12, bets: [0, 3], stacks: [10, 10], heroPlayer: 0, board })
    const folded = playFallbackPostflop(start, 0, fallbackLegalActions(start, 0).find((action) => action.kind === 'fold')!)
    expect(folded.terminal).toBe('hero-fold')
    expect(folded.nextPlayer).toBeNull()
    const shoved = playFallbackPostflop(start, 0, fallbackLegalActions(start, 0).find((action) => action.kind === 'allin')!)
    expect(shoved.terminal).toBeNull()
    const called = playFallbackPostflop(shoved, 1, chooseFallbackBotAction(shoved))
    expect(called.terminal).toBe('showdown')
  })

  it('fills only missing runout cards without duplicating hole cards', () => {
    const runout = completeFallbackBoard(board.slice(0, 3), ['2c', '2d'])
    expect(runout).toHaveLength(5)
    expect(new Set([...runout, '2c', '2d']).size).toBe(7)
  })
})
