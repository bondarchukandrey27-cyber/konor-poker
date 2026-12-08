import { describe, expect, it } from 'vitest'
import { avatarTraitsFor } from './avatarTraits'

const names = ['Atlas','Kite','Moss','Nova','Rook','Pixel','Cedar','Vega','Bolt','Echo','Lumen','Quartz','Drift','Mango','Orbit','Pico','Sable','Tango','Wisp','Zed','Raven','Comet','Flint','Juno','Nox','Cobalt','Iris','Gizmo','Panda','Sonic']

describe('opponent avatar traits', () => {
  it('creates stable, visibly varied traits for all 30 opponents', () => {
    const first = names.map((name) => avatarTraitsFor(name))
    const second = names.map((name) => avatarTraitsFor(name))
    expect(first).toEqual(second)
    expect(new Set(first.map((traits) => JSON.stringify(traits))).size).toBeGreaterThanOrEqual(24)
    expect(new Set(first.map((traits) => traits.accessory)).size).toBeGreaterThanOrEqual(3)
    expect(new Set(first.map((traits) => traits.face)).size).toBe(3)
  })
})
