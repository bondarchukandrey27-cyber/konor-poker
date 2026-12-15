import { expect, it } from 'vitest'
import { evReadyPreflopSituations, validatePreflopEvProvenance, type PreflopTrainingPack } from './preflopTrainingLibrary'

const row = (status: 'exact' | 'approximate' | 'unavailable', source?: string) => ({
  id: status + (source ?? ''), chartId: 'chart', nodeKey: 'node', hand: 'AKs', stack: 20,
  players: 6, hero: 'BTN', scenario: 'open',
  actionWeights: { raise: 1, call: 0, fold: 0 }, preferredAction: 'raise' as const,
  errorCategories: [], ev: { status, ...(source === undefined ? {} : { source }) },
  rangeModel: { type: 'gto' as const, adaptationReady: true as const, opponentProfiles: [] },
})

it('requires explicit provenance before a preflop row becomes EV-ready', () => {
  const pack = { version:1, source:'test', count:3, evPolicy:'exact', situations:[
    row('unavailable'), row('exact','solver'), row('approximate','model')
  ] } satisfies PreflopTrainingPack
  expect(validatePreflopEvProvenance(pack)).toEqual({ ready:2, unavailable:1 })
  expect(evReadyPreflopSituations(pack)).toHaveLength(2)
  expect(() => validatePreflopEvProvenance({ ...pack, situations:[row('exact')] })).toThrow('provenance')
})
