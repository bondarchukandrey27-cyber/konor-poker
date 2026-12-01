'use client'

import { useEffect, useRef } from 'react'
import { usePathname, useRouter } from 'next/navigation'

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        ready: () => void
        expand: () => void
        setHeaderColor: (color: string) => void
        setBackgroundColor: (color: string) => void
        initData: string
        initDataUnsafe?: { user?: { language_code?: string } }
        BackButton?: { show: () => void; hide: () => void; onClick: (cb: () => void) => void; offClick: (cb: () => void) => void }
      }
    }
  }
}

export function TelegramInit() {
  const pathname = usePathname()
  const router = useRouter()
  const startupHandled = useRef(false)

  useEffect(() => {
    const tg = window.Telegram?.WebApp
    if (!tg || startupHandled.current) return
    startupHandled.current = true
    tg.ready()
    tg.expand()
    tg.setHeaderColor('#000000')
    tg.setBackgroundColor('#000000')
    if (pathname !== '/play') router.replace('/play')
    if (!tg.initData) return

    void fetch('/api/auth/telegram', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ initData: tg.initData }),
    }).then(async (response) => {
      if (!response.ok) console.error('Telegram authentication failed:', (await response.json()).error)
    }).catch((error) => console.error('Telegram connection error:', error))
  }, [pathname, router])

  useEffect(() => {
    const backButton = window.Telegram?.WebApp?.BackButton
    if (!backButton) return
    const goBack = () => {
      if (pathname === '/') return
      router.push('/')
    }
    if (pathname === '/') backButton.hide()
    else backButton.show()
    backButton.onClick(goBack)
    return () => backButton.offClick(goBack)
  }, [pathname, router])

  return null
}
