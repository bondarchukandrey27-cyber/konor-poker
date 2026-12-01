'use client'

import { MttTrainer } from './MttTrainer'
import { TopNav } from './TopNav'
import { useLanguage } from '@/lib/i18n'

export function PlayPage() {
  const { t } = useLanguage()
  return (
    <main className="page">
      <TopNav active="play" setupParams={new URLSearchParams()} />
      <MttTrainer />
      <footer className="footer">
        {t('MTT tournament trainer with GTO/PTO preflop ranges.')}
      </footer>
    </main>
  )
}
