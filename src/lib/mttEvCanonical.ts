import type { MttSolverEvent } from './mttSolverClient'

const SUIT_PERMUTATIONS: string[] = []
function permutations(prefix: string, remaining: string): void {
  if (!remaining) { SUIT_PERMUTATIONS.push(prefix); return }
  for (const suit of remaining) permutations(prefix + suit, remaining.replace(suit, ''))
}
permutations('', 'cdhs')

export function mapCard(card: string, mapping: Record<string, string>): string {
  return card[0] + mapping[card[1]]
}

export function canonicalConfig(config: string): { config: string; mapping: Record<string, string>; inverseSuits: Record<string, string> } {
  let best: { config: string; mapping: Record<string, string>; inverseSuits: Record<string, string> } | null = null
  for (const permutation of SUIT_PERMUTATIONS) {
    const mapping = Object.fromEntries([...('cdhs')].map((suit, index) => [suit, permutation[index]]))
    const inverseSuits = Object.fromEntries(Object.entries(mapping).map(([a, b]) => [b, a]))
    const mapped = config.replace(/^(board|oop_range|ip_range) = "([^"]*)"$/gm, (_, key: string, value: string) => {
      if (key === 'board') return `${key} = "${value.split(' ').map((card) => mapCard(card, mapping)).join(' ')}"`
      const combos = value.split(',').map((item) => {
        const [cards, weight] = item.split(':')
        const mappedCards = [mapCard(cards.slice(0, 2), mapping), mapCard(cards.slice(2, 4), mapping)].sort().join('')
        return `${mappedCards}:${weight}`
      }).sort().join(',')
      return `${key} = "${combos}"`
    })
    if (!best || mapped < best.config) best = { config: mapped, mapping, inverseSuits }
  }
  if (!best) throw new Error('Suit permutation failed')
  return best
}

export function remapEvent(event: MttSolverEvent, suits: Record<string, string>): MttSolverEvent {
  if (event.type === 'deal') return { ...event, card: mapCard(event.card, suits), board: event.board.map((card) => mapCard(card, suits)) }
  if (event.type === 'decision') return { ...event, combo: mapCard(event.combo.slice(0, 2), suits) + mapCard(event.combo.slice(2, 4), suits), board: event.board.map((card) => mapCard(card, suits)) }
  return event
}
