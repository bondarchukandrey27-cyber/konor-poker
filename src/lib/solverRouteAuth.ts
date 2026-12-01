import { NextRequest, NextResponse } from 'next/server'
import { verifyTelegramData } from '@/lib/telegramAuth'

/** Protects expensive solver jobs with the same Telegram identity used by history. */
export function requireTelegramSolverUser(request: NextRequest) {
  const initData = request.headers.get('x-telegram-init-data')
  const user = initData ? verifyTelegramData(initData) : null
  if (user && Number.isSafeInteger(user.id) && user.id > 0) return null

  return NextResponse.json(
    { error: 'Open Konor Poker inside Telegram to use the MTT solver' },
    { status: 401 },
  )
}
