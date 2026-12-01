import { describe, expect, it } from 'vitest'
import { mergePersonalEvents, personalDecisionFromAction, personalEventsFromHands, readPersonalStore, selectPersonalTip, writePersonalStore, type PersonalCoachStore, type PersonalDecision } from './personalCoach'

const early = (id: string, frequency: number, action: PersonalDecision['action'] = 'raise'): PersonalDecision => ({
  id, street: 'preflop', position: 'UTG', scenario: 'open', action, frequency, exact: true,
})

describe('Personal Coach', () => {
  it('requires six comparable observations, four real leaks and a 40% rate', () => {
    const events = [early('1', 0), early('2', 0), early('3', 0), early('4', .4, 'fold'), early('5', .4, 'fold')]
    expect(selectPersonalTip({ events, total: 5 }, events[2], 'en')).toBeNull()
    const current = early('6', 0)
    expect(selectPersonalTip({ events: [...events, current], total: 6 }, current, 'en')).toMatchObject({ pattern: 'early_open', samples: 6, leaks: 4 })
  })

  it('never labels a nonzero mixed action or an approximate node as a leak', () => {
    const mixed = early('mixed', .02)
    const approximate = { ...early('approximate', 0), exact: false }
    const events = [...Array.from({ length: 5 }, (_, i) => early(String(i), 0)), mixed, approximate]
    expect(selectPersonalTip({ events, total: 7 }, mixed, 'en')).toBeNull()
    expect(selectPersonalTip({ events, total: 7 }, approximate, 'en')).toBeNull()
  })

  it('requires a supported alternative and meaningful EV loss for missed turn aggression', () => {
    const turn = (id: string, loss: number, bestAction: PersonalDecision['bestAction'] = 'bet'): PersonalDecision => ({ id, street: 'turn', position: 'BTN', action: 'check', frequency: 0, evLossBb: loss, potBb: 10, bestAction, exact: true })
    const events = [turn('1', .6), turn('2', .7), turn('3', .8), turn('4', 0), turn('5', .7, 'check'), turn('6', .7)]
    expect(selectPersonalTip({ events, total: 6 }, events[5], 'en')).toMatchObject({ pattern: 'turn_passive', leaks: 4 })
    expect(selectPersonalTip({ events, total: 6 }, events[3], 'en')).toBeNull()
  })

  it('applies global and pattern cooldowns without random comments', () => {
    const events = Array.from({ length: 7 }, (_, i) => early(String(i), 0))
    const store: PersonalCoachStore = { events, total: 7, lastTip: { pattern: 'early_open', at: 6, variant: 0 } }
    expect(selectPersonalTip(store, events[6], 'en')).toBeNull()
    store.total = 20
    expect(selectPersonalTip(store, events[6], 'ua')).toMatchObject({ variant: 1 })
  })

  it('persists only the named user’s events and merges server history without duplication', () => {
    const backing = new Map<string, string>()
    const storage = { getItem: (key: string) => backing.get(key) ?? null, setItem: (key: string, value: string) => { backing.set(key, value) } }
    const event = early('hand:0', 0)
    writePersonalStore(storage, 'telegram-1', { events: [event], total: 1 })
    expect(readPersonalStore(storage, 'telegram-1').events).toEqual([event])
    expect(readPersonalStore(storage, 'telegram-2').events).toEqual([])
    expect(mergePersonalEvents([event], [event])).toHaveLength(1)
  })

  it('derives real hero decisions from saved MTT hands and excludes ungraded actions', () => {
    const hands = [{ id: 'db-1', format: 'mtt', hero_position: 'UTG', actions: [
      { position: 'BTN', action: 'raise', scenario: 'open', grade: 'wrong', strategy_frequency: 0 },
      { position: 'UTG', action: 'raise', scenario: 'open', grade: 'wrong', strategy_frequency: 0 },
      { street: 'turn', selected: 'Check', action_kind: 'check', best_action_kind: 'bet', grade: 'wrong', ev_loss_bb: .8, decision_pot_bb: 10, strategy_frequency: 0 },
      { street: 'river', selected: 'Fold', grade: null },
    ] }]
    const events = personalEventsFromHands(hands)
    expect(events.map((event) => event.action)).toEqual(['raise', 'check'])
    expect(events[1]).toMatchObject({ street: 'turn', bestAction: 'bet', evLossBb: .8 })
    expect(personalDecisionFromAction('x', { action: 'raise', grade: null }, 'UTG')).toBeNull()
  })
})
