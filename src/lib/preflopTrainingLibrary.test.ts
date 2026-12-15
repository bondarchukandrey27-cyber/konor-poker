import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { evReadyPreflopSituations, loadPreflopTrainingPack, resetPreflopTrainingPackCache } from './preflopTrainingLibrary'

describe('preflop training pack loader', () => {
  it('does not treat chart-only rows as user-facing EV situations', () => {
    const pack = { version: 1, source: 'test', count: 3, evPolicy: 'explicit', situations: [
      { ev: { status: 'unavailable' } },
      { ev: { status: 'exact', source: 'solver-test' } },
      { ev: { status: 'approximate', source: 'model-test' } },
      {},
    ] } as unknown as import('./preflopTrainingLibrary').PreflopTrainingPack
    expect(evReadyPreflopSituations(pack)).toHaveLength(2)
  })

  it('validates the generated pack and reuses the request', async () => {
    const original = globalThis.fetch
    let calls = 0
    globalThis.fetch = (async () => { calls++; return new Response(JSON.stringify({ version: 1, source: 'test', count: 5000, evPolicy: 'exact-only', situations: Array.from({ length: 5000 }, (_, i) => ({ id: `s${i}`, ev: { status: 'unavailable' } })) })) }) as typeof fetch
    resetPreflopTrainingPackCache()
    const first = loadPreflopTrainingPack()
    const second = loadPreflopTrainingPack()
    expect(await first).toBe(await second)
    expect(calls).toBe(1)
    globalThis.fetch = original
  })

  it('rejects a metadata-complete pack with insufficient scenario diversity', async () => {
    const original = globalThis.fetch
    globalThis.fetch = (async () => new Response(JSON.stringify({ version: 1, source: 'test', count: 5000, evPolicy: 'exact-only', situations: Array.from({ length: 5000 }, (_, i) => ({ id: `s${i}`, scenario: 'open', stack: 20, ev: { status: 'unavailable' } })) }))) as typeof fetch
    resetPreflopTrainingPackCache()
    await expect(loadPreflopTrainingPack()).rejects.toThrow('scenario diversity')
    globalThis.fetch = original
  })

  it('production pack contains 10000 unique, diverse chart-linked situations', () => {
    const pack = JSON.parse(readFileSync(path.join(process.cwd(), 'public/mtt-preflop-v1/index.json'), 'utf8')) as {
      situations: Array<{ id: string; chartId: string; scenario: string; stack: number }>
    }
    expect(pack.situations).toHaveLength(10000)
    expect(new Set(pack.situations.map((item) => item.id)).size).toBe(10000)
    expect(new Set(pack.situations.map((item) => item.chartId)).size).toBeGreaterThan(200)
    expect(new Set(pack.situations.map((item) => item.scenario))).toEqual(new Set(['open', 'vs-raise', 'vs-3bet', 'vs-4bet']))
    expect(new Set(pack.situations.map((item) => item.stack))).toEqual(new Set([5, 10, 20, 40, 100]))
  })
})
