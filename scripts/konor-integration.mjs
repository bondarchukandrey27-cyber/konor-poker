import { createHmac } from 'node:crypto'
import { spawn } from 'node:child_process'

const port = Number(process.env.KONOR_TEST_PORT ?? 3100)
const base = `http://127.0.0.1:${port}`
const env = Object.fromEntries((await import('node:fs')).readFileSync('.env.local', 'utf8').split(/\r?\n/).filter(Boolean).map(line => { const i = line.indexOf('='); return [line.slice(0, i), line.slice(i + 1)] }))
if (!env.TELEGRAM_BOT_TOKEN || !env.GROQ_API_KEY) throw new Error('Required local secrets are missing from .env.local')
const syntheticUserId = 900000000 + (Date.now() % 100000)
function initData(id = syntheticUserId) {
  const params = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id, first_name: 'Synthetic' }) })
  const check = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('\n')
  const secret = createHmac('sha256', 'WebAppData').update(env.TELEGRAM_BOT_TOKEN).digest()
  params.set('hash', createHmac('sha256', secret).update(check).digest('hex'))
  return params.toString()
}
const server = process.platform === 'win32'
  ? spawn('cmd.exe', ['/d', '/s', '/c', `npm run dev -- -p ${port}`], { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'], windowsVerbatimArguments: true })
  : spawn('npm', ['run', 'dev', '--', '-p', String(port)], { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] })
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
try {
  await wait(6000)
  const cases = ['BTN open AJs', 'BB defend versus BTN', '3bet bluff', 'fold to 4bet', 'missed turn cbet', 'river value', 'Calling Station', 'Nit tendency', 'LAG steal', 'Maniac shove', 'Loose Passive limp', 'mixed strategy', 'approximate EV', 'sample size', 'range expansion', 'range contraction', 'personal weakness', 'next training', '12 decision review', 'corrective drill']
  const results = []
  for (const [index, question] of cases.entries()) {
    if (index === 12) await wait(61000)
    const started = performance.now()
    const response = await fetch(`${base}/api/konor/coach`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-telegram-init-data': initData() }, body: JSON.stringify({ question, context: { rank: 'FISH', street: 'preflop', position: 'BTN', action: 'Raise', scenario: question, evConfidence: 'insufficient', errors: ['turn under-aggression'], opponentStats: { sample: 12, vpip: 33 }, program: ['corrective drill'] } }) })
    const payload = await response.json()
    results.push({ status: response.status, source: payload.source, nonEmpty: typeof payload.answer === 'string' && payload.answer.trim().length > 0, ms: Math.round(performance.now() - started), tokens: payload.usage?.total_tokens ?? null })
  }
  console.log(JSON.stringify({ tested: results.length, groq: results.filter(r => r.source === 'groq').length, substantive: results.filter(r => r.nonEmpty && r.source === 'groq').length, averageMs: Math.round(results.reduce((s, r) => s + r.ms, 0) / results.length), results }, null, 2))
  const bad = await fetch(`${base}/api/konor/coach`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-telegram-init-data': initData() + 'x' }, body: '{}' })
  console.log(JSON.stringify({ invalidSignatureStatus: bad.status }))
} finally { server.kill() }
