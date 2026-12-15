import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import Script from 'next/script'
import { TelegramInit } from '@/components/TelegramInit'
import { LanguageProvider } from '@/lib/i18n'
import { BuildStamp } from '@/components/BuildStamp'
import './globals.css'
import './cyber.css'

export const metadata: Metadata = {
  title: 'SHARKY · Poker Trainer',
  description: 'Poker training platform by Konor.',
}

export const viewport: Viewport = {
  themeColor: '#101a2f',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="classic" suppressHydrationWarning>
      <body>
        <Script
          src="https://telegram.org/js/telegram-web-app.js"
          strategy="beforeInteractive"
        />
        <LanguageProvider>
          <TelegramInit />
          {children}
          <BuildStamp />
        </LanguageProvider>
      </body>
    </html>
  )
}
