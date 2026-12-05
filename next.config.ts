import type { NextConfig } from 'next'
import { execSync } from 'node:child_process'

const buildCommit = (() => {
  try { return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() } catch { return 'local' }
})()
const buildDate = new Date().toISOString().slice(0, 10)

const nextConfig: NextConfig = {
  reactStrictMode: true,
  typescript: { tsconfigPath: './tsconfig.next.json' },
  env: {
    NEXT_PUBLIC_SHARKY_BUILD_COMMIT: buildCommit,
    NEXT_PUBLIC_SHARKY_BUILD_DATE: buildDate,
  },
}

export default nextConfig
