const seenUpdates = new Set()

const MENU = { inline_keyboard: [
  [{ text: '🃏 Відкрити Konor', callback_data: 'app' }],
  [{ text: 'ℹ️ Про Konor', callback_data: 'about' }, { text: '🧠 Можливості', callback_data: 'features' }],
  [{ text: '📰 Новини', callback_data: 'news' }, { text: '❓ Допомога', callback_data: 'help' }],
] }
const text = {
  start: '🦈 <b>Вітаємо в Konor!</b>\n\nПерсональний тренажер MTT-покеру для роботи з префлопом, постфлопом, Solver Coach, Personal Coach, EV та турнірами.',
  about: 'ℹ️ <b>Про Konor</b>\n\nKonor допомагає тренуватися на реальних покерних ситуаціях, розбирати рішення Solver, бачити власні помилки та відстежувати прогрес.',
  features: '🧠 <b>Можливості</b>\n\n• MTT Preflop Training\n• Postflop Training\n• Solver Coach\n• Personal Coach\n• EV Analysis\n• Full Hands\n• Турніри по 50 роздач\n• Профіль, статистика та XP',
  help: '❓ <b>Як користуватися</b>\n\n/start — головне меню\n/app — відкрити тренажер\n/about — про Konor\n/features — можливості\n/news — новини\n/coach — про тренера',
  coach: '⭐ <b>Рекомендація тренера</b>\n\nІгор Попек рекомендує Konor як інструмент для розвитку навичок MTT-покеру. Тут немає додаткових цитат або непідтверджених регалій.',
}
function menu() { return { inline_keyboard: MENU.inline_keyboard } }
function back() { return { inline_keyboard: [[{ text: '↩️ Головне меню', callback_data: 'menu' }], [{ text: '🃏 Відкрити Konor', callback_data: 'app' }]] } }
function appButton(url) { return { inline_keyboard: [[{ text: '🃏 Відкрити Konor', web_app: { url } }], [{ text: '↩️ Головне меню', callback_data: 'menu' }]] } }
function responseFor(command, env) {
  if (command === 'start') return { text: text.start, reply_markup: menu() }
  if (command === 'app') return { text: '🃏 Відкрийте тренажер Konor та почніть тренування.', reply_markup: appButton(env.MINI_APP_URL) }
  if (command === 'about') return { text: text.about, reply_markup: back() }
  if (command === 'features') return { text: text.features, reply_markup: back() }
  if (command === 'help') return { text: text.help, reply_markup: back() }
  if (command === 'coach') return { text: text.coach, reply_markup: back() }
  if (command === 'news') return { text: env.SHARKY_NEWS_URL ? '📰 <b>Новини SHARKY</b>\n\nСлідкуйте за оновленнями каналу.' : '📰 <b>Новини SHARKY</b>\n\nКанал новин ще не підключено.', reply_markup: env.SHARKY_NEWS_URL ? { inline_keyboard: [[{ text: '📰 Відкрити канал', url: env.SHARKY_NEWS_URL }], [{ text: '↩️ Головне меню', callback_data: 'menu' }]] } : back() }
  return { text: 'Оберіть розділ у меню або скористайтеся /help.', reply_markup: menu() }
}
async function telegram(env, method, body) {
  const response = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  if (!response.ok) throw new Error(`Telegram API ${response.status}`)
  return response
}
export async function handleUpdate(update, env) {
  if (!update || !Number.isSafeInteger(update.update_id) || seenUpdates.has(update.update_id)) return
  seenUpdates.add(update.update_id)
  if (seenUpdates.size > 1000) seenUpdates.delete(seenUpdates.values().next().value)
  const callback = update.callback_query
  if (callback) {
    const answer = responseFor(callback.data || 'start', env)
    await telegram(env, 'answerCallbackQuery', { callback_query_id: callback.id })
    if (callback.message?.chat?.id) await telegram(env, 'editMessageText', { chat_id: callback.message.chat.id, message_id: callback.message.message_id, text: answer.text, parse_mode: 'HTML', reply_markup: answer.reply_markup })
    return
  }
  const message = update.message
  if (!message?.chat?.id || typeof message.text !== 'string') return
  const command = message.text.trim().split(/\s+/)[0].replace(/^\//, '').split('@')[0].toLowerCase()
  const answer = responseFor(command, env)
  await telegram(env, 'sendMessage', { chat_id: message.chat.id, text: answer.text, parse_mode: 'HTML', reply_markup: answer.reply_markup })
}
export default { async fetch(request, env) {
  if (request.method !== 'POST') return new Response('Konor Telegram webhook', { status: 200 })
  if (env.TELEGRAM_WEBHOOK_SECRET && request.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.TELEGRAM_WEBHOOK_SECRET) return new Response('Unauthorized', { status: 401 })
  try { await handleUpdate(await request.json(), env); return new Response('OK') } catch (error) { console.error(JSON.stringify({ message: 'Konor bot webhook error', error: error instanceof Error ? error.message : String(error) })); return new Response('OK') }
} }
export { responseFor }
