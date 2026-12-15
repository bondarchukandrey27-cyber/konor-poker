'use client'
import { useState } from 'react'
import { useLanguage } from '@/lib/i18n'
export function KonorAIAsk({ context }: { context: Record<string, unknown> }) {
  const { language } = useLanguage()
  const [answer, setAnswer] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const questions = language === 'ua'
    ? ['Чому це помилка?', 'Чому змінився діапазон?', 'Що тренувати далі?']
    : ['Why is this a mistake?', 'Why did the range change?', 'What should I train next?']
  async function ask(question: string) {
    setLoading(true)
    try {
      const initData = (window as Window & { Telegram?: { WebApp?: { initData?: string } } }).Telegram?.WebApp?.initData ?? ''
      const response = await fetch('/api/konor/coach', { method: 'POST', headers: { 'content-type': 'application/json', 'x-telegram-init-data': initData }, body: JSON.stringify({ question, context: { ...context, language } }) })
      const data = await response.json()
      // Never expose raw infrastructure/authentication errors in the player
      // UI; technical details stay server-side while the game remains usable.
      setAnswer(response.ok && typeof data.answer === 'string'
        ? data.answer
        : language === 'ua' ? 'KONOR тимчасово недоступний.' : 'KONOR is temporarily unavailable.')
    } catch {
      setAnswer(language === 'ua' ? 'KONOR тимчасово недоступний.' : 'KONOR is temporarily unavailable.')
    } finally { setLoading(false) }
  }
  return <details className="card club-ask" style={{ marginTop: 10 }}>
    <summary className="btn">{language === 'ua' ? 'Запитати KONOR' : 'Ask KONOR'}</summary>
    <div className="club-ask-buttons">{questions.map((question) => <button key={question} className="btn" disabled={loading} onClick={() => void ask(question)}>{question}</button>)}</div>
    {loading && <p className="club-thinking" role="status">{language === 'ua' ? 'KONOR аналізує…' : 'KONOR is analysing…'}</p>}
    {answer && <p className="editor__help" role="status">{answer}</p>}
  </details>
}
