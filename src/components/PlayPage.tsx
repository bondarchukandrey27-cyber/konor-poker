'use client'

import { MttTrainer } from './MttTrainer'
import { TopNav } from './TopNav'
import { TerminalDrill } from './TerminalDrill'
import { useLanguage } from '@/lib/i18n'
import { useState } from 'react'
import type { TrainingMode } from './MttTrainer'

export function PlayPage() {
  const { t } = useLanguage()
  // The product exposes two entry points only.  Existing mode rules remain
  // internal so career/event data is preserved without adding navigation.
  const [mode, setMode] = useState<TrainingMode>('career')
  const [drilling, setDrilling] = useState(false)
  return (
    <main className="page">
      <TopNav active="play" setupParams={new URLSearchParams()} />
      <section className="play-mode-switch" aria-label={t('Training mode')}>
        <button type="button" className={`btn ${mode === 'career' ? 'btn--primary' : ''}`} onClick={() => setMode('career')}>{t('play')}</button>
        <button type="button" className={`btn ${mode === 'academy' ? 'btn--primary' : ''}`} onClick={() => setMode('academy')}>{t('preflop')}</button>
      </section>
      <div hidden={mode !== 'academy'}><TerminalDrill onActive={setDrilling} /></div>
      <div hidden={mode === 'academy' && drilling} style={mode === 'academy' && drilling ? { display: 'none' } : { display: 'contents' }}>
        <MttTrainer mode={mode} />
      </div>
      <footer className="footer">
        {t('MTT tournament trainer with GTO/PTO preflop ranges.')}
      </footer>
    </main>
  )
}

