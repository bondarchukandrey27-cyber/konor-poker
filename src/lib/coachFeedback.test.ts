import { describe, expect, it } from 'vitest'
import { coachFeedback } from './coachFeedback'

describe('coach feedback copy', () => {
  it('varies factual comments and names the chart action only for absent lines', () => {
    expect(coachFeedback('correct', 'en', 'Raise', 0)).not.toBe(coachFeedback('correct', 'en', 'Raise', 1))
    expect(coachFeedback('partial', 'ua', 'Кол', 0)).toContain('рідше')
    expect(coachFeedback('wrong', 'en', 'Call', 0)).toContain('Call')
  })
})
