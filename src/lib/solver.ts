export const MTT_SOLVER_SPOT = {
  board: ['Qs', 'Jh', '2h'],
  effectiveStack: 17,
  startingStack: 20,
  startingPot: 5.5,
  positions: ['BTN', 'BB'],
} as const

export type SolverAction = {
  kind: string
  amount?: number
}

export type SolverNode = {
  node: number
  line: string
  street: string
  player: number
  actions: SolverAction[]
  combos: number[]
  strategy: number[]
}

type SolverIndex = {
  ev?: { configHash: string; shardNodeSpan: number }
  header: {
    config: {
      board: string
      effective_stack: number
      starting_pot: number
    }
  }
  count: number
  lineIndex: Record<string, string>
}

export type SolverActionFrequency = {
  action: SolverAction
  probability: number
  frequency: number
}

export type SolverScriptAction = {
  a: 'X' | 'B' | 'R' | 'C' | 'F' | 'AI'
  bb?: number
  to?: number
}

const BASE = '/solver/mtt20-btn-bb'

let indexPromise: Promise<SolverIndex> | null = null

const shardCache = new Map<
  string,
  Promise<Map<string, SolverNode>>
>()

function getIndex(): Promise<SolverIndex> {
  if (!indexPromise) {
    indexPromise = fetch(`${BASE}/index.json`).then(async (r) => {
      if (!r.ok) {
        throw new Error('Не удалось загрузить индекс MTT solver')
      }

      const index = (await r.json()) as SolverIndex
      const config = index.header?.config
      const board = MTT_SOLVER_SPOT.board.join(' ')

      if (
        config?.board !== board ||
        config.effective_stack !== MTT_SOLVER_SPOT.effectiveStack ||
        config.starting_pot !== MTT_SOLVER_SPOT.startingPot ||
        !Number.isInteger(index.count) ||
        index.count <= 0
      ) {
        throw new Error('MTT solver export does not match the supported BTN vs BB spot')
      }

      return index
    }).catch((error) => {
      indexPromise = null
      throw error
    })
  }

  return indexPromise
}

async function decompressGzip(buffer: ArrayBuffer): Promise<string> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Браузер не поддерживает распаковку gzip')
  }

  const stream = new Blob([buffer])
    .stream()
    .pipeThrough(new DecompressionStream('gzip'))

  return new Response(stream).text()
}

async function getShard(
  filename: string,
): Promise<Map<string, SolverNode>> {
  let cached = shardCache.get(filename)

  if (!cached) {
    cached = (async () => {
      const response = await fetch(`${BASE}/${filename}`)

      if (!response.ok) {
        throw new Error(
          `Не удалось загрузить solver shard: ${filename}`,
        )
      }

      const content = await decompressGzip(
        await response.arrayBuffer(),
      )

      const nodes = new Map<string, SolverNode>()

      for (const line of content.split('\n')) {
        if (!line) continue

        const node = JSON.parse(line) as SolverNode
        nodes.set(node.line, node)
      }

      return nodes
    })()

    shardCache.set(filename, cached)

    cached.catch(() => {
      shardCache.delete(filename)
    })
  }

  return cached
}

function cardValue(card: string): number {
  if (!/^[2-9TJQKA][cdhs]$/i.test(card)) {
    throw new Error(`Некорректная карта: ${card}`)
  }

  return (
    '23456789TJQKA'.indexOf(card[0].toUpperCase()) * 4 +
    'cdhs'.indexOf(card[1].toLowerCase())
  )
}

export function solverComboIndex(
  aCard: string,
  bCard: string,
): number {
  const a = cardValue(aCard)
  const b = cardValue(bCard)

  if (a === b) {
    throw new Error('Карты комбинации должны отличаться')
  }

  const lo = Math.min(a, b)
  const hi = Math.max(a, b)

  return (
    lo * 51 -
    (lo * lo - lo) / 2 +
    hi -
    lo -
    1
  )
}

export async function getMttSolverNode(
  line: string,
): Promise<SolverNode | null> {
  const index = await getIndex()
  const filename = index.lineIndex[line]

  if (!filename) return null

  const shard = await getShard(filename)

  return shard.get(line) ?? null
}

/** Available turn/river cards immediately following an action-complete node. */
export async function getMttSolverChanceCards(line: string): Promise<string[]> {
  const index = await getIndex()
  const prefix = line ? `${line},` : ''
  const cards = new Set<string>()
  for (const candidate of Object.keys(index.lineIndex)) {
    if (!candidate.startsWith(prefix)) continue
    const token = candidate.slice(prefix.length).split(',', 1)[0]
    if (/^[2-9TJQKA][cdhs]$/i.test(token)) cards.add(`${token[0].toUpperCase()}${token[1].toLowerCase()}`)
  }
  return [...cards].sort((a, b) => '23456789TJQKA'.indexOf(a[0]) - '23456789TJQKA'.indexOf(b[0]) || 'cdhs'.indexOf(a[1]) - 'cdhs'.indexOf(b[1]))
}

export function solverComboHandLabel(combo: number): string | null {
  const ranks = '23456789TJQKA'
  const suits = 'cdhs'
  for (let a = 0; a < 52; a++) {
    for (let b = a + 1; b < 52; b++) {
      if (solverComboIndex(`${ranks[Math.floor(a / 4)]}${suits[a % 4]}`, `${ranks[Math.floor(b / 4)]}${suits[b % 4]}`) !== combo) continue
      return solverHandLabelFromCards(`${ranks[Math.floor(a / 4)]}${suits[a % 4]}`, `${ranks[Math.floor(b / 4)]}${suits[b % 4]}`)
    }
  }
  return null
}

export function solverHandLabelFromCards(aCard: string, bCard: string): string | null {
  if (!/^[2-9TJQKA][cdhs]$/i.test(aCard) || !/^[2-9TJQKA][cdhs]$/i.test(bCard) || aCard.toLowerCase() === bCard.toLowerCase()) return null
  const rankA = aCard[0].toUpperCase()
  const rankB = bCard[0].toUpperCase()
  const high = '23456789TJQKA'.indexOf(rankA) > '23456789TJQKA'.indexOf(rankB) ? rankA : rankB
  const low = high === rankA ? rankB : rankA
  return high === low ? `${high}${low}` : `${high}${low}${aCard[1].toLowerCase() === bCard[1].toLowerCase() ? 's' : 'o'}`
}

export async function getMttSolverStrategy(
  line: string,
  hand: [string, string],
): Promise<SolverActionFrequency[] | null> {
  const node = await getMttSolverNode(line)

  if (!node) return null

  const combo = solverComboIndex(hand[0], hand[1])
  const position = node.combos.indexOf(combo)

  if (position < 0) return null

  const count = node.combos.length
  const total = node.actions.reduce((sum, _, i) => sum + node.strategy[i * count + position], 0)
  if (!Number.isFinite(total) || total <= 0) return null

  return node.actions.map((action, i) => {
    const probability =
      node.strategy[i * count + position] / total

    return {
      action,
      probability,
      frequency: probability * 100,
    }
  })
}

/** Solver action -> token used in exported tree line. */
export function solverActionToken(action: SolverAction): string {
  const kind = action.kind.toLowerCase()

  switch (kind) {
    case 'check':
      return 'check'

    case 'bet':
      return `bet:${Number(action.amount ?? 0).toFixed(2)}`

    case 'raise':
      return `raise:${Number(action.amount ?? 0).toFixed(2)}`

    case 'call':
      return 'call'

    case 'fold':
      return 'fold'

    case 'allin':
    case 'all-in':
      return 'allin'

    default:
      throw new Error(
        `Неизвестное действие solver: ${action.kind}`,
      )
  }
}

/** Solver action -> action understood by FullHandTrainer. */
export function solverActionToScript(
  action: SolverAction,
  callTo?: number,
): SolverScriptAction {
  const kind = action.kind.toLowerCase()
  const amount = kind === 'call' ? callTo : action.amount

  switch (kind) {
    case 'check':
      return { a: 'X' }

    case 'bet':
      return {
        a: 'B',
        bb: amount,
        to: amount,
      }

    case 'raise':
      return {
        a: 'R',
        bb: amount,
        to: amount,
      }

    case 'call':
      return {
        a: 'C',
        bb: amount,
        to: amount,
      }

    case 'fold':
      return { a: 'F' }

    case 'allin':
    case 'all-in':
      return {
        a: 'AI',
        bb: amount,
        to: amount,
      }

    default:
      throw new Error(
        `Неизвестное действие solver: ${action.kind}`,
      )
  }
}

/** Select an action index according to the solver's mixed strategy. */
export function sampleSolverAction(
  strategy: SolverActionFrequency[],
  rng: () => number = Math.random,
): number {
  const total = strategy.reduce(
    (sum, item) => sum + item.probability,
    0,
  )

  if (total <= 0) return 0

  let roll = rng() * total

  for (let i = 0; i < strategy.length; i++) {
    roll -= strategy[i].probability

    if (roll <= 0) return i
  }

  return strategy.length - 1
}

/** Most frequently used action in the combo's strategy. */
export function bestSolverAction(
  strategy: SolverActionFrequency[],
): number {
  let best = 0

  for (let i = 1; i < strategy.length; i++) {
    if (
      strategy[i].probability >
      strategy[best].probability
    ) {
      best = i
    }
  }

  return best
}


export interface SolverNodeEvs {
  node: number
  line: string
  unit: 'bb'
  scale: 10000
  profile_hash: string
  config_hash: string
  best_evs_q: (number | null)[]
  action_ev_losses_q: (number | null)[]
  action_evs_q: (number | null)[]
}

const evShardCache = new Map<string, Promise<Map<number, SolverNodeEvs>>>()

/** Exact same-node values, also reusable by the postflop range viewer. */
export async function getMttSolverNodeEvs(node: SolverNode): Promise<SolverNodeEvs | null> {
  try {
    const index = await getIndex()
    const originalShard = index.lineIndex[node.line]
    if (!originalShard) return null
    if (index.ev?.shardNodeSpan !== 128) return null
    const filename = `ev-${String(Math.floor(node.node / 128)).padStart(6, '0')}.jsonl.gz`
    let pending = evShardCache.get(filename)
    if (!pending) {
      pending = (async () => {
        const response = await fetch(`${BASE}/${filename}`)
        if (!response.ok) throw new Error('EV shard unavailable')
        const content = await decompressGzip(await response.arrayBuffer())
        return new Map(content.split('\n').filter(Boolean).map((line) => {
          const record = JSON.parse(line) as SolverNodeEvs
          return [record.node, record]
        }))
      })()
      if (evShardCache.size >= 8) evShardCache.delete(evShardCache.keys().next().value!)
      evShardCache.set(filename, pending)
      pending.catch(() => evShardCache.delete(filename))
    }
    const record = (await pending).get(node.node)
    if (!record || record.line !== node.line || record.unit !== 'bb' || record.scale !== 10000 || record.action_evs_q.length !== node.strategy.length) return null
    const configDigest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(index.header.config)))
    const configHash = [...new Uint8Array(configDigest)].map((value) => value.toString(16).padStart(2, '0')).join('')
    if (record.config_hash !== configHash || index.ev.configHash !== configHash) return null
    const text = JSON.stringify({ node: node.node, line: node.line, street: node.street, player: node.player, combos: node.combos, actions: node.actions, strategy: node.strategy })
    const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
    const hash = [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, '0')).join('')
    return hash === record.profile_hash ? record : null
  } catch { return null }
}

export async function getMttSolverActionEvs(node: SolverNode, hand: [string, string]): Promise<number[] | undefined> {
  const slot = node.combos.indexOf(solverComboIndex(hand[0], hand[1]))
  if (slot < 0) return undefined
  const record = await getMttSolverNodeEvs(node)
  if (!record) return undefined
  const values = node.actions.map((_, action) => record.action_evs_q[action * node.combos.length + slot])
  if (values.some((value) => value === null || !Number.isInteger(value))) return undefined
  return values.map((value) => value! / record.scale)
}
