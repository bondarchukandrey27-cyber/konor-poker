'use client'

import { useState } from 'react'
import { useLanguage } from '@/lib/i18n'
import type { RangeEntry } from '@/data/types'
import { PLAYER_COUNTS } from '@/lib/positions'
import {
  hasOpenSizeChoice,
  OPEN_SIZES,
  RANGE_TYPE_DESCRIPTIONS,
  RANGE_TYPE_LABELS,
  rangeTypeOptions,
  stackOptions,
  type RangeType,
} from '@/lib/scenarios'
import { THEMES, THEME_SWATCHES, type Theme } from '@/lib/theme'
import type { Source, ViewerState } from '@/lib/viewerState'
import { Segmented } from './Segmented'
import { UserRangesEditor } from './UserRangesEditor'

interface Props {
  state: ViewerState
  onChange: (patch: Partial<ViewerState>) => void
  theme: Theme
  onTheme: (theme: Theme) => void
  userRangesText: string
  onUserRangesText: (text: string) => void
  /** The currently loaded built-in set, offered as a starting point for user ranges. */
  template: RangeEntry[] | null
}

export function SetupPanel({ state, onChange, theme, onTheme, userRangesText, onUserRangesText, template }: Props) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const description = RANGE_TYPE_DESCRIPTIONS[state.rangeType]
  const stacks = stackOptions('mtt')

  return (
    <div className="card" style={{ padding: 0 }}>
      <button type="button" className="setup-toggle" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className="setup-toggle__left">
          <SlidersIcon />
          {t('Customize setup')}
        </span>
        <span aria-hidden>{open ? '︿' : '﹀'}</span>
      </button>

      {open && (
        <div className="setup-body">
          <div className="setup-section">{t('RANGE SOURCE')}</div>
          <div className="subcard">
            <div className="field">
              <div className="field__label">{t('Source')}</div>
              <Segmented<Source>
                ariaLabel={t('Range source')}
                options={[
                  { value: 'builtin', label: t('Built-in') },
                  { value: 'user', label: t('Your ranges') },
                ]}
                value={state.source}
                onChange={(source) => onChange({ source })}
              />
            </div>
          </div>
          {state.source === 'user' && <UserRangesEditor text={userRangesText} onSave={onUserRangesText} template={template} />}

          <div className="setup-section">{t('GAME SETUP')}</div>
          <div className="subcard">
            <div className="field">
              <div className="field__label">{t('Players')}</div>
              <Segmented<number>
                ariaLabel={t('Players')}
                options={PLAYER_COUNTS.map((p) => ({ value: p, label: String(p) }))}
                value={state.players}
                onChange={(players) => onChange({ players: players as ViewerState['players'] })}
              />
            </div>
          </div>
          <div className="subcard">
            <div className="field">
              <div className="field__label">
                {t('Stack')}
                {stacks.length === 1 && (
                  <span className="info" title={t('MTT stack depth.')}>
                    i
                  </span>
                )}
              </div>
              <Segmented<number>
                ariaLabel={t('Stack')}
                options={stacks.map((s) => ({ value: s, label: `${s} bb` }))}
                value={state.stack}
                onChange={(stack) => onChange({ stack: stack as ViewerState['stack'] })}
              />
            </div>
          </div>
          <div className="subcard">
            <div className="field">
              <div className="field__label">
                {t('Range Type')}
                <span className="info" title={t('How solver strategies are simplified into a chart.')}>
                  i
                </span>
              </div>
              <Segmented<RangeType>
                ariaLabel={t('Range type')}
                options={rangeTypeOptions('mtt').map((t) => ({ value: t, label: RANGE_TYPE_LABELS[t] }))}
                value={state.rangeType}
                onChange={(rangeType) => onChange({ rangeType })}
              />
              <div className="callout">
                <strong>{t(description.lead)}</strong> {t(description.text)}
              </div>
            </div>
          </div>
          {hasOpenSizeChoice({ ...state, format: 'mtt' }) && (
            <div className="subcard">
              <div className="field">
                <div className="field__label">
                  {t('Open size')}
                  <span className="info" title={t('Open size.')}>
                    i
                  </span>
                </div>
                <Segmented<number>
                  ariaLabel={t('Open size')}
                  options={OPEN_SIZES.map((s) => ({ value: s, label: `${s} bb` }))}
                  value={state.openSize}
                  onChange={(openSize) => onChange({ openSize: openSize as ViewerState['openSize'] })}
                />
              </div>
            </div>
          )}

          <div className="setup-section">{t('THEME')}</div>
          <div className="theme-picker">
            <div className="theme-picker__box">
              <div className="theme-picker__title">{t('Select theme')}</div>
              <div className="theme-picker__row">
                {THEMES.map((themeName) => (
                  <button
                    key={themeName}
                    type="button"
                    className={`theme-swatch${themeName === theme ? ' theme-swatch--active' : ''}`}
                    onClick={() => onTheme(themeName)}
                    aria-label={t(`${themeName} theme`)}
                    aria-pressed={themeName === theme}
                  >
                    <span style={{ background: THEME_SWATCHES[themeName].raise }} />
                    <span style={{ background: THEME_SWATCHES[themeName].call }} />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function SlidersIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <line x1="4" y1="7" x2="20" y2="7" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="17" x2="20" y2="17" />
      <circle cx="9" cy="7" r="2" fill="var(--card)" />
      <circle cx="15" cy="12" r="2" fill="var(--card)" />
      <circle cx="7" cy="17" r="2" fill="var(--card)" />
    </svg>
  )
}
