'use client'

import { MttTrainer } from './MttTrainer'
import { TopNav } from './TopNav'
import { TerminalDrill } from './TerminalDrill'
import { PricedTable } from './PricedTable'
import { useLanguage } from '@/lib/i18n'
import { useState } from 'react'
import type { TrainingMode } from './MttTrainer'

export function PlayPage() {
  const { t } = useLanguage()
  // The product exposes two entry points only.  Existing mode rules remain
  // internal so career/event data is preserved without adding navigation.
  const [mode, setMode] = useState<TrainingMode>('career')
  const [drilling, setDrilling] = useState(false)
  const [model, setModel] = useState(false)
  return (
    <main className="page">
      <TopNav active="play" setupParams={new URLSearchParams()} />
      <section className="play-mode-switch" aria-label={t('Training mode')}>
        <button type="button" className={`btn ${mode === 'career' ? 'btn--primary' : ''}`} onClick={() => setMode('career')}>{t('play')}</button>
        <button type="button" className={`btn ${mode === 'academy' ? 'btn--primary' : ''}`} onClick={() => setMode('academy')}>{t('preflop')}</button>
      </section>
      <div hidden={mode !== 'academy'}><TerminalDrill onActive={setDrilling} /></div>
      {mode === 'career' && <button className="btn" onClick={() => setModel(!model)}>{model ? t('play') : 'Model EV · HU / 3-max'}</button>}
      {model && <div hidden={mode !== 'career'}><PricedTable /></div>}
      <div style={{ display: (mode === 'academy' ? drilling : model) ? 'none' : 'contents' }}>
        <MttTrainer mode={mode} />
      </div>
      <footer className="footer">
        {t('MTT tournament trainer with GTO/PTO preflop ranges.')}
      </footer>
    </main>
  )
}

