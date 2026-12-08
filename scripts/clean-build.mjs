import { rmSync, renameSync, existsSync } from 'node:fs'

for (const directory of ['.next', '.open-next']) {
  try {
    // Windows can briefly hold the SWC/native cache after a dev-server or
    // browser smoke run. Retry the generated-only directory before failing;
    // never broaden this cleanup to user data.
    rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
    console.log(`Removed generated ${directory}`)
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : 'unknown'
    // A Windows handle can survive after the process has exited. Move the
    // generated directory out of the build path instead of failing the whole
    // production build; this never touches user data and keeps the stale
    // artifact recoverable for diagnosis.
    const quarantine = `${directory}.stale-${Date.now()}`
    try {
      if (existsSync(directory)) renameSync(directory, quarantine)
      console.warn(`Could not remove generated ${directory} (${String(code)}); moved it to ${quarantine}.`)
    } catch (quarantineError) {
      const quarantineCode = quarantineError && typeof quarantineError === 'object' && 'code' in quarantineError ? quarantineError.code : 'unknown'
      console.warn(`Could not quarantine generated ${directory} (${String(quarantineCode)}); continuing with the generated-only build.`)
    }
  }
}
