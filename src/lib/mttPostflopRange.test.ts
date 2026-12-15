import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import type { RangeEntry } from '@/data/types'
import type { Card, Suit } from './cards'
import { handOf } from './cards'
import type { MttActionRecord, MttHandSetup, MttHandState, MttRangeSets } from './mttHandSim'
import { parseRange } from './range'
import { positionsFor } from './positions'
import {
  buildMttPostflopSpot,
  buildMttPostflopRanges,
  buildMttSolverRequest,
  dealMttPostflopFlop,
  mttPostflopSolverConfig,
  mttRangeForSeat,
  serializeMttPostflopRange,
} from './mttPostflopRange'

function card(text: string): Card {
  return { rank: text[0] as Card['rank'], suit: text[1] as Suit }
}

const setup: MttHandSetup = {
  players: 6,
  rangeType: 'gto',
  seat: 'BTN',
}

const rangeEntries = JSON.parse(readFileSync(
  path.join(process.cwd(), 'public/ranges/MTT_20_GTO.json'),
  'utf8',
)) as RangeEntry[]

const ranges: MttRangeSets = { 20: rangeEntries }

function actionRecord(
  position: 'BTN' | 'BB',
  scenario: MttActionRecord['scenario'],
  action: MttActionRecord['action'],
  villain?: MttActionRecord['villain'],
): MttActionRecord {
  return {
    position,
    action,
    label: action,
    amount: 1,
    stack_before: 20,
    stack_after: 18,
    scenario,
    villain,
    effective_stack: 20,
    weights: { raise: 0.5, call: 0.5, fold: 0 },
    grade: null,
  }
}

function makeHand(): MttHandState {
  let sideIndex = 0
  const sideCards = [
    ['3s', '4s'],
    ['5s', '6s'],
    ['7s', '8s'],
    ['9s', 'Ts'],
  ]
  const seats = positionsFor(6).map((position) => {
    const active = position === 'BTN' || position === 'BB'
    const cards = position === 'BTN'
      ? ['As', 'Ac']
      : position === 'BB'
        ? ['Ks', 'Kc']
        : sideCards[sideIndex++]

    return {
      position,
      cards: cards.map(card) as [Card, Card],
      hand: handOf(cards.map(card) as [Card, Card]).label,
      startingStack: 20,
      remainingStack: position === 'BTN' ? 18 : position === 'BB' ? 17 : 20,
      committed: position === 'BTN' || position === 'BB' ? 2.5 : 0,
      streetCommitted: 0,
      folded: !active,
      enteredPot: active,
      allIn: false,
    }
  })

  return {
    seats,
    hero: 'BTN',
    toAct: null,
    raises: 1,
    aggressor: 'BTN',
    opener: 'BTN',
    acted: [],
    pot: 5.5,
    ended: true,
    endReason: 'preflop-complete',
    validFlop: true,
    actionHistory: [
      actionRecord('BTN', 'open', 'raise'),
      actionRecord('BB', 'vs-raise', 'call', 'BTN'),
    ],
  }
}

describe('MTT postflop ranges', () => {
  it('conditions combo weights on the observed action and applies known blockers', () => {
    const observed = actionRecord('BTN', 'open', 'raise')
    const raise = mttRangeForSeat([observed], setup, ranges, [card('As')])!
    const fold = mttRangeForSeat([{ ...observed, action: 'fold' }], setup, ranges, [card('As')])!
    const weight = (combos: typeof raise, a: string, b: string) => combos.find(combo =>
      combo.cards.includes(a) && combo.cards.includes(b))?.weight ?? 0
    expect(weight(raise, 'Ac', 'Ad')).toBe(1)
    expect(weight(fold, 'Ac', 'Ad')).toBe(0)
    expect(weight(raise, '2c', '7d')).toBe(0)
    expect(weight(fold, '2c', '7d')).toBe(1)
    expect(raise.concat(fold).every(combo => !combo.cards.includes('As'))).toBe(true)
  })
  it('reconstructs BTN and BB combo weights from the actual MTT preflop line', () => {
    const hand = makeHand()
    const board = ['Qs', 'Jh', '2h'].map(card)
    const result = buildMttPostflopRanges(hand, setup, ranges, board)
    const solverIndex = JSON.parse(readFileSync(
      path.join(process.cwd(), 'public/solver/mtt20-btn-bb/index.json'),
      'utf8',
    )) as { header: { config: { ip_range: string; oop_range: string } } }
    const btnRange = parseRange(solverIndex.header.config.ip_range)
    const bbRange = parseRange(solverIndex.header.config.oop_range)

    expect(result).not.toBeNull()
    expect(result!.ip.every(({ cards, weight }) =>
      btnRange.get(handOf(cards.map(card) as [Card, Card]).label) === weight,
    )).toBe(true)
    expect(result!.oop.every(({ cards, weight }) =>
      bbRange.get(handOf(cards.map(card) as [Card, Card]).label) === weight,
    )).toBe(true)
    expect(result!.ip.every(({ cards }) => !cards.some((item) => ['Qs', 'Jh', '2h'].includes(item)))).toBe(true)
    expect(result!.oop.every(({ cards }) => !cards.some((item) => ['Qs', 'Jh', '2h'].includes(item)))).toBe(true)
  })

  it('serializes exact combos in the Rust solver range format', () => {
    expect(serializeMttPostflopRange([
      { cards: ['As', 'Ac'], weight: 1 },
      { cards: ['Kh', 'Kc'], weight: 0.375 },
    ])).toBe('AsAc:1,KhKc:0.375')
  })

  it('builds a per-hand MTT solver config from the real pot, stack, board and preflop line', () => {
    const spot = buildMttPostflopSpot(
      makeHand(),
      setup,
      ranges,
      ['Qs', 'Jh', '2h'].map(card),
    )

    expect(spot).not.toBeNull()
    expect(spot).toMatchObject({
      board: ['Qs', 'Jh', '2h'],
      effectiveStack: 17,
      startingPot: 5.5,
    })

    const config = mttPostflopSolverConfig(spot!)
    expect(config).toContain('board = "Qs Jh 2h"')
    expect(config).toContain('effective_stack = 17')
    expect(config).toContain('starting_pot = 5.5')
    expect(config).toContain(`oop_range = "${serializeMttPostflopRange(spot!.oop)}"`)
    expect(config).toContain(`ip_range = "${serializeMttPostflopRange(spot!.ip)}"`)
    expect(config).toContain('raise_cap = 1')
    expect(config.match(/bet = \{ percents = \[33\.0, 66\.0\], allin = true \}/g)).toHaveLength(6)
    expect(config.match(/raise = \{ percents = \[50\.0\], allin = true \}/g)).toHaveLength(6)
  })

  it('maps the hero and both private hands into the Rust solver request', () => {
    const hand = makeHand()
    const request = buildMttSolverRequest(
      hand,
      setup,
      ranges,
      ['Qs', 'Jh', '2h'].map(card),
      42,
    )

    expect(request).not.toBeNull()
    expect(request).toMatchObject({
      hero_player: 1,
      oop_cards: ['Ks', 'Kc'],
      ip_cards: ['As', 'Ac'],
      seed: 42,
    })
    expect(request!.config_toml).toContain('effective_stack = 17')
    expect(request!.config_toml).toContain('starting_pot = 5.5')
  })

  it('deals a distinct flop without using any cards already dealt to the table', () => {
    const hand = makeHand()
    const flop = dealMttPostflopFlop(hand, () => 0)
    const dealt = new Set(hand.seats.flatMap((seat) => seat.cards.map((item) => `${item.rank}${item.suit}`)))

    expect(flop).toHaveLength(3)
    expect(new Set(flop!.map((item) => `${item.rank}${item.suit}`)).size).toBe(3)
    expect(flop!.every((item) => !dealt.has(`${item.rank}${item.suit}`))).toBe(true)
  })

  it('rejects a board that contains a dealt hole card', () => {
    expect(buildMttPostflopSpot(
      makeHand(),
      setup,
      ranges,
      ['As', 'Jh', '2h'].map(card),
    )).toBeNull()
  })

  it.each([
    ['a non-heads-up hand', (hand: MttHandState) => {
      const seat = hand.seats.find((item) => item.position === 'CO')!
      seat.enteredPot = true
      seat.folded = false
    }],
    ['a missing player action', (hand: MttHandState) => {
      hand.actionHistory = hand.actionHistory.filter((record) => record.position !== 'BB')
    }],
  ])('does not build ranges for %s', (_label, change) => {
    const hand = makeHand()
    change(hand)

    expect(
      buildMttPostflopRanges(hand, setup, ranges, ['Qs', 'Jh', '2h'].map(card)),
    ).toBeNull()
  })
})
