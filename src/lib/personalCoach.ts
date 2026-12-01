export type PersonalStreet = 'preflop' | 'flop' | 'turn' | 'river'
export type PersonalAction = 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'other'
export type PersonalPattern = 'early_open' | 'three_bet_call' | 'turn_passive' | 'missed_bet' | 'overfold' | 'overcall'

export interface PersonalDecision {
  id: string
  street: PersonalStreet
  position: string
  scenario?: string
  action: PersonalAction
  frequency?: number
  evLossBb?: number
  potBb?: number
  bestAction?: PersonalAction
  exact: boolean
}

export interface PersonalCoachStore {
  events: PersonalDecision[]
  total: number
  lastTip?: { pattern: PersonalPattern; at: number; variant: number }
}

const MAX_EVENTS = 600
const MIN_SAMPLES = 6
const MIN_LEAKS = 4
const MIN_LEAK_RATE = 0.4
const STORAGE_PREFIX = 'sharky-personal-coach-v1:'

export function personalStorageKey(userId: string): string { return STORAGE_PREFIX + userId }

export function readPersonalStore(storage: Pick<Storage, 'getItem'>, userId: string): PersonalCoachStore {
  try {
    const raw = JSON.parse(storage.getItem(personalStorageKey(userId)) ?? '{}') as PersonalCoachStore
    const events = Array.isArray(raw.events) ? raw.events.filter(validEvent).slice(-MAX_EVENTS) : []
    return { events, total: Number.isSafeInteger(raw.total) ? Math.max(raw.total, events.length) : events.length, lastTip: raw.lastTip }
  } catch { return { events: [], total: 0 } }
}

export function writePersonalStore(storage: Pick<Storage, 'setItem'>, userId: string, store: PersonalCoachStore): void {
  storage.setItem(personalStorageKey(userId), JSON.stringify({ ...store, events: store.events.slice(-MAX_EVENTS) }))
}

function validEvent(value: unknown): value is PersonalDecision {
  if (!value || typeof value !== 'object') return false
  const event = value as PersonalDecision
  return typeof event.id === 'string' && event.id.length < 150 &&
    ['preflop', 'flop', 'turn', 'river'].includes(event.street) &&
    ['fold', 'check', 'call', 'bet', 'raise', 'other'].includes(event.action) &&
    typeof event.position === 'string' && typeof event.exact === 'boolean'
}

export function mergePersonalEvents(local: readonly PersonalDecision[], remote: readonly PersonalDecision[]): PersonalDecision[] {
  const merged = new Map<string, PersonalDecision>()
  for (const event of [...remote, ...local]) if (validEvent(event)) merged.set(event.id, event)
  return [...merged.values()].slice(-MAX_EVENTS)
}

function normalizeAction(value: unknown): PersonalAction {
  if (typeof value !== 'string') return 'other'
  const word = value.toLowerCase()
  if (/fold|фолд|пас/.test(word)) return 'fold'
  if (/check|чек/.test(word)) return 'check'
  if (/call|кол/.test(word)) return 'call'
  if (/raise|рейз|підвищ/.test(word)) return 'raise'
  if (/bet|став/.test(word)) return 'bet'
  return 'other'
}

/** Only a concrete exact node can supply a loss or a strategy frequency. */
export function personalDecisionFromAction(id: string, action: Record<string, unknown>, position: string): PersonalDecision | null {
  const street = action.street === 'flop' || action.street === 'turn' || action.street === 'river' ? action.street : 'preflop'
  const selected = typeof action.selected_action === 'number' ? action.selected_action : -1
  const options = Array.isArray(action.options) ? action.options : []
  const selectedAction = street === 'preflop' ? action.action : action.action_kind ?? options[selected] ?? action.selected
  const exact = action.approximate !== true && action.grade !== null && action.grade !== undefined
  if (!exact) return null
  const frequencies = Array.isArray(action.action_frequencies) ? action.action_frequencies : []
  const rawFrequency = street === 'preflop' ? action.strategy_frequency :
    selected >= 0 && Array.isArray(action.probabilities) ? Number(action.probabilities[selected]) / 100 : action.strategy_frequency
  const frequency = typeof rawFrequency === 'number' && Number.isFinite(rawFrequency) && rawFrequency >= 0 && rawFrequency <= 1 ? rawFrequency :
    selected >= 0 && typeof frequencies[selected] === 'number' ? frequencies[selected] : undefined
  const evLossBb = typeof action.ev_loss_bb === 'number' && Number.isFinite(action.ev_loss_bb) && action.ev_loss_bb >= 0 ? action.ev_loss_bb : undefined
  const potBb = typeof action.decision_pot_bb === 'number' && Number.isFinite(action.decision_pot_bb) && action.decision_pot_bb > 0 ? action.decision_pot_bb : undefined
  const bestAction = action.best_action_kind ?? (Array.isArray(action.action_evs) && Array.isArray(action.options)
    ? action.options[action.action_evs.indexOf(Math.max(...action.action_evs))] : undefined)
  return { id, street, position, scenario: typeof action.scenario === 'string' ? action.scenario : undefined,
    action: normalizeAction(selectedAction), frequency, evLossBb, potBb, bestAction: normalizeAction(bestAction), exact }
}

export function personalEventsFromHands(hands: readonly { id: string | number; format?: string; hero_position: string; actions: unknown[] }[]): PersonalDecision[] {
  const result: PersonalDecision[] = []
  for (const hand of [...hands].reverse()) {
    if (hand.format !== 'mtt' || !Array.isArray(hand.actions)) continue
    hand.actions.forEach((raw, index) => {
      if (!raw || typeof raw !== 'object') return
      const action = raw as Record<string, unknown>
      if (action.position !== hand.hero_position && action.street === undefined && action.position !== undefined) return
      const id = typeof action.personal_coach_event_id === 'string' ? action.personal_coach_event_id : `history:${hand.id}:${index}`
      const event = personalDecisionFromAction(id, action, hand.hero_position)
      if (event) result.push(event)
    })
  }
  return result.slice(-MAX_EVENTS)
}

function supported(event: PersonalDecision): boolean {
  if (event.frequency !== undefined && event.frequency > 0) return true
  if (event.evLossBb !== undefined && event.potBb !== undefined && event.evLossBb / event.potBb <= 0.05) return true
  return false
}

function leak(event: PersonalDecision): boolean {
  if (!event.exact || supported(event)) return false
  return (event.evLossBb !== undefined && event.potBb !== undefined && event.evLossBb / event.potBb > 0.05) || event.frequency === 0
}

function meaningfulEvLoss(event: PersonalDecision): boolean {
  return event.evLossBb !== undefined && event.potBb !== undefined && event.evLossBb / event.potBb > 0.05
}

function relevant(pattern: PersonalPattern, event: PersonalDecision): boolean {
  switch (pattern) {
    case 'early_open': return event.street === 'preflop' && event.scenario === 'open' && ['UTG', 'UTG+1', 'HJ', 'LJ'].includes(event.position)
    case 'three_bet_call': return event.street === 'preflop' && event.scenario === 'vs-3bet'
    case 'turn_passive': return event.street === 'turn' && (event.action === 'check' || event.action === 'bet' || event.action === 'raise')
    case 'missed_bet': return (event.street === 'flop' || event.street === 'river') && (event.action === 'check' || event.action === 'bet' || event.action === 'raise')
    case 'overfold': return event.action === 'fold' || event.action === 'call' || event.action === 'raise'
    case 'overcall': return event.action === 'call' || event.action === 'fold' || event.action === 'raise'
  }
}

function matches(pattern: PersonalPattern, event: PersonalDecision): boolean {
  if (!leak(event)) return false
  switch (pattern) {
    case 'early_open': return event.action === 'raise'
    case 'three_bet_call': return event.action === 'call'
    case 'turn_passive': return meaningfulEvLoss(event) && event.action === 'check' && (event.bestAction === 'bet' || event.bestAction === 'raise')
    case 'missed_bet': return meaningfulEvLoss(event) && event.action === 'check' && (event.bestAction === 'bet' || event.bestAction === 'raise')
    case 'overfold': return meaningfulEvLoss(event) && event.action === 'fold'
    case 'overcall': return meaningfulEvLoss(event) && event.action === 'call'
  }
}

export interface PersonalTip { pattern: PersonalPattern; message: string; samples: number; leaks: number; variant: number }

const COPY: Record<PersonalPattern, { en: string[]; ua: string[] }> = {
  early_open: { en: ['You have opened too wide from early position several times. Check the range before raising.', 'Early-position opens have been a recurring leak. Give your opening chart another look.'], ua: ['Ти вже кілька разів відкривався занадто широко з ранньої позиції. Звіряй руку з діапазоном.', 'Завеликі відкриття з ранньої позиції повторюються. Перевір префлоп-діапазон.'] },
  three_bet_call: { en: ['You have called 3-bets outside the chart several times. Check the defense range and price.', 'Calls versus 3-bets keep falling outside the chart. Compare this hand with its range.'], ua: ['Ти часто колюєш 3-бети поза чартом. Перевір діапазон захисту й ціну колу.', 'Коли проти 3-бетів повторно виходять за межі чарту. Звіряй руку з діапазоном.'] },
  turn_passive: { en: ['You often pass up profitable turn aggression. Look for second barrels supported by this Solver node.', 'Turn checks have repeatedly missed value. Check whether this board favors another bet.'], ua: ['Ти часто пропускаєш вигідну агресію на терні. Перевір можливість другої ставки у Solver.', 'Повторні чеки на терні втрачали EV. Перевір, чи підтримує борд другу ставку.'] },
  missed_bet: { en: ['You have passed up profitable bets in similar postflop spots. Review the current value and bluff mix.', 'Missed bets recur in your hands. Consider the Solver-supported betting line here.'], ua: ['Ти не раз пропускав вигідні ставки на постфлопі. Перевір мікс добору й блефу.', 'Пропущені ставки повторюються. Розглянь лінію ставки, яку підтримує Solver.'] },
  overfold: { en: ['You have folded too often when continuing was worth more. Check the pot odds and Solver mix.', 'Several folds have cost EV. Recheck the defense range before giving up.'], ua: ['Ти часто фолдиш там, де продовження має більше EV. Перевір шанси банку й мікс Solver.', 'Кілька фолдів коштували EV. Перевір діапазон захисту перед пасом.'] },
  overcall: { en: ['Calls have repeatedly cost EV. Check the price and the hands Solver continues with.', 'You have called too widely in several spots. Compare the hand with the current Solver range.'], ua: ['Коли не раз коштували EV. Перевір ціну та руки, з якими Solver продовжує.', 'Ти кілька разів колював занадто широко. Звір руку з поточним діапазоном Solver.'] },
}

/** A trend needs six comparable decisions, four verified leaks and a 40% leak rate. */
export function selectPersonalTip(store: PersonalCoachStore, current: PersonalDecision, language: 'en' | 'ua'): PersonalTip | null {
  if (!current.exact || !store.events.some((event) => event.id === current.id)) return null
  const patterns: PersonalPattern[] = ['early_open', 'three_bet_call', 'turn_passive', 'missed_bet', 'overfold', 'overcall']
  if (store.lastTip && store.total - store.lastTip.at < 5) return null
  for (const pattern of patterns) {
    if (!matches(pattern, current)) continue
    if (store.lastTip?.pattern === pattern && store.total - store.lastTip.at < 14) continue
    const samples = store.events.filter((event) => event.exact && relevant(pattern, event))
    const leaks = samples.filter((event) => matches(pattern, event)).length
    if (samples.length < MIN_SAMPLES || leaks < MIN_LEAKS || leaks / samples.length < MIN_LEAK_RATE) continue
    const variant = store.lastTip?.pattern === pattern ? (store.lastTip.variant + 1) % 2 : 0
    return { pattern, message: COPY[pattern][language][variant], samples: samples.length, leaks, variant }
  }
  return null
}
