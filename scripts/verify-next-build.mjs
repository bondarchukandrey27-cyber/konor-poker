import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const required = [
  '.next/BUILD_ID',
  '.next/server/app/play/page.js',
  '.next/server/app/profile/page.js',
  '.next/server/app/api/konor/coach/route.js',
]
const missing = required.filter((file) => !existsSync(join(root, file)))
if (missing.length) {
  console.error(JSON.stringify({ ok: false, missing }))
  process.exit(1)
}
const buildId = readFileSync(join(root, '.next/BUILD_ID'), 'utf8').trim()
const buildBytes = required.reduce((sum, file) => sum + statSync(join(root, file)).size, 0)
if (!buildId || buildBytes <= 0) {
  console.error(JSON.stringify({ ok: false, reason: 'empty build artifacts' }))
  process.exit(1)
}
console.log(JSON.stringify({ ok: true, buildId, checked: required.length, serverBytes: buildBytes }))
