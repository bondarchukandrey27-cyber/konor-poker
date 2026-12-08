import { describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { POST } from './route'
import { fallback } from '@/lib/konorFallback'
describe('KONOR Groq route safety', () => {
  it('requires Telegram authentication before reading context', async () => { const response = await POST(new NextRequest('http://localhost/api/konor/coach', { method: 'POST', body: JSON.stringify({ question: 'x', context: { ev: 99 } }) })); expect(response.status).toBe(401) })
  it('keeps algorithmic fallback concrete and localized', () => {
    const answer = fallback('What should I train next?', { language: 'ua', street: 'turn', position: 'BB', scenario: 'vs-raise', action: 'call', errors: ['under-aggression'], evConfidence: 'unavailable' })
    expect(answer).toContain('turn')
    expect(answer).toContain('BB')
    expect(answer).toContain('under-aggression')
    expect(answer).toContain('EV')
    expect(fallback('What should I train next?', { language: 'en', street: 'river', position: 'BTN', action: 'fold' })).toContain('river')
  })
  it('uses factual board and price context without inventing EV', () => {
    const answer = fallback('Why is this a mistake?', { language: 'en', street: 'turn', board: ['As', '7d', '2c', 'Jh'], pot: 8, callAmount: 2, evConfidence: 'unavailable' })
    expect(answer).toContain('Board: As 7d 2c Jh')
    expect(answer).toContain('Texture:')
    expect(answer).toContain('dry')
    expect(answer).toContain('20.0% equity')
    expect(answer).toContain('Exact EV is unavailable')
  })
  it('renders serialized hero cards instead of object placeholders', () => {
    const answer = fallback('Why is this a mistake?', { language: 'en', street: 'flop', cards: ['Ah', 'Jh'], board: ['7c', 'Ad', '2s'] })
    expect(answer).toContain('Hero cards: Ah Jh')
    expect(answer).not.toContain('[object Object]')
  })
})
