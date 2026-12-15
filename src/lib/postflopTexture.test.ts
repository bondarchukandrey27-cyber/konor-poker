import { describe, expect, it } from 'vitest'
import { classifyPostflopTexture } from './postflopTexture'

describe('postflop texture classification', () => {
  it('marks an unpaired rainbow board as dry', () => {
    expect(classifyPostflopTexture(['As', '7d', '2c'])).toEqual(['dry'])
  })
  it('marks a three-card suit board as monotone and dynamic', () => {
    expect(classifyPostflopTexture(['As', '7s', '2s'])).toEqual(['monotone', 'dynamic'])
  })
  it('marks two cards of one suit as a flush draw', () => {
    expect(classifyPostflopTexture(['As', '7s', '2d'])).toEqual(['flush-draw', 'dynamic'])
    expect(classifyPostflopTexture(['As', '7s', '2d', 'Qc'])).toEqual(['flush-draw', 'dynamic'])
  })
  it('keeps paired and straight-connected properties', () => {
    expect(classifyPostflopTexture(['8h', '8c', '9d'])).toEqual(['paired'])
    expect(classifyPostflopTexture(['8h', '9c', 'Td'])).toEqual(['straight-draw', 'dynamic'])
  })
  it('recognises a gutshot structure without overstating a dry board', () => {
    expect(classifyPostflopTexture(['5h', '7c', '8d'])).toEqual(['straight-draw', 'dynamic'])
    expect(classifyPostflopTexture(['As', '8d', '2c'])).toEqual(['dry'])
  })
})
