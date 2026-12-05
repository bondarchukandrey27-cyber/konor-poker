'use client'

import { HAND_GRID, type Hand } from '@/lib/hands'
import type { ActionWeights } from '@/lib/range'
import { useLanguage } from '@/lib/i18n'

interface Props {
  weights: Map<string, ActionWeights>
  mode?: 'base' | 'adapted' | 'difference'
  comparison?: Map<string, ActionWeights>
  onHover?: (hand: Hand | null) => void
  /** Hand label to outline, e.g. the hand a trainer question was about. */
  highlight?: string
  /** Postflop exports are sparse; missing classes are unavailable, not folds. */
  missingAsUnavailable?: boolean
}

function cellBackground(w: ActionWeights): string {
  if (w.raise >= 0.999) return 'var(--raise)'
  if (w.call >= 0.999) return 'var(--call)'
  if (w.fold >= 0.999) return 'var(--fold)'
  const raiseEnd = w.raise * 100
  const callEnd = (w.raise + w.call) * 100
  return `linear-gradient(90deg, var(--raise) 0 ${raiseEnd}%, var(--call) ${raiseEnd}% ${callEnd}%, var(--fold) ${callEnd}% 100%)`
}

export function RangeGrid({ weights, onHover, highlight, mode = 'base', comparison, missingAsUnavailable = false }: Props) {
  const { language } = useLanguage()
  return (
    <div className={`grid range-grid--${mode}`} onMouseLeave={() => onHover?.(null)} role="grid" aria-label={language === 'ua' ? 'Діапазон рук' : 'Hand range'}>
      {HAND_GRID.flat().map((hand) => {
        const available = weights.has(hand.label)
        const w = weights.get(hand.label) ?? { raise: 0, call: 0, fold: 1 }
        const delta = comparison?.get(hand.label)
        const changed = delta && Math.max(Math.abs(delta.raise), Math.abs(delta.call), Math.abs(delta.fold)) > 0.02
        return (
          <div
            key={hand.label}
            role="gridcell"
            className={`cell${hand.kind === 'pair' ? ' cell--pair' : ''}${hand.label === highlight ? ' cell--highlight' : ''}${missingAsUnavailable && !available ? ' cell--absent' : ''}${changed ? (delta!.raise > 0 ? ' cell--adapted-add' : ' cell--adapted-remove') : ''}`}
            style={{ background: cellBackground(w) }}
            onMouseEnter={() => onHover?.(hand)}
            onFocus={() => onHover?.(hand)}
            tabIndex={0}
            aria-label={missingAsUnavailable && !available
              ? `${hand.label}: ${language === 'ua' ? 'недоступна у цьому вузлі solver' : 'unavailable in this solver node'}`
              : `${hand.label}: ${language === 'ua' ? `рейз ${Math.round(w.raise * 100)}%, кол ${Math.round(w.call * 100)}%, фолд ${Math.round(w.fold * 100)}%` : `raise ${Math.round(w.raise * 100)}%, call ${Math.round(w.call * 100)}%, fold ${Math.round(w.fold * 100)}%`}`}
          >
            {hand.label}
          </div>
        )
      })}
    </div>
  )
}
