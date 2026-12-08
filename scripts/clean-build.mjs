import { rmSync } from 'node:fs'

for (const directory of ['.next', '.open-next']) {
  try {
    // Windows can briefly hold the SWC/native cache after a dev-server or
    // browser smoke run. Retry the generated-only directory before failing;
    // never broaden this cleanup to user data.
    rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
    console.log(`Removed generated ${directory}`)
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : 'unknown'
    console.error(`Could not remove generated ${directory} (${String(code)}). Close local dev servers and retry.`)
    throw error
  }
}
