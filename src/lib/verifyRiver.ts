import { determineShowdownWinner } from './holdemEvaluator'

export type RiverRow = { cards: string; passive: number; a: number; b: number }

/** Recompute every action value against the exported policy by summing
 * compatible hands, independently of the solver traversal. Uniform ranges,
 * 2 BB pot, 1 BB behind. Nodes: root, bet, check, check-bet. */
export function verifyRiver(board: string[], rows: RiverRow[][]) {
  const [root, facing, checked, response] = rows
  const split = (s: string) => [s.slice(0,2),s.slice(2)]
  if (rows.length !== 4 || root.length !== response.length || facing.length !== checked.length ||
      rows.some(group => !group.length || new Set(group.map(h => h.cards)).size !== group.length ||
        group.some(h => !(h.passive >= 0 && h.passive <= 1)))) throw Error('Invalid river policy')
  let actions = 0, maxDeviation = 0
  for (const [i,group] of rows.entries()) for (const h of group) {
    let total = 0, a = 0, b = 0
    const oop = i === 0 || i === 3
    for (const other of oop ? checked : root) {
      const hero = split(h.cards), villain = split(other.cards)
      if (hero.some(c => villain.includes(c))) continue
      const result = determineShowdownWinner(hero, villain, board)
      if (!result) throw Error('Invalid cards')
      const share = result === 'hero' ? 1 : result === 'split' ? .5 : 0
      const call = 4 * share - 1
      const w = i === 1 || i === 3 ? 1-other.passive : i === 2 ? other.passive : 1
      total += w
      if (i === 1 || i === 3) {
        b += w * call
      } else {
        const fold = (oop ? facing : response).find(x => x.cards === other.cards)!.passive
        b += w * (fold * 2 + (1-fold) * call)
        const ownFold = oop ? response.find(x => x.cards === h.cards)!.passive : 0
        a += w * (oop ? other.passive * 2 * share + (1-other.passive) * (1-ownFold) * call : 2 * share)
      }
    }
    maxDeviation = Math.max(maxDeviation, Math.abs(h.a-a/total), Math.abs(h.b-b/total))
    if (!(total > 0 && maxDeviation < 0.00002)) throw Error('River mismatch ' + [i,h.cards,h.a,a/total,h.b,b/total])
    actions += 2
  }
  return { actions, maxDeviation }
}
