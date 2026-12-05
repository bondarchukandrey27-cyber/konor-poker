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
    console.log(JSON.stringify({ route, status: response.status, bytes: body.length }))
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
