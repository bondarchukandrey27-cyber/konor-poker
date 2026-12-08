import type { Grade } from './trainer'

const lines = {
  en: {
    correct: ['The chart gives this line meaningful support in the current spot.', 'This action is a substantial part of the available strategy here.', 'The supplied strategy supports this action at a meaningful frequency.', 'This option is clearly represented in the chart for this hand.'],
    partial: ['The chart does include this line, though it appears less often.', 'This option is available in the strategy, but it is a lower-frequency line.', 'A supported alternative. The chart uses it less often in this spot.', 'This line is present, just less common in the available strategy.'],
    wrong: ['This action is not included for this hand in the available chart. The chart points to {{expected}}.', 'The saved strategy does not show this line for this hand; it shows {{expected}}.', 'This choice falls outside the available chart for the hand. The chart lists {{expected}}.'],
  },
  ua: {
    correct: ['Діапазон помітно підтримує цю лінію в поточній ситуації.', 'Ця дія займає суттєву частину доступної стратегії.', 'Наданий Solver-діапазон використовує цю дію з помітною частотою.', 'Ця опція явно представлена в чарті для цієї руки.'],
    partial: ['Ця лінія є в діапазоні, але трапляється рідше.', 'Стратегія допускає цю дію, хоча її частота тут нижча.', 'Допустима альтернатива. У цій ситуації діапазон використовує її рідше.', 'Цей варіант присутній у Solver, але нечасто.'],
    wrong: ['Для цієї руки доступний діапазон не містить такої дії. Він показує {{expected}}.', 'Збережена стратегія не передбачає цю лінію для руки; у ній є {{expected}}.', 'Цей вибір відсутній у доступному діапазоні. Solver показує {{expected}}.'],
  },
} as const

export function coachFeedback(grade: Grade, locale: 'en' | 'ua', expected: string, turn: number): string {
  const options = lines[locale][grade]
  const line = options[Math.abs(turn) % options.length]
  return line.replace('{{expected}}', expected)
}
