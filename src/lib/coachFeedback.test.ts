import { describe, expect, it } from 'vitest'
import { coachFeedback, terminalCoachFeedback } from './coachFeedback'

describe('coach feedback copy', () => {
  it('varies factual comments and names the chart action only for absent lines', () => {
    expect(coachFeedback('correct', 'en', 'Raise', 0)).not.toBe(coachFeedback('correct', 'en', 'Raise', 1))
    expect(coachFeedback('partial', 'ua', 'Кол', 0)).toContain('рідше')
    expect(coachFeedback('wrong', 'en', 'Call', 0)).toContain('Call')
  })
})

describe('terminal EV coach feedback', () => {
  const decision = { action: 'fold' as const, selectedEvBb: 0, bestEvBb: 3, gapBb: 3, errorBoundBb: .001, uncertain: false, source: 'terminal-all-in-equity' }
  it('uses supplied numeric EV and provenance in both locales', () => {
    expect(terminalCoachFeedback(decision, 'en')).toContain('0.000 BB')
    expect(terminalCoachFeedback(decision, 'en')).toContain('3.000 BB')
    expect(terminalCoachFeedback(decision, 'ua')).toContain('terminal-all-in-equity')
  })
  it('does not make a categorical claim when the error bound overlaps', () => {
    const close = { ...decision, gapBb: .001, errorBoundBb: .001, uncertain: true }
    expect(terminalCoachFeedback(close, 'en')).toContain('no categorical mistake')
    expect(terminalCoachFeedback(close, 'ua')).toContain('категоричного висновку немає')
  })
})
