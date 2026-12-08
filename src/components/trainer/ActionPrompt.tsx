import type { Prompt } from '@/lib/trainer'

export function actionsClass(prompt: Prompt): string {
  return `actions${prompt.options.length > 3 ? ' actions--wrap' : ''}`
}

/** The player's options as buttons, with their keyboard shortcuts. */
export function ActionPrompt({ prompt, onAnswer, language = 'en' }: { prompt: Prompt; onAnswer: (index: number) => void; language?: 'en' | 'ua' }) {
  const isUa = language === 'ua'
  return (
    <>
      <div className={actionsClass(prompt)} role="group" aria-label={isUa ? 'Твій хід' : 'Your move'}>
        {prompt.options.map((o, i) => (
          <button key={i} type="button" className={`action-btn action-btn--${o.kind}`} onClick={() => onAnswer(i)}>
            <span>{o.label}</span>
          </button>
        ))}
      </div>
      <div className="hover-info">
        {isUa ? 'Натисни ' : 'Press '}
        {prompt.options.map((o, i) => (
          <span key={i}>
            {i > 0 && (i === prompt.options.length - 1 ? (isUa ? ' або ' : ' or ') : ', ')}
            <kbd>{o.key.toUpperCase()}</kbd>
          </span>
        ))}{' '}
        {isUa ? ', щоб відповісти' : ' to answer'}
      </div>
    </>
  )
}
