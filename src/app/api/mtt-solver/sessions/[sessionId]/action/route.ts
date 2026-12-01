import { NextRequest, NextResponse } from 'next/server'
import { requireTelegramSolverUser } from '@/lib/solverRouteAuth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ sessionId: string }> },
) {
  const unauthorized = requireTelegramSolverUser(request)
  if (unauthorized) return unauthorized
  const { sessionId } = await context.params
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) {
    return NextResponse.json({ error: 'Invalid solver session id' }, { status: 400 })
  }

  const token = process.env.MTT_SOLVER_SERVICE_TOKEN
  const baseUrl = process.env.MTT_SOLVER_SERVICE_URL ?? 'http://127.0.0.1:8787'
  try {
    const upstream = await fetch(`${baseUrl.replace(/\/$/, '')}/sessions/${sessionId}/action`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: await request.text(),
      cache: 'no-store',
    })
    return new NextResponse(await upstream.text(), {
      status: upstream.status,
      headers: { 'content-type': 'application/json' },
    })
  } catch {
    return NextResponse.json({ error: 'MTT solver service is unavailable.' }, { status: 503 })
  }
}
