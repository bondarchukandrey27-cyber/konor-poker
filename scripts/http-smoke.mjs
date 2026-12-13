const base = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '')
const routes = ['/play', '/profile', '/history']
const failures = []

for (const route of routes) {
  const url = `${base}${route}`
  try {
    const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15000) })
    const body = await response.text()
    if (response.status !== 200) failures.push(`${route}: HTTP ${response.status}`)
    if (!body.includes('<html')) failures.push(`${route}: response is not HTML`)
    const assets = [...body.matchAll(/(?:src|href)="(\/_next\/[^"?]+)/g)].map((match) => match[1])
    const css = assets.find((asset) => asset.endsWith('.css'))
    const js = assets.find((asset) => asset.endsWith('.js'))
    if (!css) failures.push(`${route}: no Next.js CSS reference`)
    if (!js) failures.push(`${route}: no Next.js JavaScript reference`)
    for (const [kind, asset] of [['css', css], ['js', js]]) {
      if (!asset) continue
      const assetResponse = await fetch(`${base}${asset}`, { signal: AbortSignal.timeout(15000) })
      if (!assetResponse.ok) failures.push(`${route}: ${kind} asset HTTP ${assetResponse.status}`)
      const contentType = assetResponse.headers.get('content-type') || ''
      const validType = kind === 'css' ? contentType.includes('text/css') : contentType.includes('javascript')
      if (!validType) failures.push(`${route}: unexpected ${kind} content-type ${contentType || 'missing'}`)
    }
    console.log(JSON.stringify({ route, status: response.status, bytes: body.length, css: css ?? null, js: js ?? null }))
  } catch (error) {
    failures.push(`${route}: ${error instanceof Error ? error.message : String(error)}`)
  }
}

if (failures.length) {
  console.error(JSON.stringify({ base, failures }))
  process.exitCode = 1
} else {
  console.log(JSON.stringify({ base, routes: routes.length, ok: true }))
}
