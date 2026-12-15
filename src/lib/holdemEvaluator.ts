export type ShowdownResult = 'hero' | 'villain' | 'split'

type ParsedCard = { rank: number; suit: string }

const RANKS = '23456789TJQKA'

function parseCard(card: string): ParsedCard | null {
  const value = card.trim().toUpperCase()
  const rank = RANKS.indexOf(value[0]) + 2
  return rank >= 2 && rank <= 14 && value.length === 2 && 'CDHS'.includes(value[1]) ? { rank, suit: value[1] } : null
}

function hasUniquePhysicalCards(players: readonly (readonly string[])[], board: readonly string[]): boolean {
  const all = players.flat().concat(board).map((card) => card.trim().toUpperCase())
  return all.length === new Set(all).size
}

function combinations<T>(items: readonly T[], size: number): T[][] {
  const result: T[][] = []
  const visit = (start: number, picked: T[]) => {
    if (picked.length === size) { result.push([...picked]); return }
    for (let index = start; index <= items.length - (size - picked.length); index++) visit(index + 1, [...picked, items[index]])
  }
  visit(0, [])
  return result
}

/** Lexicographic hand strength tuple: category, then kickers. */
function rankFive(cards: readonly ParsedCard[]): number[] {
  const counts = new Map<number, number>()
  cards.forEach((card) => counts.set(card.rank, (counts.get(card.rank) ?? 0) + 1))
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])
  const unique = [...counts.keys()].sort((a, b) => b - a)
  const straightHigh = unique.includes(14) && unique.includes(2) && unique.includes(3) && unique.includes(4) && unique.includes(5)
    ? 5
    : unique.every((rank, index) => index === 0 || unique[index - 1] - rank === 1) && unique.length === 5 ? unique[0] : 0
  const flush = cards.every((card) => card.suit === cards[0].suit)
  if (straightHigh && flush) return [8, straightHigh]
  if (groups[0][1] === 4) return [7, groups[0][0], groups[1][0]]
  if (groups[0][1] === 3 && groups[1][1] === 2) return [6, groups[0][0], groups[1][0]]
  if (flush) return [5, ...unique]
  if (straightHigh) return [4, straightHigh]
  if (groups[0][1] === 3) return [3, groups[0][0], ...groups.slice(1).map(([rank]) => rank).sort((a, b) => b - a)]
  if (groups[0][1] === 2 && groups[1][1] === 2) return [2, groups[0][0], groups[1][0], groups[2][0]]
  if (groups[0][1] === 2) return [1, groups[0][0], ...groups.slice(1).map(([rank]) => rank).sort((a, b) => b - a)]
  return [0, ...unique]
}

function compareTuple(a: readonly number[], b: readonly number[]): number {
  for (let index = 0; index < Math.max(a.length, b.length); index++) if ((a[index] ?? 0) !== (b[index] ?? 0)) return (a[index] ?? 0) > (b[index] ?? 0) ? 1 : -1
  return 0
}

export function referenceHoldemStrength(holeCards: readonly string[], board: readonly string[]): number[] | null {
  if (!hasUniquePhysicalCards([holeCards], board)) return null
  const cards = [...holeCards, ...board].map(parseCard)
  if (cards.some((card) => !card) || cards.length < 5) return null
  const best = combinations(cards as ParsedCard[], 5).map(rankFive).sort((a, b) => compareTuple(b, a))[0]
  return best ?? null
}

function top(mask: number) { return 31 - Math.clz32(mask) }

function kickers(mask: number, count: number) {
  const values: number[] = []
  while (mask && values.length < count) {
    const rank = top(mask)
    values.push(rank)
    mask ^= 1 << rank
  }
  return values
}

function straight(mask: number) {
  if (mask & (1 << 14)) mask |= 2 // Ace also plays low.
  const runs = mask & (mask << 1) & (mask << 2) & (mask << 3) & (mask << 4)
  return runs ? top(runs) : 0
}

/** Direct evaluation for five to seven distinct cards. In this domain
 * a flush cannot coexist with quads or a full house. */
export function holdemStrength(holeCards: readonly string[], board: readonly string[]): number[] | null {
  const n = holeCards.length + board.length
  if (n < 5 || n > 7) return null
  let ranks = 0, pairs = 0, trips = 0, quads = 0
  const suits = [0,0,0,0], counts = [0,0,0,0]
  for (let i=0; i<n; i++) {
    const value = (i < holeCards.length ? holeCards[i] : board[i-holeCards.length]).trim().toUpperCase()
    const r = RANKS.indexOf(value[0]), s = 'CDHS'.indexOf(value[1])
    if (value.length !== 2 || r < 0 || s < 0) return null
    const bit = 1 << (2+r)
    if (suits[s] & bit) return null
    suits[s] |= bit
    counts[s]++
    quads |= trips & bit
    trips |= pairs & bit
    pairs |= ranks & bit
    ranks |= bit
  }
  for (let i=0;i<4;i++) if (counts[i] >= 5) {
    const high = straight(suits[i])
    return high ? [8,high] : [5,...kickers(suits[i],5)]
  }
  if (quads) return [7,top(quads),top(ranks ^ quads)]
  const set = top(trips)
  if (trips && (pairs ^ (1 << set))) return [6,set,top(pairs ^ (1 << set))]
  const high = straight(ranks)
  if (high) return [4,high]
  if (trips) return [3,set,...kickers(ranks ^ trips,2)]
  if (pairs) {
    const first = top(pairs), rest = pairs ^ (1 << first)
    if (!rest) return [1,first,...kickers(ranks ^ pairs,3)]
    const second = top(rest)
    return [2,first,second,top(ranks ^ (1 << first) ^ (1 << second))]
  }
  return [0,...kickers(ranks,5)]
}

export function determineShowdownWinner(heroCards: readonly string[], villainCards: readonly string[], board: readonly string[]): ShowdownResult | null {
  if (board.length < 5 || heroCards.length !== 2 || villainCards.length !== 2 || !hasUniquePhysicalCards([heroCards, villainCards], board)) return null
  const hero = holdemStrength(heroCards, board)
  const villain = holdemStrength(villainCards, board)
  if (!hero || !villain) return null
  const comparison = compareTuple(hero, villain)
  return comparison > 0 ? 'hero' : comparison < 0 ? 'villain' : 'split'
}

/** Return all tied winners for a multiway showdown. Invalid or incomplete
 * cards return null so callers do not fabricate a winner. */
export function determineMultiwayWinners(players: readonly (readonly string[])[], board: readonly string[]): number[] | null {
  if (players.length < 1 || board.length < 5 || players.some((cards) => cards.length !== 2) || !hasUniquePhysicalCards(players, board)) return null
  const strengths = players.map((cards) => holdemStrength(cards, board))
  if (strengths.some((strength) => !strength)) return null
  const best = strengths.reduce<number[] | null>((current, strength) => !current || compareTuple(strength!, current) > 0 ? strength : current, null)
  if (!best) return null
  return strengths.flatMap((strength, index) => compareTuple(strength!, best) === 0 ? [index] : [])
}
