'use client'

import Link from 'next/link'
import { useLanguage } from '@/lib/i18n'

export type NavPage = 'viewer' | 'play' | 'history' | 'profile'

interface Props {
  active: NavPage
  setupParams: URLSearchParams
}

const PAGES: { id: NavPage; label: string; href: string }[] = [
  { id: 'play', label: 'play', href: '/play' },
  { id: 'viewer', label: 'preflop', href: '/' },
]

export function TopNav({ active, setupParams }: Props) {
  const query = setupParams.toString()
  const { language, setLanguage, t } = useLanguage()

  return (
    <nav className="topbar" aria-label={t('Pages')}>
      {PAGES.map((page) => (
        <Link
          key={page.id}
          href={query && page.id !== 'profile' && page.id !== 'history' ? `${page.href}?${query}` : page.href}
          className={`topbar__link${page.id === active ? ' topbar__link--active' : ''}`}
          aria-current={page.id === active ? 'page' : undefined}
        >
          {t(page.label)}
        </Link>
      ))}

      <details className="topbar__more">
        <summary className={`topbar__link${active === 'profile' || active === 'history' ? ' topbar__link--active' : ''}`}>{t('More')}</summary>
        <div className="topbar__more-menu">
          <Link href="/profile" className="topbar__more-link" aria-label={t('profile')} aria-current={active === 'profile' ? 'page' : undefined}>{t('profile')}</Link>
          <Link href="/history" className="topbar__more-link" aria-label={t('history')} aria-current={active === 'history' ? 'page' : undefined}>{t('history')}</Link>
        </div>
      </details>

      <div className="topbar__languages">
        <button
          type="button"
          className={`topbar__link${language === 'en' ? ' topbar__link--active' : ''}`}
          onClick={() => setLanguage('en')}
          aria-pressed={language === 'en'}
          aria-label="English"
        >EN</button>
        <button
          type="button"
          className={`topbar__link${language === 'ua' ? ' topbar__link--active' : ''}`}
          onClick={() => setLanguage('ua')}
          aria-pressed={language === 'ua'}
          aria-label="Українська"
        >UA</button>
      </div>
    </nav>
  )
}
