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
})
