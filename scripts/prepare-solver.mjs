import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import zlib from 'node:zlib'

async function main() {
  const source = 'mtt20-btn-bb-export-v2.ndjson.gz'
  const output = 'public/solver/mtt20-btn-bb'
  const chunkSize = 500

  if (!fs.existsSync(source)) throw new Error(`Missing ${source}`)

  fs.mkdirSync(output, { recursive: true })

  const input = readline.createInterface({
    input: fs.createReadStream(source).pipe(zlib.createGunzip()),
    crlfDelay: Infinity,
  })

  let header
  let records = []
  let part = 0
  let count = 0
  const lineIndex = {}

  for await (const line of input) {
    if (!line) continue

    if (!header) {
      header = JSON.parse(line)
      continue
    }

    const node = JSON.parse(line)
    const filename = `part-${String(part).padStart(3, '0')}.jsonl.gz`

    lineIndex[node.line] = filename
    records.push(line)
    count++

    if (records.length === chunkSize) {
      fs.writeFileSync(
        path.join(output, filename),
        zlib.gzipSync(records.join('\n') + '\n', { level: 9 }),
      )
      records = []
      part++
      if (count % 5000 === 0) console.log(`Processed ${count} nodes`)
    }
  }

  if (records.length) {
    const filename = `part-${String(part).padStart(3, '0')}.jsonl.gz`
    fs.writeFileSync(
      path.join(output, filename),
      zlib.gzipSync(records.join('\n') + '\n', { level: 9 }),
    )
    part++
  }

  fs.writeFileSync(
    path.join(output, 'index.json'),
    JSON.stringify({ header, count, lineIndex }),
  )

  console.log(`Done: ${count} nodes, ${part} shards`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
