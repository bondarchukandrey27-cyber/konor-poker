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
    const asset = body.match(/(?:src|href)="(\/_next\/[^"?]+)/)?.[1]
    if (!asset) failures.push(`${route}: no Next.js asset reference`)
    else {
      const assetResponse = await fetch(`${base}${asset}`, { signal: AbortSignal.timeout(15000) })
      if (!assetResponse.ok) failures.push(`${route}: asset HTTP ${assetResponse.status}`)
      const contentType = assetResponse.headers.get('content-type') || ''
      if (!contentType.includes('text/css') && !contentType.includes('javascript')) failures.push(`${route}: unexpected asset content-type ${contentType || 'missing'}`)
    }
    console.log(JSON.stringify({ route, status: response.status, bytes: body.length, asset: asset ?? null }))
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
