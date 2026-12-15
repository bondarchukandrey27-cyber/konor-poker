'use client'

import { MttTrainer } from './MttTrainer'
import { TopNav } from './TopNav'
import { TerminalDrill } from './TerminalDrill'
import { PricedTable } from './PricedTable'
import { useLanguage } from '@/lib/i18n'
import { useState } from 'react'
import type { TrainingMode } from './MttTrainer'

export function PlayPage() {
  const { t, language } = useLanguage()
  // The product exposes two entry points only.  Existing mode rules remain
  // internal so career/event data is preserved without adding navigation.
  const [mode, setMode] = useState<TrainingMode>('career')
  const [drilling, setDrilling] = useState(false)
  const [model, setModel] = useState(false)
  return (
    <main className="page cyber-play">
      <TopNav active="play" setupParams={new URLSearchParams()} />
      <details className="blue-game-settings">
        <summary>{mode === 'academy' ? t('preflop') : 'MTT'} · {language === 'ua' ? 'Режим гри' : 'Game mode'}</summary>
        <div className="blue-mode-options">
          <button className="btn" type="button" aria-pressed={mode === 'career'} onClick={() => setMode('career')}>MTT</button>
          <button className="btn" type="button" aria-pressed={mode === 'academy'} onClick={() => setMode('academy')}>{t('preflop')}</button>
          {mode === 'career' && <button className="btn" type="button" aria-pressed={model} onClick={() => setModel(!model)}>Model EV · HU / 3-max</button>}
        </div>
      </details>
      <div hidden={mode !== 'academy'}><TerminalDrill onActive={setDrilling} /></div>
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

