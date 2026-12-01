import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DECK } from './cards'
import {
  getMttSolverNode,
  getMttSolverStrategy,
  solverComboIndex,
} from './solver'
import {
  advanceSolverPlay,
  loadSolverDecision,
  matchSolverAction,
  startSolverPlay,
} from './solverPlay'

const realFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = realFetch
})

function fetchSolverFilesFromDisk() {
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
    const relativePath = String(input).replace(/^\//, '')
    const filePath = path.join(process.cwd(), 'public', relativePath)

    try {
      return new Response(readFileSync(filePath), { status: 200 })
    } catch {
      return new Response(null, { status: 404 })
    }
  }) as typeof fetch
}

function findCombo(
  available: number[],
  board: string[],
): [string, string] {
  const boardCards = new Set(board)

  for (let i = 0; i < DECK.length; i++) {
    for (let j = i + 1; j < DECK.length; j++) {
      const a = `${DECK[i].rank}${DECK[i].suit}`
      const b = `${DECK[j].rank}${DECK[j].suit}`
      if (boardCards.has(a) || boardCards.has(b)) continue
      if (available.includes(solverComboIndex(a, b))) return [a, b]
    }
  }

  throw new Error('No solver combo is compatible with the test board.')
}

describe('MTT solver play', () => {
  it('matches exact solver actions and marks nearest sizing branches approximate', () => {
    const actions = [{ kind: 'bet', amount: 2.75 }, { kind: 'bet', amount: 5.5 }, { kind: 'check' }]
    expect(matchSolverAction({ kind: 'bet', amountTo: 2.75 }, actions)).toEqual({ index: 0, exact: true })
    expect(matchSolverAction({ kind: 'bet', amountTo: 4.9 }, actions)).toEqual({ index: 1, exact: false })
    expect(matchSolverAction({ kind: 'check' }, actions)).toEqual({ index: 2, exact: true })
  })

  it('loads a real hand strategy and follows the exported check-check turn line', async () => {
    fetchSolverFilesFromDisk()

    const board = ['Qs', 'Jh', '2h', '2c', '2d']
    const root = await getMttSolverNode('')
    expect(root).not.toBeNull()

    const hand = findCombo(root!.combos, board)
    const strategy = await getMttSolverStrategy('', hand)
    expect(strategy).toHaveLength(root!.actions.length)

    const play = startSolverPlay(board)
    const decision = await loadSolverDecision(play, hand)
    expect(decision?.probabilities).toHaveLength(2)

    const afterOopCheck = await advanceSolverPlay(play, root!, 0)
    expect(afterOopCheck).toMatchObject({
      line: 'check',
      street: 'flop',
      pot: 5.5,
      unsupported: false,
    })

    const ipNode = await getMttSolverNode('check')
    expect(ipNode).not.toBeNull()
    const afterIpCheck = await advanceSolverPlay(afterOopCheck, ipNode!, 0)

    expect(afterIpCheck).toMatchObject({
      line: 'check,check,2c',
      street: 'turn',
      pot: 5.5,
      unsupported: false,
    })
  })

  it('counts postflop bets into the pot and remaining investment totals', async () => {
    fetchSolverFilesFromDisk()

    const board = ['Qs', 'Jh', '2h', '2c', '2d']
    const root = await getMttSolverNode('')
    expect(root).not.toBeNull()

    const afterOopBet = await advanceSolverPlay(startSolverPlay(board), root!, 1)
    expect(afterOopBet.pot).toBeCloseTo(8.25)
    expect(afterOopBet.bets.oop).toBeCloseTo(2.75)
    expect(afterOopBet.invested.oop).toBeCloseTo(2.75)

    const ipNode = await getMttSolverNode('bet:2.75')
    expect(ipNode).not.toBeNull()
    const ipHand = findCombo(ipNode!.combos, board)
    const ipDecision = await loadSolverDecision(afterOopBet, ipHand)
    expect(ipDecision?.actions[1]).toMatchObject({ a: 'C', to: 2.75, bb: 2.75 })
    const afterIpFold = await advanceSolverPlay(afterOopBet, ipNode!, 0)

    expect(afterIpFold.done).toBe(true)
    expect(afterIpFold.folded).toBe('ip')
    expect(afterIpFold.pot).toBeCloseTo(8.25)

    const afterIpCall = await advanceSolverPlay(afterOopBet, ipNode!, 1)
    expect(afterIpCall).toMatchObject({
      street: 'turn',
      pot: 11,
      bets: { ip: 0, oop: 0 },
      invested: { ip: 2.75, oop: 2.75 },
      unsupported: false,
    })
  })

  it('continues down the nearest solver branch while keeping the actual bet size', async () => {
    fetchSolverFilesFromDisk()
    const board = ['Qs', 'Jh', '2h', '2c', '2d']
    const root = await getMttSolverNode('')
    expect(root).not.toBeNull()
    const proxyBet = root!.actions.findIndex((action) => action.kind.toLowerCase() === 'bet')
    expect(proxyBet).toBeGreaterThanOrEqual(0)
    const actual = await advanceSolverPlay(startSolverPlay(board), root!, proxyBet, { kind: 'bet', amountTo: 4.2 })
    expect(actual.line).toBe('bet:2.75')
    expect(actual.bets.oop).toBeCloseTo(4.2)
    expect(actual.invested.oop).toBeCloseTo(4.2)
    expect(actual.pot).toBeCloseTo(9.7)
    expect(actual.done).toBe(false)
  })

  it('moves the full remaining stack into the street bet and pot for solver all-ins', async () => {
    fetchSolverFilesFromDisk()
    const board = ['Qs', 'Jh', '2h', '2c', '2d']
    let play = startSolverPlay(board)
    // Both chance cards are dealt by advanceSolverPlay after the street closes.
    const line = ['check', 'check', 'check', 'check', 'check']
    for (const token of line) {
      const node = await getMttSolverNode(play.line)
      expect(node).not.toBeNull()
      const actionIndex = node!.actions.findIndex((action) => action.kind.toLowerCase() === token)
      expect(actionIndex).toBeGreaterThanOrEqual(0)
      play = await advanceSolverPlay(play, node!, actionIndex)
    }

    const node = await getMttSolverNode(play.line)
    expect(node?.actions.some((action) => action.kind.toLowerCase() === 'allin')).toBe(true)
    const allInIndex = node!.actions.findIndex((action) => action.kind.toLowerCase() === 'allin')
    const actor = node!.player === 0 ? 'oop' : 'ip'
    const beforePot = play.pot
    const remaining = 17 - play.invested[actor]
    const afterAllIn = await advanceSolverPlay(play, node!, allInIndex)
    expect(afterAllIn.bets[actor]).toBeCloseTo(play.bets[actor] + remaining)
    expect(afterAllIn.invested[actor]).toBeCloseTo(17)
    expect(afterAllIn.pot).toBeCloseTo(beforePot + remaining)
  })
})
