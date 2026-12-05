import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const worker = join(root, '.open-next', 'worker.js')
const assets = join(root, '.open-next', 'assets')
if (!existsSync(worker)) throw new Error('Cloudflare Worker bundle is missing: .open-next/worker.js')
if (!existsSync(assets)) throw new Error('Cloudflare assets directory is missing: .open-next/assets')

function countFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).reduce((total, entry) => {
    const path = join(directory, entry.name)
    return total + (entry.isDirectory() ? countFiles(path) : 1)
  }, 0)
}

const workerBytes = statSync(worker).size
const assetFiles = countFiles(assets)
if (workerBytes <= 0 || assetFiles <= 0) throw new Error('Cloudflare build output is empty')
console.log(JSON.stringify({ workerBytes, assetFiles, ok: true }))
