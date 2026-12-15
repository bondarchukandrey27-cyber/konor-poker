import type { Grade, Prompt } from '@/lib/trainer'
import { actionsClass } from './ActionPrompt'

export interface Verdict {
  prompt: Prompt
  guess: number
  result: Grade
}

const GRADE_TEXT: Record<Grade, string> = { correct: 'Correct', partial: 'Partly right', wrong: 'Wrong' }

interface Props {
  verdict: Verdict
  /** Where the answer came from, for the explanation. */
  source: 'chart' | 'solver'
  /** Whether the hand carries on along the expected option after a wrong answer. */
  continues: boolean
  /** Set when the hand is over: shown after the explanation and turns the button into "Next hand". */
  handOver: string | null
  onProceed: () => void
  language?: 'en' | 'ua'
}

/** Feedback on an answer: every option with its frequency, the expected one outlined, and an explanation. */
export function VerdictView({ verdict, source, continues, handOver, onProceed, language = 'en' }: Props) {
  const isUa = language === 'ua'
  const { prompt, guess, result } = verdict
  const expected = prompt.options[prompt.expected].label
  const mostly = prompt.probs[prompt.expected] < 100
  let text: string
  const sourceLabel = source === 'chart' ? (isUa ? 'чарта' : 'chart') : 'solver'
  if (result === 'correct') text = isUa ? `${expected} — дія ${sourceLabel}.` : `${expected} is the ${sourceLabel}'s move.`
  else {
    text = isUa
      ? `${sourceLabel} ${mostly ? 'найчастіше обирає ' : 'обирає '}${expected.toLowerCase()}${mostly ? ` (${prompt.probs[prompt.expected]}%)` : ''}`
      : `The ${sourceLabel} ${mostly ? 'mostly ' : ''}plays ${expected.toLowerCase()}${mostly ? ` (${prompt.probs[prompt.expected]}%)` : ''}`
    text += continues ? (isUa ? ', тому роздача продовжується.' : ', so the hand continues that way.') : '.'
  }
  return (
    <>
      <div className={actionsClass(prompt)} role="group" aria-label={isUa ? 'Частоти чарта' : 'Chart frequencies'}>
        {prompt.options.map((o, i) => {
          const classes = ['action-btn', `action-btn--${o.kind}`]
          if (i === guess) classes.push('action-btn--chosen')
          if (i === prompt.expected) classes.push('action-btn--best')
          if (i !== guess && i !== prompt.expected) classes.push('action-btn--dim')
          return (
            <button key={i} type="button" className={classes.join(' ')} disabled>
              <span>{o.label}</span>
              <small>{prompt.probs[i]}%</small>
            </button>
          )
        })}
      </div>
      <div className={`verdict verdict--${result}`} aria-live="polite">
        <strong>{isUa ? ({ correct: 'Правильно', partial: 'Частково правильно', wrong: 'Помилка' } as Record<Grade, string>)[result] : GRADE_TEXT[result]}.</strong>{' '}
        <span>
          {text}
          {handOver ? ` ${handOver}` : ''}
        </span>
        <button type="button" className="btn btn--primary verdict__next" onClick={onProceed}>
          {handOver ? (isUa ? 'Наступна роздача' : 'Next hand') : (isUa ? 'Продовжити' : 'Continue')}
        </button>
      </div>
    </>
  )
}
