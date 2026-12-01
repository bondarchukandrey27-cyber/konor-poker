import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const output = path.join(root, 'public', 'mtt-full-hands')
const generated = path.join(root, 'work', 'mtt-full-hands-ev')
const indexFile = path.join(output, 'index.json')
const index = JSON.parse(readFileSync(indexFile, 'utf8'))
const hands = index.hands.filter((hand) => !hand.allInPreflop)
const expectedHands = 1000
if (hands.length !== expectedHands) throw new Error(`Expected ${expectedHands} saved postflop hands, found ${hands.length}`)

// Match metadata to the exact exported EV vectors, including across suit relabels.
const groupDir = path.join(root, 'data', 'generated', 'mtt-full-hands-action-ev-20261129', 'groups')
const metadata = new Map()
const signature = (id, events) => JSON.stringify([id, events.filter((event) => event.type === 'decision' && Array.isArray(event.action_evs)).map((event) => event.action_evs)])
if (existsSync(groupDir)) {
  for (const name of readdirSync(groupDir).filter((name) => /^[a-f0-9]{24}\.json$/.test(name))) {
    const cache = JSON.parse(readFileSync(path.join(groupDir, name), 'utf8'))
    if (!cache.response || !Array.isArray(cache.ids) || !Array.isArray(cache.response.hands)) continue
    cache.response.hands.forEach((hand, index) => {
      if (hand.error || !hand.events.some((event) => event.type === 'decision' && Array.isArray(event.action_evs))) return
      const trace = []
      const nodeKeys = hand.events.map((event) => {
        const key = event.type === 'decision'
          ? name.slice(0, -5) + ':' + createHash('sha256').update(JSON.stringify(trace)).digest('hex').slice(0, 24)
          : null
        if (event.type === 'decision') trace.push(['action', event.player, event.selected])
        if (event.type === 'deal') trace.push(['deal', event.card])
        return key
      })
      metadata.set(signature(cache.ids[index], hand.events), {
        nodeKeys,
        config_hash: name.slice(0, -5),
        iterations: cache.response.iterations,
        exploitability_pct_of_pot: cache.response.exploitability_pct_of_pot,
        payoff_unit: cache.response.payoff_unit,
      })
    })
  }
}

const positions = ['SB', 'BB', 'UTG', 'UTG1', 'UTG2', 'LJ', 'HJ', 'CO', 'BTN']
let mergedHands = 0
let missingHands = 0
let mergedDecisions = 0
let minDecisions = Number.POSITIVE_INFINITY
let maxDecisions = 0

for (const hand of hands) {
  const file = path.join(output, `${hand.id}.json`)
  const evFile = path.join(generated, `${hand.id}.json`)
  if (!existsSync(evFile)) {
    missingHands++
    continue
  }
  const original = readFileSync(file, 'utf8')
  const saved = JSON.parse(original)
  const fresh = JSON.parse(readFileSync(evFile, 'utf8'))
  const solverMetadata = metadata.get(signature(hand.id, fresh.postflop.events))
  if (!solverMetadata || solverMetadata.payoff_unit !== 'chips') throw new Error(`Missing chip EV solver metadata for ${hand.id}`)
  if (saved.id !== fresh.id || saved.postflop.events.length !== fresh.postflop.events.length) {
    throw new Error(`Saved and generated line do not match for ${hand.id}`)
  }
  const heroPlayer = positions.indexOf(hand.hero) < positions.indexOf(hand.villain) ? 0 : 1
  let handDecisions = 0
  for (let i = 0; i < saved.postflop.events.length; i++) {
    const before = saved.postflop.events[i]
    const after = fresh.postflop.events[i]
    if (before.type !== after.type) throw new Error(`Event line changed at ${hand.id}, event ${i}`)
    const sameCards = (a, b) => Array.isArray(a) && Array.isArray(b) && JSON.stringify([...a].sort()) === JSON.stringify([...b].sort())
    if (before.type === 'deal' && (before.card !== after.card || !sameCards(before.board, after.board))) {
      throw new Error(`Dealt board changed at ${hand.id}, event ${i}`)
    }
    if (before.type !== 'decision') continue
    const cards = (combo) => typeof combo === 'string' ? combo.match(/[2-9TJQKA][cdhs]/g) : null
    if (!sameCards(before.board, after.board) || !sameCards(cards(before.combo), cards(after.combo)) ||
        Math.abs(before.pot - after.pot) > 1e-6 || before.stacks.some((value, index) => Math.abs(value - after.stacks[index]) > 1e-6)) {
      throw new Error(`Cards, pot or stacks changed at ${hand.id}, event ${i}`)
    }
    if (after.type !== 'decision' || before.player !== after.player || before.selected !== after.selected ||
        JSON.stringify(before.actions) !== JSON.stringify(after.actions) ||
        !Array.isArray(after.frequencies) || after.frequencies.length !== before.actions.length ||
        after.frequencies.some((frequency) => !Number.isFinite(frequency) || frequency < 0 || frequency > 1) ||
        Math.abs(after.frequencies.reduce((sum, frequency) => sum + frequency, 0) - 1) > 0.01) {
      throw new Error(`Invalid or mismatched solver decision at ${hand.id}, event ${i}`)
    }
    before.solver_node_id = solverMetadata.nodeKeys[i]
    before.frequencies = after.frequencies
    before.expected = after.expected
    if (before.player !== heroPlayer) continue
    if (!Array.isArray(after.action_evs) || after.action_evs.length !== before.actions.length ||
        after.action_evs.some((ev) => !Number.isFinite(ev))) {
      throw new Error(`Missing/invalid per-action EV for ${hand.id}, event ${i}`)
    }
    before.action_evs = after.action_evs
    before.best_ev = Math.max(...after.action_evs)
    before.action_ev_losses = after.action_evs.map((ev) => Math.max(0, before.best_ev - ev))
    before.ev_unit = 'bb'
    before.solver_node_id = solverMetadata.nodeKeys[i]
    handDecisions++
    mergedDecisions++
  }
  if (handDecisions === 0) throw new Error(`No hero postflop EV decisions in ${hand.id}`)
  const { nodeKeys, ...provenance } = solverMetadata
  saved.postflop.solver = { ...provenance, engine_revision: '5fc7ee3d92b823b6c58e4f58cbee7d50d5e9e6de', ev_convention: 'net-chips-from-flop-root', includesICM: false }
  minDecisions = Math.min(minDecisions, handDecisions)
  maxDecisions = Math.max(maxDecisions, handDecisions)
  const serialized = JSON.stringify(saved)
  if (serialized !== original) {
    const temporary = `${file}.${process.pid}.tmp`
    writeFileSync(temporary, serialized)
    renameSync(temporary, file)
  }
  mergedHands++
  if (mergedHands % 100 === 0) console.log(`Merged EV for ${mergedHands}/${hands.length} hands`)
}

if (mergedHands === 0) throw new Error('No saved hands have generated action EV data.')
console.log(JSON.stringify({ mergedHands, missingHands, mergedDecisions, minHeroDecisionsPerHand: minDecisions, maxHeroDecisionsPerHand: maxDecisions, preservedIndexCount: index.hands.length, indexFile }, null, 2))
