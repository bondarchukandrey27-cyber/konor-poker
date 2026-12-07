import { createClient } from '@supabase/supabase-js'
import { existsSync, readFileSync } from 'node:fs'

if (existsSync('.env.local')) {
  for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const index = line.indexOf('=')
    if (index > 0 && !line.trimStart().startsWith('#')) {
      const name = line.slice(0, index).trim()
      if (!process.env[name]) process.env[name] = line.slice(index + 1).trim()
    }
  }
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SECRET_KEY
if (!url || !key) throw new Error('Supabase server environment is not configured.')

const supabase = createClient(url, key)
// NULL exits before any counters are written; this checks EXECUTE permission
// and function visibility without consuming a user's quota.
const { data, error } = await supabase.rpc('consume_konor_ai_quota', {
  p_user_id: null,
  p_user_limit: 20,
  p_global_limit: 1000,
})
console.log(JSON.stringify({
  available: !error && Array.isArray(data),
  rows: Array.isArray(data) ? data.length : 0,
  code: error?.code ?? null,
  error: error ? 'rpc-unavailable' : null,
}))
