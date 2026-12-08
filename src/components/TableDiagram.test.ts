import { describe, expect, it } from 'vitest'
import { avatarReactionForAction } from './TableDiagram'

describe('table avatar reactions', () => {
  it('maps visible action labels to stable reactions without hidden-card data', () => {
    expect(avatarReactionForAction({ label: 'Fold' })).toBe('folded')
    expect(avatarReactionForAction({ label: 'Raise 6 BB' })).toBe('aggressive')
    expect(avatarReactionForAction({ label: 'All-in' })).toBe('allin')
    expect(avatarReactionForAction({ label: 'Олл-ін' })).toBe('allin')
  })

  it('prioritizes terminal outcome and then acting state', () => {
    expect(avatarReactionForAction({ winner: true, label: 'Fold' })).toBe('proud')
    expect(avatarReactionForAction({ acting: true })).toBe('focused')
    expect(avatarReactionForAction({})).toBe('calm')
  })
})
