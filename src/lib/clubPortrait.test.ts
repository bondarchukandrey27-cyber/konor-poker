import { describe, it, expect } from 'vitest'
import { CLUB_NAMES, clubPortraitSvg, clubPortraitUri } from './clubPortrait'
import { createOpponentPool } from './intelligentOpponents'

describe('club character art', () => {
  it('covers the complete stable opponent roster plus hero and KONOR', () => {
    expect(createOpponentPool().every(p => CLUB_NAMES.includes(p.nickname as typeof CLUB_NAMES[number]))).toBe(true)
    expect(CLUB_NAMES).toHaveLength(32)
    expect(new Set(CLUB_NAMES.map(n => clubPortraitSvg(n))).size).toBe(32)
  })
  it('keeps identity stable and changes visible expressions', () => {
    expect(clubPortraitUri('Atlas')).toBe(clubPortraitUri('Atlas'))
    expect(clubPortraitUri('KONOR','happy')).not.toBe(clubPortraitUri('KONOR','disappointed'))
    expect(clubPortraitUri('Hero')).toMatch(/^data:image\/svg\+xml,/)
  })
  it('does not embed arbitrary name markup', () => {
    expect(clubPortraitSvg('<script>')).not.toContain('<script>')
  })
})
