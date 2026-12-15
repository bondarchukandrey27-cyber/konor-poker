import { it, expect } from 'vitest'
import { holdemStrength, referenceHoldemStrength } from './holdemEvaluator'

it('reproduces the exhaustive category census over all 2,598,960 five-card hands', () => {
  const cards = [...'23456789TJQKA'].flatMap(rank => [...'cdhs'].map(s => rank+s))
  const counts = Array(9).fill(0)
  for (let a=0;a<48;a++) for (let b=a+1;b<49;b++)
    for (let c=b+1;c<50;c++) for (let d=c+1;d<51;d++) for (let e=d+1;e<52;e++)
      counts[holdemStrength([cards[a],cards[b]],[cards[c],cards[d],cards[e]])![0]]++
  expect(counts).toEqual([1302540,1098240,123552,54912,10200,5108,3744,624,40])
}, 30000)

it('matches the 5-card subset oracle including double trips, third pair, wheel and straight flush', () => {
  const cases = ['Ac Ad As Kc Kh Kd Qc','As Ac 2h 2c Js Jd 6h','Ad 2d 3d 4d 5d 6c 7c',
    'As Ah Ad Ac Ts Th Td','Ad 2d 3d 4d 5d 6d 7d','Ah 2d 3s 4d 5h 6c 7c',
    'As 2h 4s 7s 8s Ks Ts','Ac Ac 2s 3d 4h 5c 6d']
  let seed = 1071
  const deck = [...'23456789TJQKA'].flatMap(rank => [...'cdhs'].map(s => rank+s))
  for (let i=0;i<10000;i++) {
    const pool = deck.slice()
    const cards = cases[i]?.split(' ') ?? Array.from({length:5+i%3}, () => {
      seed = (Math.imul(seed,1664525)+1013904223)>>>0
      return pool.splice(Math.floor(pool.length*seed/4294967296),1)[0]
    })
    const hand = cards.slice(0,2), board = cards.slice(2)
    expect(holdemStrength(hand,board), cards.join(' ')).toEqual(referenceHoldemStrength(hand,board))
  }
}, 30000)
