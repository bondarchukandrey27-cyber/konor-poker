import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const folder = path.join(root, 'public', 'mtt-full-hands')
const index = JSON.parse(readFileSync(path.join(folder, 'index.json'), 'utf8'))
const hands = new Map(index.hands.map((entry) => [entry.id, JSON.parse(readFileSync(path.join(folder, `${entry.id}.json`), 'utf8'))]))
const order = ['SB', 'BB', 'UTG', 'UTG1', 'UTG2', 'LJ', 'HJ', 'CO', 'BTN']
const patterns = [
  { kind: 'blind_call', stage: 'preflop' },
  { kind: 'late_open', stage: 'preflop' },
  { kind: 'preflop_open', stage: 'preflop' },
  { kind: 'preflop_fold', stage: 'preflop' },
  ...['flop', 'turn', 'river'].flatMap((stage) => [
    { kind: `${stage}_bet`, stage },
    { kind: `${stage}_check`, stage },
    { kind: `${stage}_call`, stage },
  ]),
]

function feature(hand, kind) {
  const villain = hand.villain
  if (kind === 'blind_call' || kind === 'late_open' || kind === 'preflop_open' || kind === 'preflop_fold') {
    const actions = hand.preflop.completed.actionHistory.filter((action) => action.position === villain)
    if (kind === 'blind_call') {
      if (villain !== 'BB' && villain !== 'SB') return null
      const facing = actions.find((action) => action.scenario === 'vs-raise')
      return facing ? { hit: facing.action === 'call' } : null
    }
    if (kind === 'preflop_fold') {
      const facing = actions.find((action) => action.scenario === 'vs-raise')
      return facing ? { hit: facing.action === 'fold' } : null
    }
    if (kind === 'late_open' && villain !== 'BTN' && villain !== 'CO') return null
    const opening = actions.find((action) => action.scenario === 'open')
    return opening ? { hit: opening.action === 'raise' } : null
  }

  const street = kind.split('_')[0]
  const target = kind.split('_')[1]
  const heroPlayer = order.indexOf(hand.hero) < order.indexOf(villain) ? 0 : 1
  const decisions = hand.postflop.events.filter((event) => event.type === 'decision' && event.player !== heroPlayer && event.street === street)
  for (const decision of decisions) {
    const options = decision.actions.map((action) => action.kind)
    const selected = decision.actions[decision.selected]?.kind
    if ((target === 'bet' || target === 'check') && options.includes('check') && options.some((kind) => kind === 'bet' || kind === 'raise' || kind === 'allin')) {
      return { hit: target === 'check' ? selected === 'check' : ['bet', 'raise', 'allin'].includes(selected) }
    }
    if (target === 'call' && options.includes('fold') && options.includes('call')) return { hit: selected === 'call' }
  }
  return null
}

function supportsStage(hand, stage) {
  return stage === 'preflop' || hand.postflop.events.some((event) => event.type === 'decision' && event.street === stage)
}

function candidateAt(group, indexInGroup, pattern, preparedScouting = false, scoutingPool = group) {
  const current = group[indexInGroup]
  const hand = hands.get(current.id)
  if (!supportsStage(hand, pattern.stage)) return null
  const evidence = (preparedScouting ? scoutingPool.filter((entry) => entry.id !== current.id) : group.slice(0, indexInGroup))
    .filter((entry) => entry.villain === current.villain)
  const observations = evidence.map((entry) => ({ id: entry.id, value: feature(hands.get(entry.id), pattern.kind) })).filter((item) => item.value !== null)
  const evidenceIds = observations.filter((item) => item.value.hit).map((item) => item.id)
  if (observations.length < 4 || evidenceIds.length < 3 || evidenceIds.length / observations.length < 0.6) return null
  return {
    id: `${indexInGroup + 1}-${current.villain}-${pattern.kind}`,
    triggerHand: indexInGroup + 1,
    handId: current.id,
    position: current.villain,
    kind: pattern.kind,
    stage: pattern.stage,
    hits: evidenceIds.length,
    observed: observations.length,
    evidenceIds,
    ...(preparedScouting ? { preparedScouting: true } : {}),
  }
}

function notesFor(group, scoutingPool) {
  const notes = []
  const originalNotes = []
  // Scouting reads are prepared from this tournament's saved hands, so an early
  // read may cite a later hand in the deck. The evidence is never invented.
  for (let index = 0; index < Math.min(5, group.length); index++) {
    const earlyPatterns = patterns.filter((pattern) => pattern.stage === 'preflop')
    let candidates = earlyPatterns.map((pattern) => candidateAt(group, index, pattern, true)).filter(Boolean)
    if (!candidates.length) candidates = earlyPatterns.map((pattern) => candidateAt(group, index, pattern, true, scoutingPool)).filter(Boolean)
    candidates.sort((a, b) => b.hits - a.hits || b.hits / b.observed - a.hits / a.observed)
    if (candidates[0]) notes.push(candidates[0])
  }
  const windows = [[9, 21], [22, 35], [36, 50]]
  for (const [first, last] of windows) {
    const candidates = []
    for (let handNumber = first; handNumber <= Math.min(last, group.length); handNumber++) {
      for (const pattern of patterns.filter((item) => item.kind !== 'preflop_open' && item.kind !== 'preflop_fold')) {
        const note = candidateAt(group, handNumber - 1, pattern)
        if (!note || originalNotes.some((previous) => previous.kind === note.kind && previous.position === note.position)) continue
        const diversity = originalNotes.some((previous) => previous.position === note.position) ? 0 : 5
        const score = note.hits + note.hits / note.observed * 3 + diversity - Math.abs(handNumber - (first + last) / 2) * 0.12
        candidates.push({ note, score })
      }
    }
    candidates.sort((a, b) => b.score - a.score || a.note.triggerHand - b.note.triggerHand)
    if (candidates[0]) originalNotes.push(candidates[0].note)
  }
  return [...notes, ...originalNotes].sort((a, b) => a.triggerHand - b.triggerHand)
}

const catalog = { version: 1, sourceCount: index.hands.length, handSize: 50, groups: {} }
for (const players of [6, 8, 9]) {
  const positions = [...new Set(index.hands.filter((hand) => hand.players === players).map((hand) => hand.hero))]
  for (const seat of ['random', ...positions]) {
    const eligible = index.hands.filter((hand) => hand.players === players && (seat === 'random' || hand.hero === seat))
    const groups = []
    for (let offset = 0; offset < eligible.length; offset += 50) {
      const group = eligible.slice(offset, offset + 50)
      groups.push({ handIds: group.map((hand) => hand.id), notes: notesFor(group, index.hands.filter((hand) => hand.players === players)) })
    }
    catalog.groups[`${players}:${seat}`] = groups
  }
}

const output = path.join(root, 'public', 'mtt-tournaments', 'catalog.json')
mkdirSync(path.dirname(output), { recursive: true })
writeFileSync(output, JSON.stringify(catalog))
const counts = Object.values(catalog.groups).flat().map((group) => group.notes.length)
console.log(JSON.stringify({ sourceHands: catalog.sourceCount, decks: Object.keys(catalog.groups).length, tournaments: counts.length, notes: counts.reduce((a, b) => a + b, 0), noteDistribution: counts.reduce((result, count) => ({ ...result, [count]: (result[count] ?? 0) + 1 }), {}) }, null, 2))
