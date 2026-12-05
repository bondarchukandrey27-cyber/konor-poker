import { rmSync } from 'node:fs'

for (const directory of ['.next', '.open-next']) {
  rmSync(directory, { recursive: true, force: true })
  console.log(`Removed generated ${directory}`)
}
