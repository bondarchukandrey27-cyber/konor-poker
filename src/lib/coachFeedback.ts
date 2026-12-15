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

export interface TerminalCoachDecision {
  action: 'call' | 'fold'
  selectedEvBb: number
  bestEvBb: number
  gapBb: number
  errorBoundBb: number
  uncertain: boolean
  source: string
}

/** Localized, provenance-first explanation for an exact terminal decision.
 * Numbers are supplied by the math engine; this function never invents them. */
export function terminalCoachFeedback(decision: TerminalCoachDecision, locale: 'en' | 'ua'): string {
  const fmt = (value: number) => `${value.toFixed(3)} BB`
  if (decision.uncertain) {
    return locale === 'ua'
      ? `Рішення близьке: ${decision.action === 'call' ? 'колл' : 'фолд'} має ${fmt(decision.selectedEvBb)}, найкраща альтернатива — ${fmt(decision.bestEvBb)}. Похибка до ${fmt(decision.errorBoundBb)}; категоричного висновку немає.`
      : `This is close: ${decision.action} has ${fmt(decision.selectedEvBb)}, while the best alternative is ${fmt(decision.bestEvBb)}. Error is up to ${fmt(decision.errorBoundBb)}, so there is no categorical mistake.`
  }
  if (decision.gapBb <= 0) {
    return locale === 'ua'
      ? `Це найкраща доступна дія: ${decision.action === 'call' ? 'колл' : 'фолд'} з EV ${fmt(decision.selectedEvBb)}. Розрахунок: ${decision.source}.`
      : `This is the best available action: ${decision.action} with EV ${fmt(decision.selectedEvBb)}. Calculation: ${decision.source}.`
  }
  return locale === 'ua'
    ? `Вибір ${decision.action === 'call' ? 'колла' : 'фолда'} дає ${fmt(decision.selectedEvBb)} проти ${fmt(decision.bestEvBb)} у найкращої альтернативи: різниця ${fmt(decision.gapBb)}. Розрахунок: ${decision.source}.`
    : `Choosing ${decision.action} gives ${fmt(decision.selectedEvBb)} versus ${fmt(decision.bestEvBb)} for the best alternative: a ${fmt(decision.gapBb)} gap. Calculation: ${decision.source}.`
}
