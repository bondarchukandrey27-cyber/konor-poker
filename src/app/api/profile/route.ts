import { NextRequest, NextResponse } from 'next/server'
import { computeProfileStats, type ProfileHistoryRow } from '@/lib/profileStats'
import { getSupabaseAdmin } from '@/lib/supabaseAdmin'
import { verifyTelegramData } from '@/lib/telegramAuth'

export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  try {
    const initData = request.headers.get('x-telegram-init-data')
    if (!initData) return NextResponse.json({ error: 'Telegram authentication is required' }, { status: 401 })
    const user = verifyTelegramData(initData)
    if (!user) return NextResponse.json({ error: 'Invalid Telegram authentication' }, { status: 401 })

    const supabase = getSupabaseAdmin()
    const [{ data: profile, error: profileError }, { count, error: countError }] = await Promise.all([
      supabase.from('profiles')
        .select('telegram_id, username, display_name, avatar_url, updated_at')
        .eq('telegram_id', user.id)
        .maybeSingle(),
      supabase.from('hand_history')
        .select('id', { count: 'exact', head: true })
        .eq('telegram_id', user.id),
    ])
    if (profileError || countError) {
      console.error('Profile summary loading failed:', profileError?.message ?? countError?.message)
      return NextResponse.json({ error: 'Could not load profile data' }, { status: 500 })
    }

    const total = count ?? 0
    const rows: ProfileHistoryRow[] = []
    for (let start = 0; start < total; start += 1000) {
      const { data, error } = await supabase.from('hand_history')
        .select('id, created_at, is_correct, hero_position, actions')
        .eq('telegram_id', user.id)
        .order('created_at', { ascending: true })
        .range(start, Math.min(start + 999, total - 1))
      if (error) {
        console.error('Profile history aggregation failed:', error.message)
        return NextResponse.json({ error: 'Could not calculate profile statistics' }, { status: 500 })
      }
      rows.push(...(data ?? []))
    }

    const tournamentMap = new Map<number, { number: number; completedAt: string; hands: number; correct: number; wrong: number; evLossBb: number; handDetails: { id: string | number; date: string; correct: boolean | null; actions: unknown[] }[] }>()
    for (const row of rows) {
      const tagged = Array.isArray(row.actions) ? row.actions.find((item) => item && typeof item === 'object' && 'tournament' in item) as { tournament?: { number?: unknown; handNumber?: unknown } } | undefined : undefined
      const number = Number(tagged?.tournament?.number)
      if (!Number.isInteger(number)) continue
      const item = tournamentMap.get(number) ?? { number, completedAt: String((row as ProfileHistoryRow & { created_at?: string }).created_at ?? ''), hands: 0, correct: 0, wrong: 0, evLossBb: 0, handDetails: [] }
      item.hands++
      if (row.is_correct === true) item.correct++
      if (row.is_correct === false) item.wrong++
      for (const action of Array.isArray(row.actions) ? row.actions : []) if (action && typeof action === 'object' && typeof (action as { ev_loss_bb?: unknown }).ev_loss_bb === 'number') item.evLossBb += Number((action as { ev_loss_bb: number }).ev_loss_bb)
      item.handDetails.push({ id: row.id ?? item.hands, date: String(row.created_at ?? ''), correct: row.is_correct, actions: Array.isArray(row.actions) ? row.actions : [] })
      tournamentMap.set(number, item)
    }
    return NextResponse.json({
      profile: profile ?? {
        telegram_id: user.id,
        username: user.username ?? null,
        display_name: [user.first_name, user.last_name].filter(Boolean).join(' ') || null,
        avatar_url: user.photo_url ?? null,
      },
      stats: computeProfileStats(rows),
      tournaments: [...tournamentMap.values()].sort((a, b) => b.number - a.number),
    })
  } catch (error) {
    console.error('Profile API error:', error instanceof Error ? error.message : 'Unknown error')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
