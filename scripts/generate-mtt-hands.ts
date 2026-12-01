/**
 * Prepare a static pack of scripted MTT Full Hands with the existing MTT charts
 * and Rust postflop solver. The default run is a dry-run; pass --run to calculate
 * the postflop lines and write public/mtt-full-hands/.
 *
 * Examples:
 *   npm run generate:mtt-hands -- --count 1000
 *   npm run generate:mtt-hands -- --count 1000 --boards 24 --run
 *
 * Run the Rust service in a second terminal before using --run. A solve tree is
 * built once per distinct spot/range/board and reused for all card deals in that
 * group. Only the scripted hand lines are saved to the public data pack.
 */
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import path from 'node:path'
import { evaluateHand } from './lib/handEval.mjs'
import type { RangeEntry } from '@/data/types'
import { DECK, type Card, type Rng } from '@/lib/cards'
import {
  applyMttHeroActionStep,
  generateInteractiveMttHand,
  getMttHeroDecision,
  nextMttActorIndex,
  playMttBotAction,
  type MttHandSetup,
  type MttHandState,
  type MttRangeSets,
} from '@/lib/mttHandSim'
import { buildMttSolverRequest } from '@/lib/mttPostflopRange'
import { type PlayerCount, type Position } from '@/lib/positions'
import type { MttSolverEvent } from '@/lib/mttSolverClient'
import type { Action } from '@/lib/range'
import type { Stack } from '@/lib/scenarios'

const ROOT = process.cwd()
const RANGE_STACKS: Stack[] = [5, 10, 20, 40, 100]
const TABLE_SIZES: PlayerCount[] = [6, 8, 9]
const DEFAULT_SOLVE_SECONDS = 150

interface Options {
  count: number
  seed: number
  boards: number
  run: boolean
  output: string
  service: string
}

interface HeroPreflopStep {
  state: MttHandState
  scenario: string
  villain?: Position
  effectiveStack: number
  weights: { raise: number; call: number; fold: number }
  expectedAction: Action
}

interface Candidate {
  id: string
  stack: Stack
  players: PlayerCount
  hero: Position
  villain: Position
  setup: MttHandSetup
  state: MttHandState
  preflopSteps: HeroPreflopStep[]
  board: string[]
  request: {
    config_toml: string
    hero_player: 0 | 1
    oop_cards: [string, string]
    ip_cards: [string, string]
    seed?: number
  } | null
  allInResult?: { winner: 'hero' | 'villain' | 'split'; heroHand: string; villainHand: string }
}

interface SolverBatchHand {
  events: MttSolverEvent[]
  error: string | null
}

interface SolverBatchResponse {
  iterations: number
  exploitability_pct_of_pot: number | null
  payoff_unit: 'chips' | 'cste'
  solve_seconds: number
  preflight: {
    estimated_peak_bytes: number
    nodes: { total: number; decision: number; chance: number }
  }
  hands: SolverBatchHand[]
}

function parseArgs(args: string[]): Options {
  const value = (name: string, fallback: string) => {
    const index = args.findIndex((arg) => arg === `--${name}` || arg.startsWith(`--${name}=`))
    if (index < 0) return fallback
    const arg = args[index]
    return arg.includes('=') ? arg.slice(arg.indexOf('=') + 1) : args[index + 1] ?? fallback
  }
  const has = (name: string) => args.includes(`--${name}`)
  const count = Number(value('count', '1000'))
  const seed = Number(value('seed', '20261126'))
  const boards = Number(value('boards', '24'))
  if (!Number.isInteger(count) || count < 1 || count > 10000) {
    throw new Error('--count must be an integer from 1 to 10000')
  }
  if (!Number.isInteger(seed) || seed < 0) throw new Error('--seed must be a non-negative integer')
  if (!Number.isInteger(boards) || boards < 1 || boards > 22100) {
    throw new Error('--boards must be an integer from 1 to 22100')
  }
  return {
    count,
    seed,
    boards,
    run: has('run'),
    output: path.resolve(value('output', path.join(ROOT, 'public', 'mtt-full-hands'))),
    service: value('service', 'http://127.0.0.1:8787'),
  }
}

function seededRng(seed: number): Rng {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 0x100000000
  }
}

function cardCode(card: Card): string {
  return `${card.rank}${card.suit}`
}

function makeBoardPool(count: number, seed: number): string[][] {
  const rng = seededRng(seed)
  const boards: string[][] = []
  const used = new Set<string>()
  const attemptsLimit = count * 50
  for (let attempt = 0; boards.length < count && attempt < attemptsLimit; attempt++) {
    const deck = [...DECK]
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1))
      ;[deck[i], deck[j]] = [deck[j], deck[i]]
    }
    const board = deck.slice(0, 3).map(cardCode)
    const key = [...board].sort().join('')
    if (used.has(key)) continue
    used.add(key)
    boards.push(board)
  }
  if (boards.length !== count) throw new Error('Could not create the requested number of distinct flop boards')
  return boards
}

function dealAllInRunout(hand: MttHandState, rng: Rng): string[] | null {
  const blocked = new Set(hand.seats.flatMap((seat) => seat.cards.map(cardCode)))
  const deck = DECK.filter((card) => !blocked.has(cardCode(card)))
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck.length >= 5 ? deck.slice(0, 5).map(cardCode) : null
}

function loadRangeSets(): MttRangeSets {
  const result: MttRangeSets = {}
  for (const stack of RANGE_STACKS) {
    const filename = path.join(ROOT, 'public', 'ranges', `MTT_${stack}_GTO.json`)
    if (!existsSync(filename)) throw new Error(`Missing MTT GTO chart file: ${filename}`)
    result[stack] = JSON.parse(readFileSync(filename, 'utf8')) as RangeEntry[]
  }
  return result
}

function chooseHeroAction(weights: HeroPreflopStep['weights']): Action {
  const options: Array<[Action, number]> = [
    ['raise', weights.raise],
    ['call', weights.call],
    ['fold', weights.fold],
  ]
  return options.reduce((best, option) => option[1] > best[1] ? option : best)[0]
}

function makeCandidate(
  stack: Stack,
  players: PlayerCount,
  heroChoice: Position | 'random',
  index: number,
  boardSlot: number,
  seed: number,
  boardPool: string[][],
  ranges: MttRangeSets,
): Candidate | null {
  const setup: MttHandSetup = {
    players,
    rangeType: 'gto',
    ...(heroChoice === 'random' ? {} : { seat: heroChoice }),
    // Equal starting stacks make the selected chart depth explicit, including
    // the 5bb and 10bb charts that are absent from the interactive table presets.
    stacks: Array.from({ length: players }, () => stack),
  }
  const rng = seededRng(seed)
  let hand: MttHandState
  try {
    hand = generateInteractiveMttHand(setup, ranges, rng, 100).hand
  } catch {
    return null
  }
  const hero = hand.hero

  const preflopSteps: HeroPreflopStep[] = []
  for (let step = 0; step < 200 && !hand.ended; step++) {
    const actorIndex = nextMttActorIndex(hand)
    const actor = actorIndex >= 0 ? hand.seats[actorIndex] : undefined
    if (!actor) {
      hand = playMttBotAction(hand, setup, ranges, rng)
      continue
    }

    if (actor.position === hero) {
      const decision = getMttHeroDecision(hand, setup, ranges)
      if (!decision) return null
      const expectedAction = chooseHeroAction(decision.weights)
      preflopSteps.push({
        state: structuredClone(hand),
        scenario: decision.scenario,
        villain: decision.villain,
        effectiveStack: decision.effectiveStack,
        weights: { ...decision.weights },
        expectedAction,
      })
      hand = applyMttHeroActionStep(hand, setup, ranges, expectedAction)
    } else {
      hand = playMttBotAction(hand, setup, ranges, rng)
    }
  }

  const active = hand.seats.filter((seat) => seat.enteredPot && !seat.folded)
  if (!hand.ended || !hand.validFlop || active.length !== 2 || !active.some((seat) => seat.position === hero)) {
    return null
  }
  const activePositions = new Set(active.map((seat) => seat.position))
  const activeActions = hand.actionHistory.filter((action) => activePositions.has(action.position))
  if (
    hand.raises !== 1 ||
    activeActions.length !== 2 ||
    !activeActions.some((action) => action.position === hand.opener && action.action === 'raise') ||
    !activeActions.some((action) => action.position !== hand.opener && action.action === 'call')
  ) return null

  const heroSeat = active.find((seat) => seat.position === hero)!
  const villain = active.find((seat) => seat.position !== hero)!
  const allInPreflop = hand.endReason === 'all-in' && active.every((seat) => seat.allIn)
  if (allInPreflop) {
    const board = dealAllInRunout(hand, rng)
    if (!board) return null
    const heroEval = evaluateHand([...heroSeat.cards.map(cardCode), ...board])
    const villainEval = evaluateHand([...villain.cards.map(cardCode), ...board])
    return {
      id: makeCandidateId(stack, players, hero, index, seed),
      stack,
      players,
      hero,
      villain: villain.position,
      setup,
      state: hand,
      preflopSteps,
      board,
      request: null,
      allInResult: {
        winner: heroEval.score > villainEval.score ? 'hero' : heroEval.score < villainEval.score ? 'villain' : 'split',
        heroHand: heroEval.name,
        villainHand: villainEval.name,
      },
    }
  }

  const blocked = new Set(hand.seats.flatMap((seat) => seat.cards.map(cardCode)))
  const stackIndex = RANGE_STACKS.indexOf(stack)
  const tableIndex = TABLE_SIZES.indexOf(players)
  const boardIndex = (stackIndex * TABLE_SIZES.length * 2 + tableIndex * 2 + boardSlot) % boardPool.length
  const board = boardPool[boardIndex]
  if (!board.every((card) => !blocked.has(card))) return null

  const request = buildMttSolverRequest(
    hand,
    setup,
    ranges,
    board.map((text) => ({ rank: text[0] as Card['rank'], suit: text[1] as Card['suit'] })),
    seed,
  )
  if (!request) return null

  return {
    id: makeCandidateId(stack, players, hero, index, seed),
    stack,
    players,
    hero,
    villain: villain.position,
    setup,
    state: hand,
    preflopSteps,
    board,
    request,
  }
}

function makeCandidateId(stack: Stack, players: PlayerCount, hero: Position, index: number, seed: number): string {
  const hash = createHash('sha256')
    .update(`${stack}|${players}|${hero}|${index}|${seed}`)
    .digest('hex')
    .slice(0, 16)
  return `mtt-${stack}-${players}-${hero.toLowerCase()}-${hash}`
}

function createCandidates(count: number, seed: number, boardCount: number, ranges: MttRangeSets): Candidate[] {
  const cells = RANGE_STACKS.flatMap((stack) => TABLE_SIZES.map((players) => ({ stack, players })))
  const boardPool = makeBoardPool(boardCount, seed ^ 0x9e3779b9)
  const baseQuota = Math.floor(count / cells.length)
  const extra = count % cells.length
  const candidates: Candidate[] = []
  let sequence = 0

  for (let cellIndex = 0; cellIndex < cells.length; cellIndex++) {
    const cell = cells[cellIndex]
    const quota = baseQuota + (cellIndex < extra ? 1 : 0)
    let accepted = 0
    let attempts = 0
    const maxAttempts = Math.max(250, quota * 500)

    while (accepted < quota && attempts < maxAttempts) {
      const candidateSeed = (seed + cellIndex * 1000003 + attempts * 7919) >>> 0
      attempts++
      const boardGroup = accepted < Math.ceil(quota / 2) ? 0 : 1
      const candidate = makeCandidate(
        cell.stack,
        cell.players,
        'random',
        sequence,
        boardGroup,
        candidateSeed,
        boardPool,
        ranges,
      )
      if (!candidate) continue
      candidates.push(candidate)
      accepted++
      sequence++
    }

    if (accepted !== quota) {
      throw new Error(
        `Could only create ${accepted}/${quota} hands for ${cell.stack}bb, ${cell.players}-max after ${attempts} attempts.`,
      )
    }
    if ((cellIndex + 1) % 10 === 0 || cellIndex === cells.length - 1) {
      console.log(`Built candidate hands for ${cellIndex + 1}/${cells.length} stack/table/seat cells`)
    }
  }

  return candidates
}

function groupBySolverConfig(candidates: Candidate[]): Map<string, Candidate[]> {
  const groups = new Map<string, Candidate[]>()
  for (const candidate of candidates) {
    if (!candidate.request) continue
    const group = groups.get(candidate.request.config_toml) ?? []
    group.push(candidate)
    groups.set(candidate.request.config_toml, group)
  }
  return groups
}

function mib(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`
}

function writeFileAtomically(filename: string, contents: string): void {
  mkdirSync(path.dirname(filename), { recursive: true })
  const temporary = `${filename}.${process.pid}.${randomUUID()}.tmp`
  writeFileSync(temporary, contents)
  renameSync(temporary, filename)
}

async function solveGroup(
  config: string,
  candidates: Candidate[],
  service: string,
): Promise<SolverBatchResponse> {
  const token = process.env.SOLVER_SERVICE_TOKEN
  const url = new URL(`${service.replace(/\/$/, '')}/batch`)
  const request = url.protocol === 'https:' ? httpsRequest : httpRequest
  const body = JSON.stringify({
      config_toml: config,
      samples: candidates.map((candidate) => ({
        hero_player: candidate.request!.hero_player,
        oop_cards: candidate.request!.oop_cards,
        ip_cards: candidate.request!.ip_cards,
        seed: candidate.request!.seed,
      })),
  })

  return new Promise((resolve, reject) => {
    const req = request(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'content-length': Buffer.byteLength(body),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
    }, (response) => {
      let responseBody = ''
      response.setEncoding('utf8')
      response.on('data', (chunk: string) => { responseBody += chunk })
      response.on('end', () => {
        let result: { error?: string } & Partial<SolverBatchResponse>
        try {
          result = JSON.parse(responseBody) as { error?: string } & Partial<SolverBatchResponse>
        } catch {
          reject(new Error(`Rust solver returned invalid JSON (${response.statusCode ?? 'unknown status'})`))
          return
        }
        if ((response.statusCode ?? 500) < 200 || (response.statusCode ?? 500) >= 300) {
          reject(new Error(result.error || `Rust solver batch failed (${response.statusCode})`))
          return
        }
        resolve(result as SolverBatchResponse)
      })
    })

    req.setTimeout(30 * 60 * 1000, () => {
      req.destroy(new Error('Rust solver batch exceeded the 30-minute request limit'))
    })
    req.on('error', reject)
    req.end(body)
  })
}

function makeScript(candidate: Candidate, solved: SolverBatchHand, meta: Omit<SolverBatchResponse, 'hands'>) {
  const active = candidate.state.seats.filter((seat) => seat.enteredPot && !seat.folded)
  const heroSeat = active.find((seat) => seat.position === candidate.hero)!
  const villainSeat = active.find((seat) => seat.position !== candidate.hero)!
  return {
    version: 1,
    id: candidate.id,
    format: 'mtt' as const,
    rangeType: 'gto' as const,
    stack: candidate.stack,
    players: candidate.players,
    hero: candidate.hero,
    villain: candidate.villain,
    heroCards: heroSeat.cards.map(cardCode),
    villainCards: villainSeat.cards.map(cardCode),
    board: candidate.board,
    preflop: {
      decisions: candidate.preflopSteps,
      completed: candidate.state,
    },
    postflop: {
      allInPreflop: Boolean(candidate.allInResult),
      events: candidate.allInResult ? [] : solved.events,
      ...(candidate.allInResult
        ? { result: candidate.allInResult, solver: null }
        : {
            solver: {
              iterations: meta.iterations,
              exploitability_pct_of_pot: meta.exploitability_pct_of_pot,
              payoff_unit: meta.payoff_unit,
            },
          }),
    },
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  const ranges = loadRangeSets()
  const candidates = createCandidates(options.count, options.seed, options.boards, ranges)
  const groups = groupBySolverConfig(candidates)
  const coverage = new Map<string, number>()
  for (const candidate of candidates) {
    const key = `${candidate.stack}bb · ${candidate.players}-max · ${candidate.hero} vs ${candidate.villain}`
    coverage.set(key, (coverage.get(key) ?? 0) + 1)
  }

  const estimatedSeconds = groups.size * DEFAULT_SOLVE_SECONDS
  console.log(`MTT hands planned: ${candidates.length}`)
  console.log(`Distinct postflop solver spots: ${groups.size}`)
  console.log(`Preflop all-in hands (showdown only): ${candidates.filter((candidate) => candidate.allInResult).length}`)
  console.log(`Different flop boards available: ${options.boards}`)
  console.log(`Estimated solver time: about ${(estimatedSeconds / 3600).toFixed(1)} hours at ${DEFAULT_SOLVE_SECONDS}s per spot`)
  console.log(`Approximate saved-script size: ${mib(candidates.length * 2249)} based on the current hand-script size`)
  console.log('Coverage:')
  for (const [key, value] of [...coverage.entries()].sort()) console.log(`  ${key}: ${value}`)

  if (!options.run) {
    console.log('\nDry run only. Review the planned solver count, then add --run to calculate and write the files.')
    return
  }

  const groupIds = [...groups.keys()].map((config) => createHash('sha256').update(config).digest('hex').slice(0, 24))
  const planHash = createHash('sha256')
    .update(JSON.stringify({ seed: options.seed, count: options.count, boards: options.boards, ids: candidates.map(({ id }) => id), groupIds }))
    .digest('hex')
  const progressDir = path.join(ROOT, 'data', 'generated', `mtt-hands-${options.seed}-${options.count}-${options.boards}`)
  const groupDir = path.join(progressDir, 'groups')
  const checkpointFile = path.join(progressDir, 'checkpoint.json')
  const outputHasFiles = existsSync(options.output) && readdirSyncSafe(options.output)
  if (outputHasFiles && !existsSync(checkpointFile)) {
    throw new Error(`Output folder already has files but no matching resume checkpoint: ${options.output}`)
  }
  if (existsSync(checkpointFile)) {
    const checkpoint = JSON.parse(readFileSync(checkpointFile, 'utf8')) as { format?: string; planHash?: string }
    if (checkpoint.format !== 'konor-mtt-generation' || checkpoint.planHash !== planHash) {
      throw new Error(`Existing generation checkpoint does not match this seed/count/boards plan: ${checkpointFile}`)
    }
    console.log(`Resuming from project checkpoint: ${progressDir}`)
  } else {
    mkdirSync(progressDir, { recursive: true })
    writeFileAtomically(checkpointFile, JSON.stringify({
      format: 'konor-mtt-generation',
      version: 1,
      planHash,
      seed: options.seed,
      count: options.count,
      boards: options.boards,
      candidateCount: candidates.length,
      groupCount: groups.size,
      completedGroups: 0,
      savedHands: 0,
      updatedAt: new Date().toISOString(),
    }))
  }
  mkdirSync(groupDir, { recursive: true })
  mkdirSync(options.output, { recursive: true })
  const results = new Map<string, ReturnType<typeof makeScript>>()
  for (const candidate of candidates) {
    if (!candidate.allInResult) continue
    const script = makeScript(candidate, { events: [], error: null }, {
      iterations: 0,
      exploitability_pct_of_pot: null,
      payoff_unit: 'chips',
      solve_seconds: 0,
      preflight: { estimated_peak_bytes: 0, nodes: { total: 0, decision: 0, chance: 0 } },
    })
    results.set(candidate.id, script)
    writeFileAtomically(path.join(options.output, `${script.id}.json`), JSON.stringify(script))
  }
  let completedGroups = 0

  for (const [config, group] of groups) {
    const groupId = createHash('sha256').update(config).digest('hex').slice(0, 24)
    const progressFile = path.join(groupDir, `${groupId}.json`)
    let response: SolverBatchResponse | null = null
    if (existsSync(progressFile)) {
      const cached = JSON.parse(readFileSync(progressFile, 'utf8')) as SolverBatchResponse
      const hasActionEvs = Array.isArray(cached.hands) && cached.hands.length === group.length && cached.hands.every((hand, index) => {
        if (hand.error) return false
        const hero = group[index].request!.hero_player
        const heroDecisions = hand.events.filter((event) => event.type === 'decision' && event.player === hero)
        return heroDecisions.length > 0 && heroDecisions.every((event) => event.type === 'decision' && Array.isArray(event.action_evs) && event.action_evs.length === event.actions.length)
      })
      if (hasActionEvs) response = cached
      else console.log('Refreshing ' + groupId + ': cached solver lines lack action EV.')
    }
    if (!response) {
      response = await solveGroup(config, group, options.service)
      writeFileAtomically(progressFile, JSON.stringify(response))
    }

    if (!Array.isArray(response.hands) || response.hands.length !== group.length) {
      throw new Error(`Solver returned ${Array.isArray(response.hands) ? response.hands.length : 'no'} results for ${group.length} samples in ${groupId}`)
    }
    response.hands.forEach((hand, index) => {
      if (hand.error) throw new Error(`Could not generate ${group[index].id}: ${hand.error}`)
      const script = makeScript(group[index], hand, response)
      results.set(group[index].id, script)
      writeFileAtomically(path.join(options.output, `${script.id}.json`), JSON.stringify(script))
    })

    completedGroups++
    writeFileAtomically(checkpointFile, JSON.stringify({
      format: 'konor-mtt-generation',
      version: 1,
      planHash,
      seed: options.seed,
      count: options.count,
      boards: options.boards,
      candidateCount: candidates.length,
      groupCount: groups.size,
      completedGroups,
      savedHands: results.size,
      lastCompletedGroup: groupId,
      updatedAt: new Date().toISOString(),
    }))
    console.log(`Completed ${completedGroups}/${groups.size} solver groups; saved ${results.size}/${candidates.length} hand lines`)
  }

  if (results.size !== options.count) {
    throw new Error(`Generated ${results.size} hands; expected ${options.count}`)
  }

  mkdirSync(options.output, { recursive: true })
  const entries = candidates.map((candidate) => {
    const script = results.get(candidate.id)
    if (!script) throw new Error(`Missing generated hand ${candidate.id}`)
    return script
  })
  for (const script of entries) {
    const filename = path.join(options.output, `${script.id}.json`)
    if (!existsSync(filename)) writeFileAtomically(filename, JSON.stringify(script))
  }
  const index = {
    format: 'konor-mtt-full-hands',
    version: 1,
    count: entries.length,
    rangeType: 'gto',
    solver: 'chipEV',
    includesICM: false,
    hands: entries.map((script) => ({
      id: script.id,
      stack: script.stack,
      players: script.players,
      hero: script.hero,
      villain: script.villain,
      board: script.board,
      allInPreflop: script.postflop.allInPreflop,
    })),
  }
  writeFileAtomically(path.join(options.output, 'index.json'), JSON.stringify(index))

  writeFileAtomically(checkpointFile, JSON.stringify({
    format: 'konor-mtt-generation',
    version: 1,
    planHash,
    seed: options.seed,
    count: options.count,
    boards: options.boards,
    candidateCount: candidates.length,
    groupCount: groups.size,
    completedGroups: groups.size,
    savedHands: entries.length,
    complete: true,
    updatedAt: new Date().toISOString(),
  }))

  const totalBytes = Number(readdirSyncSafe(options.output, true))
  console.log(`\nDone: ${entries.length} MTT hand scripts in ${options.output}`)
  console.log(`Total JSON data: ${mib(totalBytes)}`)
  console.log(`Solver group responses are saved in ${groupDir} and can be reused after interruption.`)
}

function readdirSyncSafe(directory: string, sumBytes = false): boolean | number {
  if (!existsSync(directory)) return sumBytes ? 0 : false
  const entries = readdirSync(directory, { withFileTypes: true })
  if (!sumBytes) return entries.length > 0
  return entries.reduce((total, entry) => {
    const filename = path.join(directory, entry.name)
    if (entry.isDirectory()) return total + Number(readdirSyncSafe(filename, true))
    if (!entry.isFile()) return total
    return total + readFileSync(filename).byteLength
  }, 0)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
