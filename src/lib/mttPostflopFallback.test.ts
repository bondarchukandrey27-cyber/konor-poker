import { describe, expect, it } from 'vitest'
import { chooseFallbackBotAction, completeFallbackBoard, fallbackBoard, fallbackLegalActions, playFallbackPostflop, startFallbackPostflop } from './mttPostflopFallback'

const board = ['As', 'Kd', '7h', '4c', '2s']

describe('postflop continuation without a matching Solver EV', () => {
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
