import { describe, expect, it } from 'vitest'
import { determineMultiwayWinners, determineShowdownWinner, holdemStrength } from './holdemEvaluator'

describe('Texas Hold’em evaluator', () => {
  it('recognises a flush beating a pair', () => {
    expect(determineShowdownWinner(['As', '9s'], ['Kd', 'Kc'], ['2s', '7s', 'Qh', '3s', '8c'])).toBe('hero')
  })

  it('handles wheel straights and board-only ties', () => {
    expect(holdemStrength(['As', 'Kd'], ['2c', '3h', '4s', '9d', 'Qh'])?.slice(0, 2)).toEqual([0, 14])
    expect(determineShowdownWinner(['As', 'Kd'], ['Ac', 'Kh'], ['2c', '3h', '4s', '5d', '9h'])).toBe('split')
  })

  it('rejects incomplete or malformed showdowns', () => {
    expect(determineShowdownWinner(['As'], ['Kd', 'Kc'], ['2s', '7s', 'Qh', '3s', '8c'])).toBeNull()
    expect(holdemStrength(['ZZ', 'Kd'], ['2c', '3h', '4s', '5d', '9h'])).toBeNull()
  })

  it('returns all tied winners in a multiway showdown', () => {
    expect(determineMultiwayWinners([
      ['As', 'Kd'],
      ['Ah', 'Kc'],
      ['2c', '3c'],
    ], ['Qs', 'Jd', 'Ts', '4c', '5h'])).toEqual([0, 1])
  })

  it('rejects duplicate physical cards across players and board', () => {
    expect(determineMultiwayWinners([
      ['As', 'Kd'], ['Ah', 'Kc'], ['As', '3c'],
    ], ['Qs', 'Jd', 'Ts', '4c', '5h'])).toBeNull()
  })
})
