export type PostflopTexture = 'dry' | 'dynamic' | 'monotone' | 'paired' | 'flush-draw' | 'straight-draw'

const ranks = '23456789TJQKA'

export function classifyPostflopTexture(board: string[]): PostflopTexture[] {
  const normalized = board.filter((card) => /^[2-9TJQKA][cdhs]$/i.test(card)).map((card) => card.toUpperCase())
  if (normalized.length < 3) return []
  const rankValues = normalized.map((card) => ranks.indexOf(card[0]))
  const suits = new Map<string, number>()
  for (const card of normalized) suits.set(card[1], (suits.get(card[1]) ?? 0) + 1)
  const hasPair = new Set(rankValues).size < rankValues.length
  const maxSuitCount = Math.max(...suits.values())
  const hasFlushDraw = maxSuitCount >= 2
  const isMonotone = normalized.length === 3 && maxSuitCount === 3
  const sorted = [...new Set(rankValues)].sort((a, b) => a - b)
  // A postflop straight draw is present when the board contains at least
  // three ranks inside one five-card straight window. This catches both
  // obvious connected boards (5-6-7) and gutshot structures (5-7-8), while
  // avoiding claims for boards with only two relevant ranks.
  const straightWindows = [
    [12, 0, 1, 2, 3],
    ...Array.from({ length: 9 }, (_, start) => [start, start + 1, start + 2, start + 3, start + 4]),
  ]
  const hasStraightDraw = straightWindows.some((window) => window.filter((rank) => sorted.includes(rank)).length >= 3)
  const result: PostflopTexture[] = []
  if (hasPair) result.push('paired')
  if (isMonotone) result.push('monotone')
  else if (hasFlushDraw) result.push('flush-draw')
  else if (hasStraightDraw) result.push('straight-draw')
  if (!hasPair && !hasFlushDraw && !hasStraightDraw) result.push('dry')
  if (hasFlushDraw || hasStraightDraw) result.push('dynamic')
  return result
}
