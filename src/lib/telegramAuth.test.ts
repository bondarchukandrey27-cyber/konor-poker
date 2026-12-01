import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { verifyTelegramData } from '@/lib/telegramAuth'

const BOT_TOKEN = 'telegram-auth-test-token'

function signedInitData(user: unknown, authDate = Math.floor(Date.now() / 1000)) {
  const params = new URLSearchParams({
    auth_date: String(authDate),
    query_id: 'test-query-id',
    user: JSON.stringify(user),
  })
  const checkString = [...params.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n')
  const secret = createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest()
  const hash = createHmac('sha256', secret).update(checkString).digest('hex')
  params.set('hash', hash)
  return params.toString()
}

describe('Telegram Mini App authentication', () => {
  beforeEach(() => vi.stubEnv('TELEGRAM_BOT_TOKEN', BOT_TOKEN))
  afterEach(() => vi.unstubAllEnvs())

  it('accepts a correctly signed user and returns only Telegram identity data', () => {
    const data = signedInitData({ id: 123456, first_name: 'Ari', username: 'ari' })
    expect(verifyTelegramData(data)).toEqual({ id: 123456, first_name: 'Ari', username: 'ari' })
  })

  it('rejects changed user data even when a client supplies a Telegram ID', () => {
    const data = signedInitData({ id: 123456, first_name: 'Ari' }).replace('123456', '999999')
    expect(verifyTelegramData(data)).toBeNull()
  })

  it('rejects stale and future authentication timestamps', () => {
    const user = { id: 123456, first_name: 'Ari' }
    expect(verifyTelegramData(signedInitData(user, Math.floor(Date.now() / 1000) - 86401))).toBeNull()
    expect(verifyTelegramData(signedInitData(user, Math.floor(Date.now() / 1000) + 61))).toBeNull()
  })

  it('rejects missing, malformed, or unsafe Telegram identities', () => {
    expect(verifyTelegramData('')).toBeNull()
    expect(verifyTelegramData(signedInitData({ id: -1 }))).toBeNull()
    expect(verifyTelegramData(signedInitData({ id: Number.MAX_SAFE_INTEGER + 1 }))).toBeNull()
  })
})
