'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useLanguage } from '@/lib/i18n'
import styles from './ProfilePage.module.css'
import { TopNav } from './TopNav'
import { clubPortraitUri } from '@/lib/clubPortrait'
import { SeaCharacter } from './KonorCoach'
import { careerStageForXp, rankRequirements, tournamentRecommendation } from '@/lib/playerProgress'
import { challengesFor } from '@/lib/trainingChallenges'
import { skillProgress } from '@/lib/skillProgress'
import { careerAchievements } from '@/lib/careerAchievements'
import { careerWorld } from '@/lib/careerWorld'
import { bossOpponents } from '@/lib/bossOpponents'
import { skillRating } from '@/lib/skillRating'
import { leagueDivision, leagueLabel } from '@/lib/skillLeague'
import { collectionsFor } from '@/lib/collections'

interface Bucket {
  hands: number
  gradedHands: number
  correctHands: number
  decisions: number
  correctDecisions: number
  partialDecisions: number
}
interface ProfileResponse {
  profile: { display_name: string | null; username: string | null; avatar_url: string | null }
  stats: Bucket & { accuracy: number | null; byPosition: Record<string, Bucket>; byStreet: Record<string, Bucket>; ratedDecisions: number; evLossBb: number; modelEvLossBb?: number; modelEvDecisions?: number; xp: number; rank: string; dailyDecisions?: number; weeklyCorrectDecisions?: number; ratingCounts: { green: number; yellow: number; red: number }; creatureCounts: { fish: number; octopus: number; dolphin: number; barracuda: number; shark: number }; archetype?: { name: string; decisions: number; aggression: number | null; participation: number | null } }
  tournaments?: { number: number; completedAt: string; hands: number; correct: number; wrong: number; evLossBb: number; handDetails: { id: string | number; date: string; correct: boolean | null; actions: unknown[] }[] }[]
}

export function ProfilePage() {
  const { t, language } = useLanguage()
  const [data, setData] = useState<ProfileResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedTournament, setSelectedTournament] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      const initData = window.Telegram?.WebApp?.initData
      if (!initData) {
        setError('Profile data is available only inside Telegram.')
        setLoading(false)
        return
      }
      try {
        const response = await fetch('/api/profile', { headers: { 'X-Telegram-Init-Data': initData } })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || 'Could not load profile data')
        if (!cancelled) setData(result as ProfileResponse)
      } catch (loadError) {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : 'Could not load profile data')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [])

  const formatStreet = (street: string) => t(street[0]?.toUpperCase() + street.slice(1))
  const areaSummary = (entries: Record<string, Bucket>) => {
    const observed = Object.entries(entries).filter(([, value]) => value.decisions >= 3)
    if (!observed.length) return null
    const score = ([, value]: [string, Bucket]) => value.correctDecisions / Math.max(1, value.decisions)
    return { strongest: [...observed].sort((a, b) => score(b) - score(a))[0], weakest: [...observed].sort((a, b) => score(a) - score(b))[0] }
  }

  const challengeCard = data ? <section className="card">
    <h2>{language === 'ua' ? 'Завдання KONOR' : 'KONOR challenges'}</h2>
    <div className={styles.table}>{challengesFor(new Date(), data.stats, careerStageForXp(data.stats.xp), language).map((challenge) => <div className={styles.tableRow} key={challenge.id}><strong>{language === 'ua' ? (challenge.period === 'daily' ? 'Щодня' : 'Щотижня') : challenge.period}</strong><span><b>{challenge.title}</b><small className="muted" style={{ display: 'block' }}>{challenge.description}</small></span><span>{challenge.progress}/{challenge.target} {challenge.completed ? '✓' : ''}{challenge.rewardXp !== undefined ? <small className="muted" style={{ display: 'block' }}>+{challenge.rewardXp} XP</small> : null}</span></div>)}</div>
  </section> : null

  return (
    <main className="page">
      <TopNav active="profile" setupParams={new URLSearchParams()} />
      <section className="card">
        <div className={styles.profileHead}>
          {data?.profile.avatar_url ? <img className={styles.avatar} src={data.profile.avatar_url} alt="" /> : <img className={styles.avatar} src={clubPortraitUri('Hero')} alt="" />}
          <div>
            <h1>{data?.profile.display_name || t('Your profile')}</h1>
            {data?.profile.username && <p className="muted">@{data.profile.username}</p>}
            <p className="muted">{t('Statistics are based on saved training results.')}</p>
          </div>
        </div>
      </section>
      <nav className="blue-review-filter" aria-label={language === 'ua' ? 'Розбір гри' : 'Game review'}>
        <Link className="btn" href="/review">{language === 'ua' ? 'Розбір гри' : 'Game review'}</Link>
        <Link className="btn" href="/history">{t('history')}</Link>
      </nav>
      <details className="card club-tech"><summary>{language === 'ua' ? 'Про застосунок' : 'About the app'}</summary>
        <p className="muted">SHARKY {process.env.NEXT_PUBLIC_SHARKY_BUILD_COMMIT ?? 'local'} · {process.env.NEXT_PUBLIC_SHARKY_BUILD_DATE ?? 'local'} · Cloudflare Workers</p>
      </details>
      {loading ? <section className="card"><p>{t('Loading history…')}</p></section>
        : error ? <section className="card"><p>{t(error)}</p></section>
          : !data ? <section className="card"><p>{t('No saved hands yet. Play a hand to start your statistics.')}</p></section>
            : data.stats.hands === 0 ? <><section className="card"><p>{t('No saved hands yet. Play a hand to start your statistics.')}</p></section>{challengeCard}</>
            : <>
              <section className={`card ${styles.stats}`}>
                <div className={styles.stat}><strong>{data.stats.hands}</strong><span>{t('Played hands')}</span></div>
                <div className={styles.stat}><strong>{data.stats.ratedDecisions}</strong><span>{t('Rated decisions')}</span></div>
                <div className={styles.stat}><strong>{data.stats.evLossBb.toFixed(2)} BB</strong><span>{t('Verified EV loss')}</span></div>
                <div className={styles.stat}><strong>{typeof data.stats.modelEvLossBb === 'number' && Number.isFinite(data.stats.modelEvLossBb) && (data.stats.modelEvDecisions ?? 0)>0 ? data.stats.modelEvLossBb.toFixed(2) + ' BB' : '—'}</strong><span>{language === 'ua' ? 'Оцінені втрати Model EV' : 'Estimated Model EV loss'} · {data.stats.modelEvDecisions ?? 0}</span></div>
              </section>
              <section className={`card ${styles.archetype}`}>
                <h2>{t('Career progress')}</h2>
                <SeaCharacter species={data.stats.rank.toLowerCase() as 'fish' | 'octopus' | 'dolphin' | 'barracuda' | 'shark'} label={data.stats.rank} />
                <strong>{t(data.stats.rank)}</strong><p className="muted">{data.stats.xp} XP · {t('next rank at')} {rankRequirements.find((item) => item.xp > data.stats.xp)?.xp ?? 'MAX'} XP</p><p className="muted">{language === 'ua' ? 'Етап кар’єри' : 'Career stage'}: {({ novice: language === 'ua' ? 'Новачок' : 'Novice', amateur: language === 'ua' ? 'Любитель' : 'Amateur', 'semi-pro': language === 'ua' ? 'Напівпрофесіонал' : 'Semi-professional', professional: language === 'ua' ? 'Професіонал' : 'Professional', elite: language === 'ua' ? 'Елітний гравець' : 'Elite player', 'world-champion': language === 'ua' ? 'Чемпіон світу' : 'World champion' } as const)[careerStageForXp(data.stats.xp)]}</p>
                <div role="progressbar" aria-label={t('XP progress')} aria-valuenow={data.stats.xp} className={styles.xpBar}><span style={{ width: `${Math.min(100, ((data.stats.xp - (rankRequirements.find((item) => item.xp <= data.stats.xp)?.xp ?? 0)) / Math.max(1, (rankRequirements.find((item) => item.xp > data.stats.xp)?.xp ?? data.stats.xp + 1) - (rankRequirements.find((item) => item.xp <= data.stats.xp)?.xp ?? 0))) * 100)}%` }} /></div>
                {tournamentRecommendation(data.stats) && <p className="muted">{t('Recommended training')}: {tournamentRecommendation(data.stats)?.replace('train:', '')}</p>}
              </section>
              {challengeCard}
              <section className="card">
                <h2>{language === 'ua' ? 'Дерево навичок' : 'Skill tree'}</h2>
                <div className={styles.table}>{skillProgress(data.stats).map((skill) => <div className={styles.tableRow} key={skill.id}><strong>{skill.title}</strong><span>{skill.quality === null ? '—' : `${skill.quality}%`}</span><span>{skill.percent}% {skill.unlocked ? '✓' : ''}</span></div>)}</div>
              </section>
              <section className="card">
                <h2>{language === 'ua' ? 'Досягнення' : 'Achievements'}</h2>
                <div className={styles.table}>{careerAchievements({ ...data.stats, completedTournaments: data.tournaments?.length ?? 0 }, language).map((achievement) => <div className={styles.tableRow} key={achievement.id}><strong>{achievement.earned ? '✓' : '○'} {achievement.title}</strong><span><small className="muted">{achievement.description}</small><br />{language === 'ua' ? `Прогрес ${achievement.progress}/${achievement.target} · Нагорода ${achievement.rewardXp} XP` : `${achievement.progress}/${achievement.target} · Reward ${achievement.rewardXp} XP`}</span><span>{achievement.collectionId ? (language === 'ua' ? 'Колекція' : 'Collection') : ''}</span></div>)}</div>
              </section>
              <section className="card">
                <h2>{language === 'ua' ? 'Покерний світ' : 'Poker world'}</h2>
                <div className={styles.table}>{careerWorld(data.stats.xp, data.tournaments?.length ?? 0).map((location) => <div className={styles.tableRow} key={location.id}><strong>{location.unlocked ? '◉' : '○'} {language === 'ua' ? ({ Academy: 'Академія', 'Local club': 'Місцевий клуб', 'Regional circuit': 'Регіональний тур', 'International tour': 'Міжнародний тур', 'World series': 'Світова серія' } as Record<string, string>)[location.title] : location.title}</strong><span>{location.unlocked ? (language === 'ua' ? 'Відкрито' : 'Unlocked') : (language === 'ua' ? `Потрібно ${location.xp} XP і ${location.tournaments} турнірів` : `${location.xp} XP and ${location.tournaments} tournaments required`)}</span></div>)}</div>
              </section>
              <section className="card">
                <h2>{language === 'ua' ? 'Боси тренування' : 'Training bosses'}</h2>
                <div className={styles.table}>{bossOpponents(data.stats.xp, data.tournaments?.length ?? 0).map((boss) => <div className={styles.tableRow} key={boss.id}><strong>{boss.unlocked ? '◉' : '○'} {language === 'ua' ? ({ 'Range Architect': 'Архітектор діапазонів', 'Pressure Engine': 'Двигун тиску', 'Final Table Fox': 'Лис фінального столу' } as Record<string, string>)[boss.title] : boss.title}</strong><span>{boss.unlocked ? (language === 'ua' ? 'Доступний' : 'Available') : (language === 'ua' ? `Потрібно ${boss.requiredXp} XP і ${boss.requiredTournaments} турнірів` : `${boss.requiredXp} XP and ${boss.requiredTournaments} tournaments required`)}</span></div>)}</div>
              </section>
              <section className="card">
                <h2>{language === 'ua' ? 'Колекції' : 'Collections'}</h2>
                <div className={styles.table}>{collectionsFor({ xp: data.stats.xp, hands: data.stats.hands, completedTournaments: data.tournaments?.length ?? 0 }, language).map((item) => <div className={styles.tableRow} key={item.id}><strong>{item.unlocked ? '◉' : '○'} {item.title}</strong><span>{item.unlocked ? (language === 'ua' ? 'Відкрито' : 'Unlocked') : item.description}</span></div>)}</div>
              </section>
              <section className="card">
                <h2>{language === 'ua' ? 'Рейтинг майстерності' : 'Skill rating'}</h2>
                {(() => { const rating = skillRating(data.stats); return <p className="muted">{rating.score} · {language === 'ua' ? ({ developing: 'Розвиток', steady: 'Стабільність', advanced: 'Просунутий', elite: 'Еліта' } as Record<string, string>)[rating.tier] : rating.tier} · {leagueLabel(leagueDivision(rating), language)} · {language === 'ua' ? `Достовірність: ${rating.confidence === 'low' ? 'низька' : rating.confidence === 'medium' ? 'середня' : 'висока'}` : `Confidence: ${rating.confidence}`}</p> })()}
              </section>
              <section className={`card ${styles.archetype}`}>
                <h2>{t('Player style')}</h2>
                <strong>{t(data.stats.archetype?.name ?? 'developing')}</strong>
                <p className="muted">{t(data.stats.archetype?.name === 'developing' ? 'Play at least 100 decisions to reveal a style.' : 'Style is estimated from your saved action frequencies and updates as you play.')}</p>
              </section>
              <section className="card">
                <h2>{t('Decision ratings')}</h2>
                <p className="muted">{data.stats.ratedDecisions ? t('Ratings summarize how often saved strategy charts recommend your choices.') : t('New ratings will appear as you play. Older history is not reclassified.')}</p>
                <div className={styles.colorRatings}><span>{t('GREEN')} <strong>{data.stats.ratingCounts.green}</strong></span><span>{t('YELLOW')} <strong>{data.stats.ratingCounts.yellow}</strong></span><span>{t('RED')} <strong>{data.stats.ratingCounts.red}</strong></span></div>
                <div className={styles.ratingRow}>{(['fish', 'octopus', 'dolphin', 'barracuda', 'shark'] as const).map((rating) => <div key={rating}><SeaCharacter species={rating} label={t(rating)} /><span>{t(rating)}</span><strong>{data.stats.creatureCounts[rating]}</strong></div>)}</div>
              </section>
              <section className="card">
                <h2>{t('By position')}</h2>
                <div className={styles.table}>
                  {Object.entries(data.stats.byPosition).sort(([a], [b]) => a.localeCompare(b)).map(([position, stats]) => (
                    <div className={styles.tableRow} key={position}><strong>{position}</strong><span>{stats.hands} {t('Hands')}</span><span>{stats.decisions} {t('Decisions')}</span></div>
                  ))}
                </div>
              </section>
              <section className="card">
                <h2>{t('By street')}</h2>
                <div className={styles.table}>
                  {Object.entries(data.stats.byStreet).sort(([a], [b]) => a.localeCompare(b)).map(([street, stats]) => (
                    <div className={styles.tableRow} key={street}><strong>{formatStreet(street)}</strong><span>{stats.decisions} {t('Decisions')}</span></div>
                  ))}
                </div>
              </section>
              <section className="card">
                <h2>{t('Strengths and weaknesses')}</h2>
                {(() => {
                  const summary = areaSummary(data.stats.byStreet)
                  if (!summary) return <p className="muted">{t('Not enough observations yet')}</p>
                  const [strongestKey, strongest] = summary.strongest
                  const [weakestKey, weakest] = summary.weakest
                  return <div className={styles.table}><div className={styles.tableRow}><strong>{t('Strongest observed area')}</strong><span>{formatStreet(strongestKey)}</span><span>{Math.round(strongest.correctDecisions / strongest.decisions * 100)}%</span></div><div className={styles.tableRow}><strong>{t('Needs more practice')}</strong><span>{formatStreet(weakestKey)}</span><span>{Math.round(weakest.correctDecisions / weakest.decisions * 100)}%</span></div></div>
                })()}
              </section>
              {!!data.tournaments?.length && <section className="card"><h2>{t('Tournament history')}</h2><div className={styles.table}>{data.tournaments.map((item) => <button className={styles.tableRow} type="button" key={item.number} onClick={() => setSelectedTournament((current) => current === item.number ? null : item.number)}><strong>#{item.number}</strong><span>{item.hands} {t('Hands')}</span><span>{item.evLossBb.toFixed(2)} BB EV</span><span>{item.completedAt ? new Date(item.completedAt).toLocaleDateString() : '—'}</span></button>)}</div>{data.tournaments.filter((item) => item.number === selectedTournament).map((item) => <div key={`detail-${item.number}`} className="table"><h3>{t('Tournament details')}</h3><p className="muted">{item.correct} {t('correct')}, {item.wrong} {t('wrong')}, {item.evLossBb.toFixed(2)} BB EV</p>{item.handDetails.map((hand, index) => <div className={styles.tableRow} key={String(hand.id)}><strong>#{index + 1}</strong><span>{hand.correct === null ? t('Not rated') : hand.correct ? t('Correct') : t('Review')}</span><span>{hand.actions.filter((action) => action && typeof action === 'object' && 'street' in action).map((action) => { const value = action as { street?: unknown; selected?: unknown }; return `${String(value.street)}: ${String(value.selected ?? '')}` }).join(' · ') || t('No detailed Solver record')}</span></div>)}</div>)}</section>}
            </>}
    </main>
  )
}
