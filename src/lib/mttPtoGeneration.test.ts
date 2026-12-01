import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseRangeEntries } from '@/lib/rangeEntries'
import type { Rng } from '@/lib/cards'
import { generateInteractiveMttHand, getMttHeroDecision, type MttRangeSets } from '@/lib/mttHandSim'
import { positionsFor, type PlayerCount } from '@/lib/positions'

function seededRng(seed: number): Rng {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 0x100000000
  }
}

function loadPtoRanges(): MttRangeSets {
  return Object.fromEntries(([5, 10, 20, 40, 100] as const).map((stack) => [
    stack,
    parseRangeEntries(readFileSync(path.resolve(process.cwd(), 'public', 'ranges', `MTT_${stack}_PTO.json`), 'utf8')),
  ])) as MttRangeSets
}

describe('interactive MTT PTO generation', () => {
  const ranges = loadPtoRanges()

  it.each([6, 8, 9] as const)('can deal a real PTO decision at %i seats', (players: PlayerCount) => {
    const setup = { players, rangeType: 'pto' as const, seat: positionsFor(players)[0] }
    const hand = generateInteractiveMttHand(setup, ranges, seededRng(67123), 1000).hand
    expect(getMttHeroDecision(hand, setup, ranges)).not.toBeNull()
  })
})
