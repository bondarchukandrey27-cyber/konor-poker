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
        .select('is_correct, hero_position, actions')
        .eq('telegram_id', user.id)
        .order('created_at', { ascending: true })
        .range(start, Math.min(start + 999, total - 1))
      if (error) {
        console.error('Profile history aggregation failed:', error.message)
        return NextResponse.json({ error: 'Could not calculate profile statistics' }, { status: 500 })
      }
      rows.push(...(data ?? []))
    }

    return NextResponse.json({
      profile: profile ?? {
        telegram_id: user.id,
        username: user.username ?? null,
        display_name: [user.first_name, user.last_name].filter(Boolean).join(' ') || null,
        avatar_url: user.photo_url ?? null,
      },
      stats: computeProfileStats(rows),
    })
  } catch (error) {
    console.error('Profile API error:', error instanceof Error ? error.message : 'Unknown error')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
