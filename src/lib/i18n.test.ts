import { describe, expect, it } from 'vitest'
import { translate } from './i18n'

describe('English and Ukrainian localization', () => {
  it('translates navigation, history and interpolated messages consistently', () => {
    expect(translate('ua', 'ranges')).toBe('Діапазони')
    expect(translate('ua', 'Hand history')).toBe('Історія роздач')
    expect(translate('ua', 'Actions ({{count}})', { count: 3 })).toBe('Рішення (3)')
    expect(translate('ua', 'Choose the action that best matches the {{type}} chart.', { type: 'GTO' }))
      .toBe('Оберіть дію, що найкраще відповідає діапазону GTO.')
  })

  it('keeps English as the fallback for the supported English language', () => {
    expect(translate('en', 'Hand history')).toBe('Hand history')
    expect(translate('en', 'Pages')).toBe('Pages')
  })

  it('keeps opponent HUD labels language-safe in both supported languages', () => {
    expect(translate('ua', 'observations')).toBe('спостережень')
    expect(translate('en', 'observations')).toBe('observations')
    expect(translate('ua', 'Base')).toBe('Базовий')
    expect(translate('en', 'Adapted')).toBe('Adapted')
    expect(translate('ua', 'Data confidence')).toBe('Достовірність даних')
    expect(translate('en', 'Exact exported Solver node')).toBe('Exact exported Solver node')
  })

  it('localizes fallback postflop status messages', () => {
    expect(translate('ua', 'This hand is not a heads-up postflop spot with MTT ranges available.')).toContain('хедз-ап')
    expect(translate('ua', 'Building an experimental postflop strategy for this MTT hand…')).toContain('експериментальну')
    expect(translate('en', 'Building an experimental postflop strategy for this MTT hand…')).toBe('Building an experimental postflop strategy for this MTT hand…')
    expect(translate('ua', 'Precomputed MTT solver strategy')).toBe('Попередньо розрахована стратегія solver МТТ')
  })
})
