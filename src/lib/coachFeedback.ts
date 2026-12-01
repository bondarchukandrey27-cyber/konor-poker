import type { Grade } from './trainer'

const lines = {
  en: {
    correct: ['Strong choice. This line has meaningful support in the available strategy.', 'Well played. Your action is a substantial part of the chart here.', 'Good read. The strategy supports this action at a meaningful frequency.', 'Nice decision. This option is clearly represented in the chart.'],
    partial: ['The chart does include this line, though it appears less often.', 'This option is available in the strategy, but it is a lower-frequency line.', 'A supported alternative. The chart uses it less often in this spot.', 'This line is present, just less common in the available strategy.'],
    wrong: ['This action is not included for this hand in the available chart. The chart points to {{expected}}.', 'The saved strategy does not show this line for this hand; it shows {{expected}}.', 'This choice falls outside the available chart for the hand. The chart lists {{expected}}.'],
  },
  ua: {
    correct: ['Вдале рішення. Ця дія помітно представлена в доступній стратегії.', 'Добре зіграно. Діапазон суттєво підтримує цю лінію.', 'Гарне читання ситуації. Solver часто використовує цю дію тут.', 'Чудовий вибір: ця опція має вагому частоту в діапазоні.'],
    partial: ['Ця лінія є в діапазоні, але трапляється рідше.', 'Стратегія допускає цю дію, хоча її частота тут нижча.', 'Допустима альтернатива. У цій ситуації діапазон використовує її рідше.', 'Цей варіант присутній у Solver, але нечасто.'],
    wrong: ['Для цієї руки доступний діапазон не містить такої дії. Він показує {{expected}}.', 'Збережена стратегія не передбачає цю лінію для руки; у ній є {{expected}}.', 'Цей вибір відсутній у доступному діапазоні. Solver показує {{expected}}.'],
  },
} as const

export function coachFeedback(grade: Grade, locale: 'en' | 'ua', expected: string, turn: number): string {
  const options = lines[locale][grade]
  const line = options[Math.abs(turn) % options.length]
  return line.replace('{{expected}}', expected)
}
