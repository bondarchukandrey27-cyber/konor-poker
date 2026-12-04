import { describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { POST } from './route'
describe('KONOR Groq route safety', () => {
  it('requires Telegram authentication before reading context', async () => { const response = await POST(new NextRequest('http://localhost/api/konor/coach', { method: 'POST', body: JSON.stringify({ question: 'x', context: { ev: 99 } }) })); expect(response.status).toBe(401) })
})
