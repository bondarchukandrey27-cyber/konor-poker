'use client'

import { MttTrainer } from './MttTrainer'
import { TopNav } from './TopNav'
import { useLanguage } from '@/lib/i18n'
import { useState } from 'react'
import type { TrainingMode } from './MttTrainer'

export function PlayPage() {
  const { t } = useLanguage()
  const [mode, setMode] = useState<TrainingMode>('career')
  return (
    <main className="page">
      <TopNav active="play" setupParams={new URLSearchParams()} />
      <section className="card" aria-label={t('Training mode')}>
        <div className="actions">
          {([['academy', t('Academy')], ['career', t('Career')], ['duel', languageLabel(t, 'Duel')], ['rush', languageLabel(t, 'Poker Rush')], ['exam', t('Exam')]] as const).map(([value, label]) => <button key={value} type="button" className={`btn ${mode === value ? 'btn--primary' : ''}`} onClick={() => setMode(value)}>{label}</button>)}
        </div>
        {mode === 'exam' && <p className="editor__help">{t('Exam mode hides Coach explanations until the hand is complete.')}</p>}
      </section>
      <MttTrainer mode={mode} />
      <footer className="footer">
        {t('MTT tournament trainer with GTO/PTO preflop ranges.')}
      </footer>
    </main>
  )
}

function languageLabel(t: (key: string, params?: Record<string, string | number>) => string, value: string): string {
  return t(value)
}
