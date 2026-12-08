import { classifyPostflopTexture } from './postflopTexture'

export function fallback(question: string, context: Record<string, unknown>): string {
  const ua = context.language !== "en";
  const uncertain = context.evConfidence === "insufficient" || context.evConfidence === "unavailable";
  const street = typeof context.street === 'string' ? context.street : '';
  const position = typeof context.position === 'string' ? context.position : '';
  const action = typeof context.action === 'string' ? context.action : '';
  const scenario = typeof context.scenario === 'string' ? context.scenario : '';
  const board = Array.isArray(context.board) ? context.board.filter((item): item is string => typeof item === 'string').slice(0, 5) : []
  const cards = Array.isArray(context.cards) ? context.cards.filter((item): item is string => typeof item === 'string').slice(0, 2) : []
  const pot = typeof context.pot === 'number' && Number.isFinite(context.pot) ? context.pot : null
  const callAmount = typeof context.callAmount === 'number' && Number.isFinite(context.callAmount) ? context.callAmount : null
  const errors = Array.isArray(context.errors) ? context.errors.filter((item): item is string => typeof item === 'string').slice(0, 2) : [];
  const situation = ua
    ? [street && `вулиця: ${street}`, position && `позиція: ${position}`, scenario && `сценарій: ${scenario}`, action && `обрана дія: ${action}`].filter(Boolean).join(', ')
    : [street && `street: ${street}`, position && `position: ${position}`, scenario && `spot: ${scenario}`, action && `chosen action: ${action}`].filter(Boolean).join(', ');
  const contextText = situation ? (ua ? ` У цій ситуації (${situation})` : ` In this spot (${situation})`) : '';
  const textures = board.length >= 3 ? classifyPostflopTexture(board) : []
  const textureLabelsUa: Record<string, string> = { dry: 'сухий', dynamic: 'динамічний', monotone: 'монотонний', paired: 'спарений', 'flush-draw': 'із флеш-дро', 'straight-draw': 'зі стріт-дро' }
  const textureText = textures.length
    ? ua ? ` Текстура: ${textures.map((item) => textureLabelsUa[item] ?? item).join(', ')}.` : ` Texture: ${textures.join(', ')}.`
    : ''
  const boardText = board.length ? (ua ? ` Борд: ${board.join(' ')}.${textureText}` : ` Board: ${board.join(' ')}.${textureText}`) : ''
  const handText = cards.length ? (ua ? ` Карти героя: ${cards.join(' ')}.` : ` Hero cards: ${cards.join(' ')}.`) : ''
  const priceText = pot !== null && callAmount !== null && callAmount > 0 ? (ua ? ` Колл ${callAmount.toFixed(1)} BB у банк ${pot.toFixed(1)} BB потребує приблизно ${(callAmount / (pot + callAmount) * 100).toFixed(1)}% equity.` : ` Calling ${callAmount.toFixed(1)} BB into ${pot.toFixed(1)} BB requires about ${(callAmount / (pot + callAmount) * 100).toFixed(1)}% equity.`) : ''
  const uncertainty = uncertain ? (ua ? ' Точний EV для цього вузла недоступний.' : ' Exact EV is unavailable for this node.') : '';
  if (/слаб|тренир|weak|train/i.test(question)) return ua ? `KONOR:${contextText} повтори рішення, пов’язані з історією помилок, і порівняй їх із базовим чартом.${errors.length ? ` Зафіксовані теми: ${errors.join(', ')}.` : ''}${uncertainty}` : `KONOR:${contextText} review decisions linked to your saved mistakes and compare them with the base chart.${errors.length ? ` Recorded themes: ${errors.join(', ')}.` : ''}${uncertainty}`;
  if (/діапазон|диапазон|range/i.test(question)) return ua ? `KONOR:${contextText} адаптований діапазон — навчальна рекомендація на основі спостережень, а не GTO-рішення.${uncertainty}` : `KONOR:${contextText} the adapted range is an observation-based educational recommendation, not a GTO solution.${uncertainty}`;
  const strategicCue = textures.some((item) => item === 'dynamic' || item === 'flush-draw' || item === 'straight-draw')
    ? ua ? ' Динамічна текстура збільшує кількість майбутніх змін equity; оцінюй ціну коллу й можливі аути.' : ' A dynamic texture creates more future equity shifts; weigh the call price and available outs.'
    : textures.includes('paired')
      ? ua ? ' На спареному борді враховуй зміну доступних комбінацій і ризик сильніших повних будинків.' : ' On a paired board, account for changed combinations and the risk of stronger full houses.'
      : ''
  return ua ? `KONOR:${contextText}${handText}${boardText}${priceText}${strategicCue} оцінюй дію за доступними частотами стратегії та лінією розіграшу, а не за результатом банку.${uncertainty}` : `KONOR:${contextText}${handText}${boardText}${priceText}${strategicCue} evaluate the action from the available strategy frequencies and the line, not from the pot result.${uncertainty}`;
}
