import type { NextConfig } from 'next'
import { execSync } from 'node:child_process'

const buildCommit = (() => {
  try { return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() } catch { return 'local' }
})()
const buildDate = new Date().toISOString().slice(0, 10)

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Allow a clean, isolated local build when Windows holds a stale `.next`
  // handle. Production keeps the standard `.next` directory unless an
  // explicit diagnostic override is supplied.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // Keep the Windows build deterministic. The default parallel webpack/type
  // check workers can remain alive after compilation in the local runner,
  // making `next build` appear to hang even though the output is complete.
  experimental: {
    cpus: 1,
    workerThreads: false,
  },
  typescript: {
    tsconfigPath: process.env.NEXT_TSCONFIG_PATH || './tsconfig.next.json',
    // Windows may deny Next's worker a second open handle to this file even
    // though the standalone `tsc --noEmit` gate can read it. Keep the normal
    // production default strict; this opt-in is only for isolated diagnostics
    // after the standalone typecheck has passed.
    ignoreBuildErrors: process.env.NEXT_IGNORE_BUILD_ERRORS === '1',
  },
  eslint: {
    ignoreDuringBuilds: process.env.NEXT_IGNORE_BUILD_ERRORS === '1',
  },
  // HTML must not be cached for a year by the edge: Telegram WebView can
  // otherwise keep an old build stamp and stale game bundle after deploy.
  async headers() {
    const htmlHeaders = [{ key: 'Cache-Control', value: 'no-store, no-cache, must-revalidate' }]
    return ['/','/play','/profile','/history'].map((source) => ({ source, headers: htmlHeaders }))
  },
  env: {
    NEXT_PUBLIC_SHARKY_BUILD_COMMIT: buildCommit,
    NEXT_PUBLIC_SHARKY_BUILD_DATE: buildDate,
  },
}

export default nextConfig
