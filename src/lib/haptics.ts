export type HapticKind = 'light' | 'success' | 'warning'
export type PokerSound = 'action' | 'success' | 'warning' | 'street'

/** Best-effort mobile feedback; gameplay never depends on it. */
export function triggerHaptic(kind: HapticKind = 'light'): void {
  try {
    const telegram = (window as Window & { Telegram?: { WebApp?: { HapticFeedback?: { impactOccurred?: (style: string) => void; notificationOccurred?: (type: string) => void } } } }).Telegram?.WebApp?.HapticFeedback
    if (kind === 'light') telegram?.impactOccurred?.('light')
    else telegram?.notificationOccurred?.(kind)
    if (!telegram && 'vibrate' in navigator) navigator.vibrate(kind === 'warning' ? [18, 24, 18] : kind === 'success' ? 24 : 10)
  } catch { /* Haptics are optional in desktop browsers and WebViews. */ }
}

/** Small local Web Audio cues. They are created only after a user action and
 * can be disabled without affecting gameplay. No audio files or network calls
 * are involved. */
export function playPokerSound(kind: PokerSound = 'action'): void {
  if (typeof window === 'undefined') return
  try {
    if (window.localStorage.getItem('sharky-sound-enabled-v1') === '0') return
  } catch { /* Sound remains enabled for this interaction. */ }
  const AudioContextCtor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioContextCtor) return
  try {
    const context = new AudioContextCtor()
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    const frequency = kind === 'success' ? 660 : kind === 'warning' ? 180 : kind === 'street' ? 420 : 300
    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(frequency, context.currentTime)
    if (kind === 'success') oscillator.frequency.exponentialRampToValueAtTime(880, context.currentTime + .08)
    gain.gain.setValueAtTime(.0001, context.currentTime)
    gain.gain.exponentialRampToValueAtTime(.045, context.currentTime + .008)
    gain.gain.exponentialRampToValueAtTime(.0001, context.currentTime + .12)
    oscillator.connect(gain).connect(context.destination)
    oscillator.start()
    oscillator.stop(context.currentTime + .13)
    oscillator.addEventListener('ended', () => { void context.close() }, { once: true })
  } catch { /* Audio is optional and must never block a hand. */ }
}
