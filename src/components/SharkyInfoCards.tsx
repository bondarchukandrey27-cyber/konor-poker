'use client'

import { useLanguage } from '@/lib/i18n'

export function SharkyInfoCards() {
  const { t } = useLanguage()
  const newsUrl = process.env.NEXT_PUBLIC_SHARKY_NEWS_URL
  return <section className="card info-grid" aria-label="SHARKY information">
    <article><h3>📰 {t('SHARKY news')}</h3><p>{t('Updates, new training features and important announcements.')}</p>{newsUrl ? <a className="btn" href={newsUrl} target="_blank" rel="noreferrer">{t('Open news channel')}</a> : <span className="muted">{t('News channel link will appear when configured.')}</span>}</article>
    <article><h3>⭐ {t('Coach recommendation')}</h3><p>{t('SHARKY is recommended by Ігор Попек as a tool for developing MTT poker skills.')}</p></article>
    <article><h3>🦈 {t('About SHARKY')}</h3><p>{t('Train on real poker situations, study Solver decisions, review mistakes and track progress.')}</p></article>
    <article><h3>💎 {t('Subscription')}</h3><p>{t('Subscription benefits will be shown here when payment and access conditions are configured. No purchase is available yet.')}</p></article>
  </section>
}
