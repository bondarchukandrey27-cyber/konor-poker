export type BotSpeed = 'normal' | 'fast' | 'skip'
const KEY = 'sharky-bot-speed-v1'

export function botDelayMs(speed: BotSpeed): number { return speed === 'normal' ? 2000 : 0 }

export function readBotSpeed(storage: Pick<Storage, 'getItem'>): BotSpeed {
  try {
    const value = storage.getItem(KEY)
    return value === 'fast' || value === 'skip' ? value : 'normal'
  } catch { return 'normal' }
}

export function saveBotSpeed(storage: Pick<Storage, 'setItem'>, speed: BotSpeed): void {
  storage.setItem(KEY, speed)
}
