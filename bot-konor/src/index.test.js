import { describe, expect, it } from 'vitest'
import { responseFor } from './index.js'
const env = { MINI_APP_URL: 'https://sharky-mini-app.bondarchukandrey27.workers.dev/play?v=9fe09a7' }
describe('Konor Telegram bot responses', () => {
  it('builds Ukrainian start menu with Mini App button', () => { const result = responseFor('start', env); expect(result.text).toContain('Вітаємо'); expect(result.reply_markup.inline_keyboard.flat().map((item) => item.text)).toContain('🃏 Відкрити Konor') })
  it('never invents a news link', () => { const result = responseFor('news', env); expect(result.text).toContain('ще не підключено'); expect(JSON.stringify(result)).not.toContain('t.me') })
  it('uses the configured Mini App URL for /app', () => { expect(responseFor('app', env).reply_markup.inline_keyboard[0][0].web_app.url).toBe(env.MINI_APP_URL) })
})
