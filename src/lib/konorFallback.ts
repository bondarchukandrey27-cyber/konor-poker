export function fallback(question: string, context: Record<string, unknown>): string {
  const ua = context.language !== "en";
  const uncertain = context.evConfidence === "insufficient" || context.evConfidence === "unavailable";
  const street = typeof context.street === 'string' ? context.street : '';
  const position = typeof context.position === 'string' ? context.position : '';
  const action = typeof context.action === 'string' ? context.action : '';
  const scenario = typeof context.scenario === 'string' ? context.scenario : '';
  const errors = Array.isArray(context.errors) ? context.errors.filter((item): item is string => typeof item === 'string').slice(0, 2) : [];
  const situation = ua
    ? [street && `вулиця: ${street}`, position && `позиція: ${position}`, scenario && `сценарій: ${scenario}`, action && `обрана дія: ${action}`].filter(Boolean).join(', ')
    : [street && `street: ${street}`, position && `position: ${position}`, scenario && `spot: ${scenario}`, action && `chosen action: ${action}`].filter(Boolean).join(', ');
  const contextText = situation ? (ua ? ` У цій ситуації (${situation})` : ` In this spot (${situation})`) : '';
  const uncertainty = uncertain ? (ua ? ' Точний EV для цього вузла недоступний.' : ' Exact EV is unavailable for this node.') : '';
  if (/слаб|тренир|weak|train/i.test(question)) return ua ? `KONOR:${contextText} повтори рішення, пов’язані з історією помилок, і порівняй їх із базовим чартом.${errors.length ? ` Зафіксовані теми: ${errors.join(', ')}.` : ''}${uncertainty}` : `KONOR:${contextText} review decisions linked to your saved mistakes and compare them with the base chart.${errors.length ? ` Recorded themes: ${errors.join(', ')}.` : ''}${uncertainty}`;
  if (/діапазон|диапазон|range/i.test(question)) return ua ? `KONOR:${contextText} адаптований діапазон — навчальна рекомендація на основі спостережень, а не GTO-рішення.${uncertainty}` : `KONOR:${contextText} the adapted range is an observation-based educational recommendation, not a GTO solution.${uncertainty}`;
  return ua ? `KONOR:${contextText} оцінюй дію за доступними частотами стратегії та лінією розіграшу, а не за результатом банку.${uncertainty}` : `KONOR:${contextText} evaluate the action from the available strategy frequencies and the line, not from the pot result.${uncertainty}`;
}
