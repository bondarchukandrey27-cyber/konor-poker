import { canonicalConfig, mapCard, remapEvent } from '@/lib/mttEvCanonical'
import { createHash, randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import path from 'node:path'
import type { RangeEntry } from '@/data/types'
import type { MttFullHandIndexEntry, MttFullHandScript } from '@/lib/mttFullHands'
import { type Card } from '@/lib/cards'
import type { MttHandSetup, MttRangeSets } from '@/lib/mttHandSim'
import { buildMttSolverRequest } from '@/lib/mttPostflopRange'
import type { MttSolverEvent } from '@/lib/mttSolverClient'
import type { Stack } from '@/lib/scenarios'

const ROOT = process.cwd()
const STACKS: Stack[] = [5, 10, 20, 40, 100]
const SERVICE = process.env.SOLVER_SERVICE_URL ?? 'http://127.0.0.1:8787'
const PROGRESS = path.join(ROOT, 'data', 'generated', 'mtt-full-hands-action-ev-20261129')
const GROUP_DIR = path.join(PROGRESS, 'groups')
const OUTPUT = path.join(ROOT, 'work', 'mtt-full-hands-ev')
const isDryRun = process.argv.includes('--dry-run')
const retrySkipped = process.argv.includes('--retry-skipped')
const maxGroups = Number(process.argv.find((arg) => arg.startsWith('--max-groups='))?.split('=')[1] ?? Number.POSITIVE_INFINITY)

type GuidedEvent =
  | { type: 'decision'; player: 0 | 1; selected: number }
  | { type: 'deal'; card: string }

interface SolverSample {
  hero_player: 0 | 1
  oop_cards: [string, string]
  ip_cards: [string, string]
  seed: number
  line: GuidedEvent[]
}

interface ScriptedHand extends MttFullHandIndexEntry {
  allInPreflop: boolean
}

interface Candidate {
  id: string
  config: string
  sample: SolverSample
  inverseSuits: Record<string, string>
}

interface SolverBatchResponse {
  iterations: number
  exploitability_pct_of_pot: number | null
  payoff_unit: 'chips' | 'cste'
  solve_seconds: number
  preflight: { estimated_peak_bytes: number; nodes: { total: number; decision: number; chance: number } }
  hands: Array<{ events: MttSolverEvent[]; error: string | null }>
}

function atomicWrite(file: string, contents: string): void {
  mkdirSync(path.dirname(file), { recursive: true })
  const temp = file + '.' + process.pid + '.' + randomUUID() + '.tmp'
  writeFileSync(temp, contents)
  renameSync(temp, file)
}

function loadRanges(): MttRangeSets {
  const result: MttRangeSets = {}
  for (const stack of STACKS) {
    const filename = path.join(ROOT, 'public', 'ranges', 'MTT_' + stack + '_GTO.json')
    if (!existsSync(filename)) throw new Error('Missing GTO range file: ' + filename)
    result[stack] = JSON.parse(readFileSync(filename, 'utf8')) as RangeEntry[]
  }
  return result
}

function toCard(text: string): Card {
  return { rank: text[0] as Card['rank'], suit: text[1] as Card['suit'] }
}

function toGuidedLine(events: MttSolverEvent[]): GuidedEvent[] {
  const line: GuidedEvent[] = []
  for (const event of events) {
    if (event.type === 'decision') line.push({ type: 'decision', player: event.player, selected: event.selected })
    else if (event.type === 'deal') line.push({ type: 'deal', card: event.card })
  }
  return line
}

/** Restore the sizing tree used by the saved 2026 MTT library. */
function savedHandConfig(config: string): string {
  const header = config.split('[sizings.oop.flop]')[0].replace('raise_cap = 1', 'raise_cap = 0')
  return header + [
    '[sizings.oop.flop]', 'bet = { percents = [50.0] }', '',
    '[sizings.ip.flop]', 'bet = { percents = [50.0] }', '',
    '[sizings.oop.turn]', 'bet = { percents = [75.0] }', '',
    '[sizings.ip.turn]', 'bet = { percents = [75.0] }', '',
    '[sizings.oop.river]', 'bet = { percents = [75.0], allin = true }', '',
    '[sizings.ip.river]', 'bet = { percents = [75.0], allin = true }', '',
  ].join('\n')
}

function createCandidates(index: ScriptedHand[], ranges: MttRangeSets): Map<string, Candidate[]> {
  const groups = new Map<string, Candidate[]>()
  let built = 0
  for (const entry of index) {
    if (entry.allInPreflop) continue
    const file = path.join(ROOT, 'public', 'mtt-full-hands', entry.id + '.json')
    const hand = JSON.parse(readFileSync(file, 'utf8')) as MttFullHandScript
    const setup: MttHandSetup = {
      players: hand.players,
      rangeType: 'gto',
      stacks: Array.from({ length: hand.players }, () => hand.stack),
    }
    const board = hand.board.slice(0, 3).map(toCard)
    const request = buildMttSolverRequest(hand.preflop.completed, setup, ranges, board)
    if (!request) throw new Error('Cannot rebuild solver request for saved hand ' + hand.id)
    const seed = createHash('sha256').update(hand.id).digest().readUInt32BE(0)
    const sample: SolverSample = {
      hero_player: request.hero_player,
      oop_cards: request.oop_cards,
      ip_cards: request.ip_cards,
      seed,
      line: toGuidedLine(hand.postflop.events),
    }
    const canonical = canonicalConfig(savedHandConfig(request.config_toml))
    sample.oop_cards = sample.oop_cards.map((card) => mapCard(card, canonical.mapping)) as [string, string]
    sample.ip_cards = sample.ip_cards.map((card) => mapCard(card, canonical.mapping)) as [string, string]
    sample.line = sample.line.map((event) => event.type === 'deal' ? { ...event, card: mapCard(event.card, canonical.mapping) } : event)
    const group = groups.get(canonical.config) ?? []
    group.push({ id: hand.id, config: canonical.config, sample, inverseSuits: canonical.inverseSuits })
    groups.set(canonical.config, group)
    built++
  }
  console.log('Rebuilt exact configs for ' + built + ' saved postflop hands.')
  return groups
}

function solveGroup(config: string, candidates: Candidate[]): Promise<SolverBatchResponse> {
  const token = process.env.SOLVER_SERVICE_TOKEN
  const url = new URL(SERVICE + '/batch')
  const request = url.protocol === 'https:' ? httpsRequest : httpRequest
  const body = JSON.stringify({
    config_toml: config,
    samples: candidates.map((candidate) => candidate.sample),
  })

  return new Promise((resolve, reject) => {
    const req = request(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'content-length': Buffer.byteLength(body),
        ...(token ? { authorization: 'Bearer ' + token } : {}),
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
          reject(new Error('Rust solver returned invalid JSON (' + (response.statusCode ?? 'unknown') + ')'))
          return
        }
        if ((response.statusCode ?? 500) < 200 || (response.statusCode ?? 500) >= 300) {
          reject(new Error(result.error ?? ('Rust solver batch failed (' + response.statusCode + ')')))
          return
        }
        resolve(result as SolverBatchResponse)
      })
    })
    req.setTimeout(2 * 60 * 60 * 1000, () => req.destroy(new Error('Rust solver batch exceeded 2 hours')))
    req.on('error', reject)
    req.end(body)
  })
}

function candidatePlanKey(index: ScriptedHand[]): string {
  const hash = createHash('sha256').update('mtt-action-ev-suit-plan-v1')
  for (const stack of STACKS) hash.update(readFileSync(path.join(ROOT, 'public', 'ranges', `MTT_${stack}_GTO.json`)))
  for (const entry of index) {
    if (entry.allInPreflop) continue
    const hand = JSON.parse(readFileSync(path.join(ROOT, 'public', 'mtt-full-hands', entry.id + '.json'), 'utf8')) as MttFullHandScript
    hash.update(JSON.stringify({ id: entry.id, board: hand.board, preflop: hand.preflop.completed, line: toGuidedLine(hand.postflop.events) }))
  }
  return hash.digest('hex')
}

async function main(): Promise<void> {
  const indexPath = path.join(ROOT, 'public', 'mtt-full-hands', 'index.json')
  const indexData = JSON.parse(readFileSync(indexPath, 'utf8')) as { count: number; hands: ScriptedHand[] }
  if (indexData.count !== 1100 || indexData.hands.length !== 1100) {
    throw new Error('Expected the current 1100-hand Mini App pack; index changed.')
  }
  const planPath = path.join(PROGRESS, 'suit-plan-v1.json')
  const planKey = candidatePlanKey(indexData.hands)
  let groups: Map<string, Candidate[]>
  if (existsSync(planPath)) {
    const plan = JSON.parse(readFileSync(planPath, 'utf8')) as { key: string; groups: Array<[string, Candidate[]]> }
    groups = plan.key === planKey ? new Map(plan.groups) : createCandidates(indexData.hands, loadRanges())
    if (plan.key !== planKey) atomicWrite(planPath, JSON.stringify({ key: planKey, groups: [...groups] }))
  } else {
    groups = createCandidates(indexData.hands, loadRanges())
    atomicWrite(planPath, JSON.stringify({ key: planKey, groups: [...groups] }))
  }
  const postflopCount = indexData.hands.filter((hand) => !hand.allInPreflop).length
  if (postflopCount !== 1000) throw new Error('Expected exactly 1000 saved postflop scripts.')
  console.log('Solver configs: ' + groups.size + '; saved lines: ' + postflopCount + '; all-in examples: 100')
  if (isDryRun) {
    console.log('Dry run: exact saved-line config grouping looks ready.')
    return
  }

  mkdirSync(GROUP_DIR, { recursive: true })
  mkdirSync(OUTPUT, { recursive: true })
  let completed = 0
  let skippedGroups = 0
  let savedHands = 0
  const selectedGroups = [...groups].slice(0, Math.max(0, maxGroups))
  for (const [config, candidates] of selectedGroups) {
    const groupId = createHash('sha256').update(config).digest('hex').slice(0, 24)
    const cacheFile = path.join(GROUP_DIR, groupId + '.json')
    const skippedFile = path.join(GROUP_DIR, groupId + '.skipped.json')
    const ids = candidates.map((candidate) => candidate.id)
    if (!retrySkipped && existsSync(skippedFile)) {
      const skipped = JSON.parse(readFileSync(skippedFile, 'utf8')) as { ids?: string[] }
      if (JSON.stringify(skipped.ids) === JSON.stringify(ids)) {
        completed++
        skippedGroups++
        console.log('Skipped previously memory-limited group ' + completed + '/' + groups.size)
        continue
      }
    }
    let response: SolverBatchResponse | null = null
    let freshlySolved = false
    if (existsSync(cacheFile)) {
      const cached = JSON.parse(readFileSync(cacheFile, 'utf8')) as { ids?: string[]; response?: SolverBatchResponse }
      if (JSON.stringify(cached.ids) === JSON.stringify(ids) && cached.response?.hands?.every((hand) => hand.events.every((event) =>
        event.type !== 'decision' || !event.action_evs || event.action_evs.length === event.actions.length)) &&
        cached.response?.hands.length === candidates.length &&
        cached.response.hands.every((hand, index) => {
          const hero = candidates[index].sample.hero_player
          const decisions = hand.events.filter((event) => event.type === 'decision' && event.player === hero)
          return decisions.length > 0 && decisions.every((event) =>
            event.type === 'decision' && Array.isArray(event.action_evs) && event.action_evs.length === event.actions.length)
        })) {
        response = cached.response
      }
    }
    if (!response) {
      try {
        response = await solveGroup(config, candidates)
        freshlySolved = true
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        if (!message.includes('Estimated peak memory')) throw error
        atomicWrite(skippedFile, JSON.stringify({ ids, error: message, updatedAt: new Date().toISOString() }))
        completed++
        skippedGroups++
        atomicWrite(path.join(PROGRESS, 'checkpoint.json'), JSON.stringify({
          format: 'konor-mtt-action-ev', version: 1, totalGroups: groups.size,
          completedGroups: completed, savedHands, skippedGroups, updatedAt: new Date().toISOString(),
        }))
        console.log('Skipped memory-limited group ' + completed + '/' + groups.size + ' (' + candidates.length + ' hands).')
        continue
      }
      if (response.hands.length !== candidates.length) throw new Error('Wrong solver result count for group ' + groupId)
      atomicWrite(cacheFile, JSON.stringify({ ids, response }))
    }

    const failures: Array<{ id: string; error: string }> = []
    let groupSaved = 0
    response.hands.forEach((solved, index) => {
      const candidate = candidates[index]
      const heroDecisions = solved.events.filter((event) => event.type === 'decision' && event.player === candidate.sample.hero_player)
      if (solved.error || heroDecisions.length === 0 || heroDecisions.some((event) =>
        event.type !== 'decision' || !Array.isArray(event.action_evs) || event.action_evs.length !== event.actions.length || event.action_evs.some((ev) => !Number.isFinite(ev)))) {
        failures.push({ id: candidate.id, error: solved.error ?? 'Solver EV is unavailable for a hero decision.' })
        return
      }
      const target = path.join(OUTPUT, candidate.id + '.json')
      const serialized = JSON.stringify({ id: candidate.id, postflop: { events: solved.events.map((event) => remapEvent(event, candidate.inverseSuits)) } })
      if (!existsSync(target) || readFileSync(target, 'utf8') !== serialized) atomicWrite(target, serialized)
      groupSaved++
    })
    if (failures.length) {
      atomicWrite(path.join(GROUP_DIR, groupId + '.errors.json'), JSON.stringify({ failures, updatedAt: new Date().toISOString() }))
      console.error('Unable to compute EV for ' + failures.length + ' hands in group ' + groupId)
    }
    savedHands += groupSaved
    completed++
    atomicWrite(path.join(PROGRESS, 'checkpoint.json'), JSON.stringify({
      format: 'konor-mtt-action-ev',
      version: 1,
      totalGroups: groups.size,
      completedGroups: completed,
      savedHands,
      skippedGroups,
      updatedAt: new Date().toISOString(),
    }))
    if (freshlySolved || completed === selectedGroups.length) execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'merge-mtt-action-evs.mjs')], { cwd: ROOT, stdio: 'inherit' })
    console.log('Completed EV solver group ' + completed + '/' + groups.size + ' (' + candidates.length + ' hands)')
  }

  console.log('Finished EV calculation for ' + savedHands + ' hands; skipped ' + skippedGroups + ' of ' + completed + ' processed groups. Merge the action_evs into the current Mini App pack.')
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
