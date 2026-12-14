export interface TerminalBbV2Row {
  template: string
  hero: string
  villain: string
  players: number
  stack: number
  pot: number
  call: number
  returned: number
  finalPot: number
  equity: number
  callEv: number
  foldEv: number
  rounding: number
}

export interface TerminalBbV2Batch { version: 2; rows: TerminalBbV2Row[] }

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

/** Validate exact terminal all-in equity rows before a consumer can expose
 * them. The payoff equation is checked against the declared rounding bound;
 * no chart frequency or synthetic EV is accepted by this contract. */
export function validateTerminalBbV2Batch(value: unknown): TerminalBbV2Batch {
  if (!value || typeof value !== 'object' || (value as { version?: unknown }).version !== 2 || !Array.isArray((value as { rows?: unknown }).rows)) {
    throw Error('Invalid terminal EV batch')
  }
  const rows = (value as { rows: unknown[] }).rows.map((row, index) => {
    if (!row || typeof row !== 'object') throw Error(`Invalid terminal EV row ${index}`)
    const item = row as Partial<TerminalBbV2Row>
    const numeric = ['players','stack','pot','call','returned','finalPot','equity','callEv','foldEv','rounding'] as const
    if (!item.template || !item.hero || !item.villain || numeric.some(key => !finite(item[key]))) throw Error(`Invalid terminal EV row ${index}`)
    if ((item.players as number) < 2 || (item.stack as number) <= 0 || (item.pot as number) <= 0 || (item.call as number) < 0 ||
        (item.returned as number) < 0 || (item.finalPot as number) <= 0 || (item.equity as number) < 0 || (item.equity as number) > 1 ||
        (item.foldEv as number) !== 0 || (item.rounding as number) < 0) throw Error(`Invalid terminal EV row ${index}`)
    const expected = (item.equity as number) * (item.finalPot as number) - (item.call as number)
    const tolerance = Math.max(1e-9, item.rounding as number) + 1e-9
    if (Math.abs((item.finalPot as number) - ((item.pot as number) + (item.call as number) - (item.returned as number))) > tolerance) {
      throw Error(`Terminal pot equation mismatch at row ${index}`)
    }
    if (Math.abs((item.callEv as number) - expected) > tolerance) throw Error(`Terminal EV equation mismatch at row ${index}`)
    return item as TerminalBbV2Row
  })
  const keys = rows.map(row => JSON.stringify([row.template, row.hero, row.villain, row.players, row.stack, row.pot, row.call, row.returned, row.finalPot]))
  if (new Set(keys).size !== keys.length) throw Error('Duplicate terminal EV rows')
  return { version: 2, rows }
}

let pending: Promise<TerminalBbV2Batch> | undefined
export function loadTerminalBbV2(): Promise<TerminalBbV2Batch> {
  if (!pending) pending = fetch('/terminal-bb-v2.json').then(async response => {
    if (!response.ok) throw Error('Terminal EV batch unavailable')
    return validateTerminalBbV2Batch(await response.json())
  }).catch(error => { pending = undefined; throw error })
  return pending
}

export function resetTerminalBbV2Cache(): void { pending = undefined }
