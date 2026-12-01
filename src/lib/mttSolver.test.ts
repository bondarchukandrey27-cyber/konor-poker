import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import type { Card, Suit } from './cards'
import type { Rank } from './hands'
import type { MttHandSetup, MttHandState } from './mttHandSim'
import { positionsFor } from './positions'
import {
  prepareMttSolverHand,
  solverCardsForPosition,
} from './mttSolver'

function card(text: string): Card {
  return {
    rank: text[0] as Rank,
    suit: text[1] as Suit,
  }
}

const SETUP: MttHandSetup = {
  players: 6,
  rangeType: 'gto',
  seat: 'BTN',
}

function makeHand(): MttHandState {
  const otherHands = [
    ['3s', '4s'],
    ['5s', '6s'],
    ['7s', '8s'],
    ['9s', 'Ts'],
  ]
  let nextOtherHand = 0

  const seats = positionsFor(6).map((position) => {
      const dealt = position === 'BTN'
        ? ['As', 'Ac']
        : position === 'BB'
          ? ['Ks', 'Kc']
          : otherHands[nextOtherHand++]
      const inPot = position === 'BTN' || position === 'BB'
      const stack = position === 'BTN' ? 18 : position === 'BB' ? 17 : 40

      return {
        position,
        cards: dealt.map(card) as [Card, Card],
        hand: 'AA',
        startingStack: position === 'BTN' || position === 'BB' ? 20 : 40,
        remainingStack: stack,
        committed: 2.5,
        streetCommitted: 0,
        folded: !inPot,
        enteredPot: inPot,
        allIn: false,
      }
    })

  return {
    seats,
    hero: 'BTN',
    toAct: null,
    raises: 1,
    opener: 'BTN',
    aggressor: 'BTN',
    acted: [],
    pot: 5.5,
    ended: true,
    endReason: 'preflop-complete',
    validFlop: true,
    actionHistory: [],
  }
}

describe('MTT solver spot selection', () => {
  it('uses the same BTN and BB starting ranges as the MTT 20bb GTO charts', () => {
    const solverIndex = JSON.parse(readFileSync(
      path.join(process.cwd(), 'public/solver/mtt20-btn-bb/index.json'),
      'utf8',
    )) as {
      header: { config: { ip_range: string; oop_range: string } }
    }
    const ranges = JSON.parse(readFileSync(
      path.join(process.cwd(), 'public/ranges/MTT_20_GTO.json'),
      'utf8',
    )) as Array<{
      scenario: string
      hero: string[]
      villain?: string[]
      range: { raise?: string; call?: string }
    }>

    const buttonOpen = ranges.find(
      (entry) => entry.scenario === 'open' && entry.hero.includes('BTN'),
    )
    const bigBlindCall = ranges.find(
      (entry) => entry.scenario === 'vs-raise' &&
        entry.hero.includes('BB') && entry.villain?.includes('BTN'),
    )

    expect(buttonOpen?.range.raise).toBe(solverIndex.header.config.ip_range)
    expect(bigBlindCall?.range.call).toBe(solverIndex.header.config.oop_range)
  })

  it('prepares only the supported BTN vs BB 17bb, 5.5bb spot', () => {
    const result = prepareMttSolverHand(makeHand(), SETUP, () => 0)

    expect(result).not.toBeNull()
    expect(result?.heroPosition).toBe('BTN')
    expect(result?.villainPosition).toBe('BB')
    expect(result?.board.slice(0, 3)).toEqual(['Qs', 'Jh', '2h'])
    expect(result?.board).toHaveLength(5)
    expect(new Set(result?.board).size).toBe(5)
  })

  it('maps the two players’ cards to their positions', () => {
    const result = prepareMttSolverHand(makeHand(), SETUP, () => 0)

    expect(result).not.toBeNull()
    expect(solverCardsForPosition(result!, 'BTN')).toEqual(['As', 'Ac'])
    expect(solverCardsForPosition(result!, 'BB')).toEqual(['Ks', 'Kc'])
  })

  it('also supports the player sitting in the big blind', () => {
    const hand = makeHand()
    hand.hero = 'BB'
    const result = prepareMttSolverHand(hand, { ...SETUP, seat: 'BB' }, () => 0)

    expect(result?.heroPosition).toBe('BB')
    expect(result?.villainPosition).toBe('BTN')
    expect(solverCardsForPosition(result!, 'BB')).toEqual(['Ks', 'Kc'])
  })

  it('does not apply the GTO solver tree to PTO preflop ranges', () => {
    expect(
      prepareMttSolverHand(makeHand(), { ...SETUP, rangeType: 'pto' }, () => 0),
    ).toBeNull()
  })

  it.each([
    ['wrong pot', (hand: MttHandState) => { hand.pot = 6.5 }],
    ['wrong effective stack', (hand: MttHandState) => { hand.seats.find((seat) => seat.position === 'BB')!.remainingStack = 16 }],
    ['unsupported hero seat', (hand: MttHandState) => { hand.hero = 'CO' }],
    ['multiway pot', (hand: MttHandState) => { const seat = hand.seats.find((item) => item.position === 'CO')!; seat.folded = false; seat.enteredPot = true }],
    ['three-bet line', (hand: MttHandState) => { hand.raises = 2 }],
    ['solver flop conflicts with a dealt hand', (hand: MttHandState) => { hand.seats[0].cards[0] = card('Qs') }],
  ])('skips %s rather than using the solver', (_name, change) => {
    const hand = makeHand()
    change(hand)

    expect(prepareMttSolverHand(hand, SETUP, () => 0)).toBeNull()
  })
})
