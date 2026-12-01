import type { CSSProperties } from 'react'
import { cardLabel, SUIT_SYMBOLS, type Card, type HoleCards as Cards } from '@/lib/cards'

export function CardFace({ card, small, dealIndex = 0 }: { card: Card; small?: boolean; dealIndex?: number }) {
  const red = card.suit === 'h' || card.suit === 'd'
  return (
    <div
      className={`playing-card card-deal${red ? ' playing-card--red' : ''}${small ? ' playing-card--small' : ''}`}
      style={{ '--deal-delay': `${dealIndex * 85}ms` } as CSSProperties}
      aria-label={cardLabel(card)}
    >
      <span className="playing-card__rank">{card.rank}</span>
      <span className="playing-card__suit">{SUIT_SYMBOLS[card.suit]}</span>
    </div>
  )
}

export function HoleCards({ cards, folded = false }: { cards: Cards; folded?: boolean }) {
  return (
    <div className={`hole-cards${folded ? ' hole-cards--folded' : ''}`} role="img" aria-label={`Your hand: ${cardLabel(cards[0])} ${cardLabel(cards[1])}`}>
      <CardFace card={cards[0]} dealIndex={0} />
      <CardFace card={cards[1]} dealIndex={1} />
    </div>
  )
}

export function BoardCards({ cards, animationKey = 0 }: { cards: Card[]; animationKey?: number }) {
  return (
    <div className="board">
      <div className="board__cards" role="img" aria-label={`Board: ${cards.map(cardLabel).join(' ')}`}>
        {cards.map((c, index) => (
          <CardFace key={`${animationKey}-${cardLabel(c)}`} card={c} small dealIndex={index} />
        ))}
      </div>
    </div>
  )
}
