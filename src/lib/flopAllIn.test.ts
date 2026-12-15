import { expect, it } from 'vitest'
import { flopShares } from './flopAllIn'
import { determineShowdownWinner } from './holdemEvaluator'

it('checks six-way partition symmetry against direct turn/river loops', () => {
  const hero = ['Ac','Kd'], board = ['Kh','9c','8c']
  const unseen = [...'23456789TJQKA'].flatMap(r=>[...'cdhs'].map(s=>r+s))
    .filter(c=>![...hero,...board].includes(c))
  const shares = flopShares(hero,board,unseen)
  const pairs = unseen.flatMap((a,i)=>unseen.slice(i+1).map(b=>[a,b]))
  expect(shares.length).toBe(1081)
  for (const i of [0,1,40,313,576,776,983,1080]) {
    let wins=0, n=0
    for (const runout of pairs) {
      if (runout.some(c=>pairs[i].includes(c))) continue
      const result = determineShowdownWinner(hero,pairs[i],[...board,...runout])
      wins += result === 'hero' ? 1 : result === 'split' ? .5 : 0
      n++
    }
    expect(n).toBe(990)
    expect(shares[i]).toBe(wins/n)
  }
})
