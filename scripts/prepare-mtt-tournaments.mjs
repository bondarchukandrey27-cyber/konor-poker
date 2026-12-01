import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const folder = path.join(root, 'public', 'mtt-full-hands')
const index = JSON.parse(readFileSync(path.join(folder, 'index.json'), 'utf8'))
const catalog = { version: 1, sourceCount: index.hands.length, handSize: 50, groups: {} }
for (const players of [6, 8, 9]) {
  const positions = [...new Set(index.hands.filter((hand) => hand.players === players).map((hand) => hand.hero))]
  for (const seat of ['random', ...positions]) {
    const eligible = index.hands.filter((hand) => hand.players === players && (seat === 'random' || hand.hero === seat))
    const groups = []
    for (let offset = 0; offset < eligible.length; offset += 50) {
      const group = eligible.slice(offset, offset + 50)
      groups.push({ handIds: group.map((hand) => hand.id) })
    }
    catalog.groups[`${players}:${seat}`] = groups
  }
}

const output = path.join(root, 'public', 'mtt-tournaments', 'catalog.json')
mkdirSync(path.dirname(output), { recursive: true })
writeFileSync(output, JSON.stringify(catalog))
console.log(JSON.stringify({ sourceHands: catalog.sourceCount, decks: Object.keys(catalog.groups).length,
  tournaments: Object.values(catalog.groups).flat().length }, null, 2))
