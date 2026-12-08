import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import type { Rng } from './cards'
import { parseRangeEntries } from './rangeEntries'
import {
  chartStackFor,
  callContribution,
  createMttStackAssignments,
  isUnsupportedMultiwaySpot,
  nextMttActorIndex,
  scenarioFor,
  startMttHand,
  replayRecordedMttBotAction,
  rewindMttHandBeforeRecordedActions,
  generateInteractiveMttHand,
  getMttHeroDecision,
  playMttHeroAction,
  playMttBotAction,
  stackProfile,
  type MttRangeSets,
  type MttHandState,
} from './mttHandSim'
import { positionsFor } from './positions'
import { chooseMttAction } from './mttRanges'

describe('MTT live call contribution', () => {
  it.each([2, 2.3, 2.5])('BB calls an open to %ibb for exactly the live difference, regardless of dead ante', (raiseTo) => {
    const deadAnte = 1
    const bbCommittedBefore = 1 + deadAnte
    const bbLiveBefore = 1
    const topUp = callContribution(raiseTo, bbLiveBefore, 100 - bbCommittedBefore)
    expect(topUp).toBeCloseTo(raiseTo - 1)
    expect(bbCommittedBefore + topUp).toBeCloseTo(raiseTo + deadAnte)
    expect(bbLiveBefore + topUp).toBeCloseTo(raiseTo)
  })

  it('matches from SB and works without antes', () => {
    expect(callContribution(2, 0.5, 99.5)).toBe(1.5)
    expect(callContribution(2.3, 0.5, 99.5)).toBeCloseTo(1.8)
  })

  it('caps a short-stack call at the remaining stack (all-in call)', () => {
    expect(callContribution(2.5, 1, 0.75)).toBe(0.75)
  })
})

describe('MTT stack profiles', () => {
  it('creates the correct stack profile for 6 players', () => {
    expect(stackProfile(6)).toEqual([100, 100, 40, 40, 20, 20])
  })

  it('creates the correct stack profile for 8 players', () => {
    expect(stackProfile(8)).toEqual([100, 100, 40, 40, 40, 40, 20, 20])
  })

  it('creates the correct stack profile for 9 players', () => {
    expect(stackProfile(9)).toEqual([100, 100, 40, 40, 40, 40, 40, 20, 20])
  })
})

describe('MTT stack assignments', () => {
  it('assigns a stack to every position', () => {
    const result = createMttStackAssignments(6, () => 0.5)

    expect(result).toHaveLength(6)
    expect(result.every((seat) => seat.stack > 0)).toBe(true)
  })

  it('preserves the correct number of each stack', () => {
    const expected = {
      6: [100, 100, 40, 40, 20, 20],
      8: [100, 100, 40, 40, 40, 40, 20, 20],
      9: [100, 100, 40, 40, 40, 40, 40, 20, 20],
    }

    for (const players of [6, 8, 9] as const) {
      const result = createMttStackAssignments(players, () => 0.5)

      expect(result.map((seat) => seat.stack).sort((a, b) => b - a))
        .toEqual(expected[players])
    }
  })

  it('assigns every position only once', () => {
    for (const players of [6, 8, 9] as const) {
      const result = createMttStackAssignments(players, () => 0.5)
      const positions = result.map((seat) => seat.position)

      expect(new Set(positions).size).toBe(players)
    }
  })

  it('accepts explicit stack profiles for offline hand generation', () => {
    const result = createMttStackAssignments(6, () => 0.5, [5, 5, 10, 10, 20, 20])

    expect(result.map((seat) => seat.stack).sort((a, b) => a - b))
      .toEqual([5, 5, 10, 10, 20, 20])
  })

  it('rejects an invalid explicit stack profile', () => {
    expect(() => createMttStackAssignments(6, Math.random, [5, 5]))
      .toThrow('Expected 6 positive finite stack values.')
  })
})

describe('MTT chart stack selection', () => {
  it.each([
    [5, 5],
    [9, 5],
    [10, 10],
    [19, 10],
    [20, 20],
    [39, 20],
    [40, 40],
    [99, 40],
    [100, 100],
  ])('selects chart stack %i for effective stack %i', (effective, expected) => {
    expect(chartStackFor(effective)).toBe(expected)
  })

  it('uses the 5bb chart below 5bb', () => {
    expect(chartStackFor(3)).toBe(5)
  })
})

function createActionOrderState(
  players: 6 | 8 | 9,
): MttHandState {
  const positions = positionsFor(players)

  return {
    seats: positions.map((position) => ({
      position,
      cards: [] as unknown as MttHandState['seats'][number]['cards'],
      hand: 'AA',
      startingStack: 100,
      remainingStack: 100,
      committed: 0,
      streetCommitted: 0,
      folded: false,
      enteredPot: false,
      allIn: false,
    })),
    hero: positions[0],
    toAct: 0,
    raises: 0,
    acted: [],
    pot: 0,
    ended: false,
    validFlop: false,
    actionHistory: [],
  }
}

describe('MTT preflop action order', () => {
  it.each([6, 8, 9] as const)(
    'starts with the first position and follows table order for %i players',
    (players) => {
      const state = createActionOrderState(players)
      const positions = positionsFor(players)

      for (let index = 0; index < positions.length; index++) {
        state.toAct = index
        state.acted = positions.slice(0, index)

        const nextIndex = nextMttActorIndex(state)

        expect(nextIndex).toBe(index)
        expect(state.seats[nextIndex].position).toBe(positions[index])
      }
    },
  )

  it('skips folded and all-in players', () => {
    const state = createActionOrderState(6)

    state.seats[0].folded = true
    state.seats[1].allIn = true
    state.toAct = 0

    expect(nextMttActorIndex(state)).toBe(2)
  })

  it('returns -1 when every player has acted', () => {
    const state = createActionOrderState(6)

    state.acted = state.seats.map((seat) => seat.position)

    expect(nextMttActorIndex(state)).toBe(-1)
  })

  it('returns a player who owes chips after a raise', () => {
    const state = createActionOrderState(6)

    state.acted = state.seats.map((seat) => seat.position)
    state.seats[2].streetCommitted = 5
    state.toAct = 2

    expect(nextMttActorIndex(state)).toBe(3)
  })
})




describe('MTT scenario selection', () => {
  const [opener, threeBettor, thirdPlayer] = positionsFor(6)

  it('selects open when nobody has raised', () => {
    const state = createActionOrderState(6)

    expect(scenarioFor(state, opener)).toEqual({
      scenario: 'open',
    })
  })

  it('selects vs-raise after an open', () => {
    const state = createActionOrderState(6)

    state.raises = 1
    state.aggressor = opener

    expect(scenarioFor(state, threeBettor)).toEqual({
      scenario: 'vs-raise',
      villain: opener,
    })
  })

  it('allows only the original opener to use vs-3bet', () => {
    const state = createActionOrderState(6)

    state.raises = 2
    state.opener = opener
    state.aggressor = threeBettor

    expect(scenarioFor(state, opener)).toEqual({
      scenario: 'vs-3bet',
      villain: threeBettor,
    })

    expect(scenarioFor(state, thirdPlayer)).toBeNull()
  })

  it('allows the previous aggressor to use vs-4bet', () => {
    const state = createActionOrderState(6)

    state.raises = 3
    state.responder = threeBettor
    state.aggressor = opener

    expect(scenarioFor(state, threeBettor)).toEqual({
      scenario: 'vs-4bet',
      villain: opener,
    })

    expect(scenarioFor(state, thirdPlayer)).toBeNull()
  })

  it('allows the previous aggressor to use vs-5bet', () => {
    const state = createActionOrderState(6)

    state.raises = 4
    state.responder = opener
    state.aggressor = threeBettor

    expect(scenarioFor(state, opener)).toEqual({
      scenario: 'vs-5bet',
      villain: threeBettor,
    })

    expect(scenarioFor(state, thirdPlayer)).toBeNull()
  })

  it('rejects a scenario when the aggressor is unknown', () => {
    const state = createActionOrderState(6)

    state.raises = 1

    expect(scenarioFor(state, opener)).toBeNull()
  })

  it('rejects unsupported raise sequences', () => {
    const state = createActionOrderState(6)

    state.raises = 5
    state.aggressor = opener

    expect(scenarioFor(state, threeBettor)).toBeNull()
  })
})

describe('MTT multiway protection', () => {
  it('allows heads-up when one player has entered and another is deciding', () => {
    const state = createActionOrderState(6)
    state.seats[0].enteredPot = true

    expect(
      isUnsupportedMultiwaySpot(state, state.seats[1].position),
    ).toBe(false)
  })

  it('rejects a decision that would create a three-way pot', () => {
    const state = createActionOrderState(6)
    state.seats[0].enteredPot = true
    state.seats[1].enteredPot = true

    expect(
      isUnsupportedMultiwaySpot(state, state.seats[2].position),
    ).toBe(true)
  })

  it('allows an existing participant to act in a heads-up pot', () => {
    const state = createActionOrderState(6)
    state.seats[0].enteredPot = true
    state.seats[1].enteredPot = true

    expect(
      isUnsupportedMultiwaySpot(state, state.seats[0].position),
    ).toBe(false)
  })

  it('does not count a folded participant', () => {
    const state = createActionOrderState(6)
    state.seats[0].enteredPot = true
    state.seats[0].folded = true
    state.seats[1].enteredPot = true

    expect(
      isUnsupportedMultiwaySpot(state, state.seats[2].position),
    ).toBe(false)
  })

  it('keeps legal hero actions available in a multiway state without grading them', () => {
    const state = createActionOrderState(6)
    state.seats[0].enteredPot = true
    state.seats[1].enteredPot = true
    state.toAct = 2
    state.hero = state.seats[2].position
    const decision = getMttHeroDecision(state, { players: 6, rangeType: 'pto' }, {})

    expect(decision?.strategyAvailable).toBe(false)
    expect(decision?.weights).toEqual({ raise: 0.16, call: 0.84, fold: 0 })
    expect(decision?.entry.note).toContain('no verified multiway strategy chart')
  })

  it('lets Hero continue a multiway hand instead of dead-ending before the action', () => {
    const state = createActionOrderState(6)
    state.seats[0].enteredPot = true
    state.seats[1].enteredPot = true
    state.hero = state.seats[2].position
    state.toAct = 2

    const next = playMttHeroAction(state, { players: 6, rangeType: 'pto' }, {}, 'call', () => 0.5)
    const heroAction = next.actionHistory.find((item) => item.position === state.hero)
    expect(heroAction?.grade).toBeNull()
    expect(heroAction?.strategy_frequency).toBeUndefined()
  })

  it('keeps legal bot actions alive for the interactive multiway table', () => {
    const state = createActionOrderState(6)
    state.seats[0].enteredPot = true
    state.seats[1].enteredPot = true
    state.hero = state.seats[0].position
    state.toAct = 2

    const next = playMttBotAction(
      state,
      { players: 6, rangeType: 'pto', allowMultiway: true },
      {},
      () => 0.5,
    )

    expect(next.endReason).not.toBe('unsupported-range')
    expect(next.actionHistory).toHaveLength(1)
    expect(next.actionHistory[0]?.strategy_frequency).toBeUndefined()
  })
})


function seededRng(seed: number): Rng {
  let state = seed >>> 0

  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 0x100000000
  }
}

function loadRealMttGtoRanges(): MttRangeSets {
  const stacks = [5, 10, 20, 40, 100] as const

  return Object.fromEntries(
    stacks.map((stack) => {
      const file = path.resolve(
        process.cwd(),
        'public',
        'ranges',
        `MTT_${stack}_GTO.json`,
      )

      return [
        stack,
        parseRangeEntries(readFileSync(file, 'utf8')),
      ]
    }),
  ) as MttRangeSets
}

describe('MTT simulation with real GTO ranges', () => {
  const rangeSets = loadRealMttGtoRanges()

  it('loads all five real GTO range files', () => {
    for (const stack of [5, 10, 20, 40, 100] as const) {
      expect(rangeSets[stack]).toBeDefined()
      expect(rangeSets[stack]!.length).toBeGreaterThan(0)

      for (const entry of rangeSets[stack]!) {
        expect(entry.formats).toContain('mtt')
        expect(entry.rangeTypes).toContain('gto')
        expect(entry.stacks).toContain(stack)
      }
    }
  })

  it('completes 10000 deterministic full preflop trajectories without invalid cards or stacks', { timeout: 120000 }, () => {
    let completed = 0
    let unsupported = 0
    for (let index = 0; index < 10000; index++) {
      const rng = seededRng(0x51a7 + index)
      const setup = { players: (index % 2 ? 6 : 8) as 6 | 8, rangeType: 'gto' as const, seat: positionsFor(index % 2 ? 6 : 8)[0] }
      let state = generateInteractiveMttHand(setup, rangeSets, rng, 1000).hand
      const cards = state.seats.flatMap((seat) => seat.cards)
      expect(new Set(cards).size).toBe(cards.length)
      let guard = 0
      while (!state.ended && guard++ < 200) {
        if (state.toAct !== null && state.seats[state.toAct]?.position === state.hero) {
          const decision = getMttHeroDecision(state, setup, rangeSets)
          if (!decision) break
          state = playMttHeroAction(state, setup, rangeSets, chooseMttAction(decision.weights, rng), rng)
        } else {
          state = playMttBotAction(state, setup, rangeSets, rng)
        }
        expect(state.seats.every((seat) => seat.remainingStack >= 0 && seat.committed >= 0)).toBe(true)
      }
      expect(guard).toBeLessThan(200)
      if (state.ended) completed++
      if (state.endReason === 'unsupported-range') unsupported++
    }
    expect(completed).toBe(10000)
    expect(unsupported).toBeLessThan(10000)
  })

  it.each([6, 8, 9] as const)(
    'generates only heads-up accepted hands on a %i-player table',
    (players) => {
      let accepted = 0
      let multiwayRejected = 0

      for (let seed = 1; seed <= 300; seed++) {
        const hand = startMttHand(
          { players, rangeType: 'gto' },
          seededRng(seed),
          rangeSets,
        )

        const active = hand.seats.filter(
          (seat) => !seat.folded,
        )

        const participants = hand.seats.filter(
          (seat) => seat.enteredPot && !seat.folded,
        )

        if (
          hand.unsupportedReason?.includes(
            'third active participant',
          )
        ) {
          multiwayRejected++

          expect(hand.validFlop).toBe(false)
          expect(participants.length).toBeLessThanOrEqual(2)
        }

        if (hand.validFlop) {
          accepted++

          expect(active).toHaveLength(2)
          expect(participants).toHaveLength(2)
        }
      }

      expect(
        accepted,
        `No accepted heads-up hands for ${players} players`,
      ).toBeGreaterThan(0)

      expect(
        multiwayRejected,
        `No multiway rejections observed for ${players} players`,
      ).toBeGreaterThan(0)
    },
  )

  it('completes 1000 interactive legal multiway trajectories', { timeout: 120000 }, () => {
    let completed = 0
    let multiway = 0

    for (let seed = 1; seed <= 1000; seed++) {
      const rng = seededRng(0x8a11 + seed)
      const setup = {
        players: 6 as const,
        rangeType: 'gto' as const,
        allowMultiway: true,
        seat: positionsFor(6)[0],
      }
      let state = generateInteractiveMttHand(setup, rangeSets, rng, 1000).hand
      let guard = 0
      while (!state.ended && guard++ < 200) {
        if (state.toAct !== null && state.seats[state.toAct]?.position === state.hero) {
          const decision = getMttHeroDecision(state, setup, rangeSets)
          expect(decision).not.toBeNull()
          state = playMttHeroAction(state, setup, rangeSets, chooseMttAction(decision!.weights, rng), rng)
        } else {
          state = playMttBotAction(state, setup, rangeSets, rng)
        }
        if (state.seats.filter((seat) => seat.enteredPot && !seat.folded).length > 2) multiway++
        expect(state.seats.every((seat) => seat.remainingStack >= 0 && seat.committed >= 0)).toBe(true)
      }
      expect(guard).toBeLessThan(200)
      expect(state.ended).toBe(true)
      completed++
    }

    expect(completed).toBe(1000)
    expect(multiway).toBeGreaterThan(0)
  })

  it('keeps exploratory multiway raise branches legal without grading them', () => {
    const setup = { allowMultiway: true, players: 6 as const, rangeType: 'gto' as const, seat: positionsFor(6)[0] }
    const ranges = loadRealMttGtoRanges()
    let sawMultiwayRaise = false
    for (let seed = 1; seed <= 40 && !sawMultiwayRaise; seed += 1) {
      let state = generateInteractiveMttHand(setup, ranges, seededRng(seed), 1000).hand
      for (let step = 0; step < 120 && !state.ended; step += 1) {
        const before = state.actionHistory.length
        if (state.toAct !== null && state.seats[state.toAct]?.position === state.hero) {
          const decision = getMttHeroDecision(state, setup, ranges)
          state = decision ? playMttHeroAction(state, setup, ranges, chooseMttAction(decision.weights, seededRng(seed + step)), seededRng(seed + step)) : state
        } else {
          state = playMttBotAction(state, setup, ranges, seededRng(seed + step))
        }
        const action = state.actionHistory[before]?.action
        const entered = state.seats.filter((seat) => seat.enteredPot && !seat.folded).length
        if (entered >= 3 && action === 'raise') { sawMultiwayRaise = true; break }
      }
    }
    expect(sawMultiwayRaise).toBe(true)
  })
})

// Interactive MTT tests
describe('interactive MTT trainer', () => {
  it('stops at Hero and returns a real GTO decision', async () => {
    const sim = await import('./mttHandSim')
    const rangeSets = loadRealMttGtoRanges()

    const setup = {
      players: 6 as const,
      rangeType: 'gto' as const,
      seat: positionsFor(6)[0],
    }

    const result = sim.generateInteractiveMttHand(
      setup,
      rangeSets,
      seededRng(123),
      1000,
    )

    expect(result.hand.ended).toBe(false)
    expect(result.hand.toAct).not.toBeNull()
    expect(result.hand.seats[result.hand.toAct!].position)
      .toBe(result.hand.hero)

    const decision = sim.getMttHeroDecision(
      result.hand,
      setup,
      rangeSets,
    )

    expect(decision).not.toBeNull()
    expect(decision!.entry).toBeDefined()
    expect(result.stats.accepted).toBe(1)
  })

  it('plays one bot action per call', async () => {
    const sim = await import('./mttHandSim')
    const rangeSets = loadRealMttGtoRanges()
    const setup = { players: 6 as const, rangeType: 'gto' as const, seat: positionsFor(6)[0] }
    const hand = sim.generateInteractiveMttHand(setup, rangeSets, seededRng(123), 1000).hand
    const actorIndex = hand.toAct!
    const botState = { ...hand, hero: positionsFor(6)[1] }
    const next = sim.playMttBotAction(botState, setup, rangeSets, seededRng(456))
    expect(next.ended || next.toAct !== actorIndex).toBe(true)
  })

  it('applies a legal custom preflop raise target without inventing strategy data', async () => {
    const sim = await import('./mttHandSim')
    const rangeSets = loadRealMttGtoRanges()
    const setup = { players: 6 as const, rangeType: 'gto' as const, seat: positionsFor(6)[0] }
    const hand = sim.generateInteractiveMttHand(setup, rangeSets, seededRng(321), 1000).hand
    const hero = hand.seats.find((seat) => seat.position === hand.hero)!
    const target = Math.max(2, Math.max(...hand.seats.map((seat) => seat.streetCommitted)) + 1)
    const next = sim.applyMttHeroActionStep(hand, setup, rangeSets, 'raise', null, target)
    expect(next.actionHistory.find((item) => item.position === hand.hero)?.amount).toBeGreaterThan(0)
    expect(next.seats.find((seat) => seat.position === hand.hero)!.streetCommitted).toBe(target)
    expect(hero.remainingStack).toBeGreaterThan(0)
  })

  it('rejects a custom preflop target below the minimum raise', async () => {
    const sim = await import('./mttHandSim')
    const rangeSets = loadRealMttGtoRanges()
    const setup = { players: 6 as const, rangeType: 'gto' as const, seat: positionsFor(6)[0] }
    const hand = sim.generateInteractiveMttHand(setup, rangeSets, seededRng(654), 1000).hand
    const liveBet = Math.max(...hand.seats.map((seat) => seat.streetCommitted))
    const next = sim.applyMttHeroActionStep(hand, setup, rangeSets, 'raise', null, liveBet + 0.1)
    expect(next.endReason).toBe('unsupported-action')
    expect(next.seats.find((seat) => seat.position === hand.hero)!.remainingStack)
      .toBe(hand.seats.find((seat) => seat.position === hand.hero)!.remainingStack)
  })

  it('does not act when it is Hero turn', async () => {
    const sim = await import('./mttHandSim')
    const rangeSets = loadRealMttGtoRanges()
    const setup = { players: 6 as const, rangeType: 'gto' as const, seat: positionsFor(6)[0] }
    const hand = sim.generateInteractiveMttHand(setup, rangeSets, seededRng(123), 1000).hand
    expect(sim.playMttBotAction(hand, setup, rangeSets, seededRng(456))).toEqual(hand)
  })
  it('ends immediately after Hero folds and never gives another bot a turn', async () => {
    const sim = await import('./mttHandSim')
    const rangeSets = loadRealMttGtoRanges()

    const setup = {
      players: 6 as const,
      rangeType: 'gto' as const,
      seat: positionsFor(6)[0],
    }

    const hand = sim.generateInteractiveMttHand(
      setup,
      rangeSets,
      seededRng(789),
      1000,
    ).hand

    const next = sim.playMttHeroAction(
      hand,
      setup,
      rangeSets,
      'fold',
      seededRng(987),
    )

    const heroAfter = next.seats.find(
      (seat) => seat.position === hand.hero,
    )!

    expect(heroAfter.folded).toBe(true)
    expect(next).toMatchObject({ ended: true, toAct: null, endReason: 'hero-fold', validFlop: false })
    expect(next.actionHistory.at(-1)).toMatchObject({ position: hand.hero, action: 'fold' })
    expect(sim.playMttBotAction(next, setup, rangeSets, seededRng(456))).toBe(next)
  })

  it('replays a recorded bot action once without resampling its strategy', () => {
    const ranges = loadRealMttGtoRanges()
    const setup = { players: 6 as const, rangeType: 'gto' as const, seat: positionsFor(6)[0] }
    const hand = generateInteractiveMttHand(setup, ranges, seededRng(12), 1000).hand
    const bot = hand.seats.find((seat) => seat.position !== hand.hero && !seat.folded)!
    const record = { position: bot.position, action: 'fold' as const, label: 'Fold', amount: 0,
      stack_before: bot.remainingStack, stack_after: bot.remainingStack, scenario: 'open' as const,
      effective_stack: 20 as const, weights: { raise: 0, call: 0, fold: 1 }, grade: null }
    const next = replayRecordedMttBotAction(hand, record)
    expect(next.seats.find((seat) => seat.position === bot.position)?.folded).toBe(true)
    expect(next.actionHistory.at(-1)).toEqual(record)
    expect(hand.seats.find((seat) => seat.position === bot.position)?.folded).toBe(false)
  })

  it('replays initial Full Hands bot actions in recorded order without changing cards or the final pot', () => {
    const script = JSON.parse(readFileSync(path.join(process.cwd(), 'public/mtt-full-hands/mtt-20-6-hj-46eedbc16033748f.json'), 'utf8'))
    const target = script.preflop.decisions[0].state as MttHandState
    let state = rewindMttHandBeforeRecordedActions(target)
    expect(state.actionHistory).toHaveLength(0)
    for (const [index, action] of target.actionHistory.entries()) {
      state = replayRecordedMttBotAction(state, action, target.actionHistory[index + 1]?.position)
    }
    expect(state.actionHistory.map((action) => action.position)).toEqual(target.actionHistory.map((action) => action.position))
    expect(state.pot).toBeCloseTo(target.pot)
    expect(state.seats.map((seat) => [seat.position, seat.committed, seat.remainingStack, seat.folded, seat.hand]))
      .toEqual(target.seats.map((seat) => [seat.position, seat.committed, seat.remainingStack, seat.folded, seat.hand]))
  })

  it('preserves the original automatic simulator', () => {
    const hand = startMttHand(
      {
        players: 6,
        rangeType: 'gto',
        seat: positionsFor(6)[0],
      },
      seededRng(321),
      loadRealMttGtoRanges(),
    )

    expect(hand.ended || hand.validFlop ||
      hand.unsupportedReason !== undefined).toBe(true)
  })
})
