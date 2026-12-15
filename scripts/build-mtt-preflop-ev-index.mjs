import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const folder = path.join(root, 'public', 'mtt-full-hands')
const index = JSON.parse(readFileSync(path.join(folder, 'index.json'), 'utf8'))
const nodes = []

for (const entry of index.hands) {
  const hand = JSON.parse(readFileSync(path.join(folder, `${entry.id}.json`), 'utf8'))
  hand.preflop.decisions.forEach((decision, decisionIndex) => {
    if (!decision.ev || decision.ev.source !== 'terminal-all-in-equity') return
    nodes.push({
      handId: entry.id,
      decisionIndex,
      stack: hand.stack,
      players: hand.players,
      hero: hand.hero,
      villain: decision.villain,
      scenario: decision.scenario,
      handClass: decision.state.seats[decision.state.toAct]?.hand,
      evSource: decision.ev.source,
      nodeKey: decision.ev.node_key,
    })
  })
}

mkdirSync(folder, { recursive: true })
writeFileSync(path.join(folder, 'preflop-ev-index.json'), JSON.stringify({
  version: 1,
  source: 'mtt-full-hands',
  count: nodes.length,
  policy: 'exact-terminal-only',
  nodes,
}))
console.log(JSON.stringify({ count: nodes.length, source: 'mtt-full-hands', policy: 'exact-terminal-only' }, null, 2))
