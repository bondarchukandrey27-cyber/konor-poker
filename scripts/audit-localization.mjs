import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const roots = ['src', 'bot-konor']
const allowedExtensions = new Set(['.ts', '.tsx', '.css', '.js', '.mjs'])
const forbidden = /[ыэъё]|\b(?:ошибк|загрузк|соперник)\b/iu
const ignored = /\.test\.(?:ts|tsx)$/u
const files = []
function walk(directory) {
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry)
    if (statSync(path).isDirectory()) walk(path)
    else if (allowedExtensions.has(path.slice(path.lastIndexOf('.'))) && !ignored.test(path)) files.push(path)
  }
}
for (const root of roots) walk(root)
const matches = []
for (const file of files) {
  const lines = readFileSync(file, 'utf8').split(/\r?\n/u)
  lines.forEach((line, index) => { if (forbidden.test(line)) matches.push(`${relative('.', file)}:${index + 1}`) })
}
if (matches.length) {
  console.error(`Forbidden Russian UI text found:\n${matches.join('\n')}`)
  process.exit(1)
}
console.log(`Localization audit passed: ${files.length} user-facing source files scanned.`)
