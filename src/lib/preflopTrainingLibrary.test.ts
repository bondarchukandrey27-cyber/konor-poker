import { describe, expect, it } from 'vitest'
import { loadPreflopTrainingPack, resetPreflopTrainingPackCache } from './preflopTrainingLibrary'

describe('preflop training pack loader', () => {
  it('validates the generated pack and reuses the request', async () => {
    const original = globalThis.fetch
    let calls = 0
    globalThis.fetch = (async () => { calls++; return new Response(JSON.stringify({ version: 1, source: 'test', count: 5000, evPolicy: 'exact-only', situations: Array.from({ length: 5000 }, (_, i) => ({ id: `s${i}` })) })) }) as typeof fetch
    resetPreflopTrainingPackCache()
    const first = loadPreflopTrainingPack()
    const second = loadPreflopTrainingPack()
    expect(await first).toBe(await second)
    expect(calls).toBe(1)
    globalThis.fetch = original
  })

  it('rejects a metadata-complete pack with insufficient scenario diversity', async () => {
    const original = globalThis.fetch
    globalThis.fetch = (async () => new Response(JSON.stringify({ version: 1, source: 'test', count: 5000, evPolicy: 'exact-only', situations: Array.from({ length: 5000 }, (_, i) => ({ id: `s${i}`, scenario: 'open', stack: 20 })) }))) as typeof fetch
    resetPreflopTrainingPackCache()
    await expect(loadPreflopTrainingPack()).rejects.toThrow('scenario diversity')
    globalThis.fetch = original
  })
})
