import { holdemStrength } from './holdemEvaluator'

// All five kickers fit in base 15. Missing kickers sort below a deuce.
function rank(cards: string[], board: string[]) {
  const tuple = holdemStrength(cards,board)
  if (!tuple) throw Error('Invalid flop cards')
  let key = 0
  for (let i=0;i<6;i++) key = key*15 + (tuple[i] ?? 0)
  return key
}

/** Closed heads-up all-in. Of each four-card set choose two for the
 * board and two for villain. Villain's best seven are invariant over the
 * six partitions. No intervening bets, so turn/river order cancels. */
export function flopShares(hero: readonly string[], board: string[], unseen: string[]) {
  if (unseen.length !== 47 || board.length !== 3 || hero.length !== 2)
    throw Error('Invalid flop state')
  const n = unseen.length
  const ranks = new Int32Array(n*n)
  const wins = new Float64Array(n*n)
  for (let i=0;i<n;i++) for (let j=i+1;j<n;j++)
    ranks[i*n+j] = rank([...hero],[...board,unseen[i],unseen[j]])
  function add(opponent: number, pair: number, runout: number) {
    wins[pair] += opponent > ranks[runout] ? 0 : opponent < ranks[runout] ? 1 : .5
  }
  for (let a=0;a<n-3;a++) for (let b=a+1;b<n-2;b++)
    for (let c=b+1;c<n-1;c++) for (let d=c+1;d<n;d++) {
      const opponent = rank([unseen[a],unseen[b]],[...board,unseen[c],unseen[d]])
      add(opponent,a*n+b,c*n+d)
      add(opponent,c*n+d,a*n+b)
      add(opponent,a*n+c,b*n+d)
      add(opponent,b*n+d,a*n+c)
      add(opponent,a*n+d,b*n+c)
      add(opponent,b*n+c,a*n+d)
    }
  const shares: number[] = []
  for (let i=0;i<n;i++) for (let j=i+1;j<n;j++) shares.push(wins[i*n+j]/990)
  return shares
}
