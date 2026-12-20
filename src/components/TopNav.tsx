'use client'

import Link from 'next/link'
import { useLanguage } from '@/lib/i18n'

export type NavPage = 'viewer' | 'play' | 'history' | 'profile' | 'review'

interface Props {
  active: NavPage
  setupParams: URLSearchParams
}

export function TopNav({ active, setupParams }: Props) {
  const query = setupParams.toString()
  const { language, setLanguage, t } = useLanguage()
  const ua = language === 'ua'
  return (
    <header className="cyber-header">
      <div className="cyber-header__brandrow">
        <Link href="/play" className="cyber-brand" aria-label="SHARKY">
          <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true">
            <path d="M4 32C13 12 23 5 36 5C27 14 22 24 24 30L4 32Z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round"/>
            <path d="M12 30L23 20L21 30" fill="currentColor"/>
            <path d="M3 36H34" stroke="currentColor" strokeOpacity=".45"/>
          </svg>
          <span><strong>SHARKY</strong><small>{ua ? 'ПОКЕРНИЙ ТРЕНЕР' : 'POKER TRAINER'}</small></span>
        </Link>
        <div className="cyber-header__tools">
          <div className="cyber-language">
            {(['en','ua'] as const).map(lang => <button type="button" key={lang} onClick={() => setLanguage(lang)} aria-pressed={language === lang} aria-label={lang === 'en' ? 'English' : 'Українська'}>{lang.toUpperCase()}</button>)}
          </div>
          <details className="topbar__more">
            <summary className="cyber-menu-button" aria-label={t('More')}>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
            </summary>
            <div className="topbar__more-menu">
              <Link href="/review" className="topbar__more-link" aria-current={active === 'review' ? 'page' : undefined}>{ua ? 'Розбір' : 'Review'}</Link>
              <Link href="/history" className="topbar__more-link" aria-current={active === 'history' ? 'page' : undefined}>{t('history')}</Link>
              <Link href={query ? '/?'+query : '/'} className="topbar__more-link">{ua ? 'Діапазони' : 'Ranges'}</Link>
            </div>
          </details>
        </div>
      </div>
      <nav className="cyber-tabs" aria-label={t('Pages')}>
        <Link href={query && active === 'viewer' ? '/play?'+query : '/play'} aria-current={active === 'play' ? 'page' : undefined}>{t('play')}</Link>
        <Link href="/profile" aria-current={active === 'profile' || active === 'review' || active === 'history' ? 'page' : undefined}>{t('profile')}</Link>
      </nav>
    </header>
  )
}
