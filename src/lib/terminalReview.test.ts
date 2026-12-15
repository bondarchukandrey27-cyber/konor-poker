import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { terminalReview } from './terminalReview'
import type { TerminalRow } from './syntheticPushFold'

const rows: TerminalRow[] = JSON.parse(readFileSync('public/terminal-bb-v2.json', 'utf8')).rows

it('explains both choices in both languages throughout the verified library', () => {
  for (const row of rows) {
    const best = row.callEv > 0 ? 'call' : 'fold'
    const other = best === 'call' ? 'fold' : 'call'
    expect(terminalReview(row, best, true)).toContain('Your choice leads')
    expect(terminalReview(row, best, false)).toContain('Твоя дія')
    expect(terminalReview(row, other, true)).toContain(best === 'call' ? 'Call has' : 'Fold has')
    expect(terminalReview(row, other, false)).toContain(best === 'call' ? 'Кол має' : 'Фолд має')
  }
})

it('withholds a ranking at break-even and rejects inconsistent payouts', () => {
  const row = rows[0]
  expect(terminalReview({ ...row, equity: row.call / row.finalPot, callEv: 0 }, 'call', true)).toContain('within rounding')
  expect(() => terminalReview({ ...row, finalPot: row.call + 1.5 }, 'call', true)).toThrow()
})
