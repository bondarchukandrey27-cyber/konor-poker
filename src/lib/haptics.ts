export type HapticKind = 'light' | 'success' | 'warning'

/** Best-effort mobile feedback; gameplay never depends on it. */
export function triggerHaptic(kind: HapticKind = 'light'): void {
  try {
    const telegram = (window as Window & { Telegram?: { WebApp?: { HapticFeedback?: { impactOccurred?: (style: string) => void; notificationOccurred?: (type: string) => void } } } }).Telegram?.WebApp?.HapticFeedback
    if (kind === 'light') telegram?.impactOccurred?.('light')
    else telegram?.notificationOccurred?.(kind)
    if (!telegram && 'vibrate' in navigator) navigator.vibrate(kind === 'warning' ? [18, 24, 18] : kind === 'success' ? 24 : 10)
  } catch { /* Haptics are optional in desktop browsers and WebViews. */ }
}
