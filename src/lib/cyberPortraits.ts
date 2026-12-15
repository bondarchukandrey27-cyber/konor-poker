// Original SHARKY concept artwork, cropped into small local WebP assets.
// Explicit mapping avoids changing the identity of an existing opponent.
const portraits: Record<string, string> = {
  Atlas: '/cyber/portraits/atlas.webp',
  Nova: '/cyber/portraits/nova.webp',
  Vega: '/cyber/portraits/vega.webp',
  Kite: '/cyber/portraits/kite.webp',
  Cedar: '/cyber/portraits/cedar.webp',
}
export function cyberPortrait(name?: string): string | undefined {
  return name ? portraits[name] : undefined
}
export const konorCyberPortrait = '/cyber/portraits/konor.webp'
