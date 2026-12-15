import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

describe('KONOR quota permission migration', () => {
  it('grants the RPC only to the server role', () => {
    const sql = readFileSync(resolve(process.cwd(), 'supabase/migrations/202612070002_konor_ai_usage_service_role.sql'), 'utf8')
    expect(sql).toMatch(/grant execute on function public\.consume_konor_ai_quota\(bigint, integer, integer\) to service_role/i)
    const grants = sql.toLowerCase().split(/\r?\n/).filter((line) => line.trim().startsWith('grant execute'))
    expect(grants).toHaveLength(1)
    expect(grants[0]).toMatch(/\bto service_role\s*;/)
    expect(grants[0]).not.toMatch(/\bto (public|authenticated)\b/)
  })
})
