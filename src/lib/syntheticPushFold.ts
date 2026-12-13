export interface SyntheticPushFoldAction { action: 'fold' | 'call'; evBb: number }
export interface SyntheticPushFoldSituation { id: string; hero: string; position: string; effectiveStackBb: number; villainRange: string[]; actions: SyntheticPushFoldAction[]; source: string; assumptions: string[] }
export interface SyntheticPushFoldBatch { schemaVersion: 'sharky-synthetic-push-fold-v1'; kind: 'model'; situations: SyntheticPushFoldSituation[] }

export function validateSyntheticPushFoldBatch(value: unknown): SyntheticPushFoldBatch {
  if (!value || typeof value !== 'object') throw new Error('Invalid synthetic push/fold batch')
  const batch = value as Partial<SyntheticPushFoldBatch>
  if (batch.schemaVersion !== 'sharky-synthetic-push-fold-v1' || batch.kind !== 'model' || !Array.isArray(batch.situations)) throw new Error('Invalid synthetic push/fold schema')
  const ids = new Set<string>()
  for (const situation of batch.situations) {
    if (!situation || typeof situation.id !== 'string' || ids.has(situation.id) || !Number.isFinite(situation.effectiveStackBb) || !Array.isArray(situation.actions) || situation.actions.length !== 2 || situation.actions.some((action) => !['fold', 'call'].includes(action.action) || !Number.isFinite(action.evBb))) throw new Error('Invalid synthetic push/fold situation')
    ids.add(situation.id)
  }
  return batch as SyntheticPushFoldBatch
}

export type TerminalRow = ReturnType<typeof import('../../scripts/terminalBatch').terminalBatch>[number]

export async function loadTerminalRows(): Promise<TerminalRow[]> {
  const response = await fetch('/terminal-bb-v2.json')
  if (!response.ok) throw Error('Terminal package unavailable')
  const raw = (await response.text()).trim()
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))
  const digest = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
  if (digest !== '90e8e7214a101f50cab4c0ce6ee01195dddc5c67fb5c9b4a0c82dcc544430abb') throw Error('Unverified terminal data')
  const { rows } = JSON.parse(raw) as { rows: TerminalRow[] }
  // Randomize within difficulty bands, starting with close decisions.
  for (let i = rows.length - 1; i > 0; i--) {
    const start = Math.floor(i / 100) * 100
    const j = start + Math.floor(Math.random() * (i - start + 1))
    const temp = rows[i]
    rows[i] = rows[j]
    rows[j] = temp
  }
  return rows
}

export function pickUnseenSyntheticPushFold(batch: SyntheticPushFoldBatch, consumed: ReadonlySet<string>, cursor = 0): SyntheticPushFoldSituation | null {
  if (batch.situations.length === 0) return null
  const start = Number.isSafeInteger(cursor) && cursor >= 0 ? cursor % batch.situations.length : 0
  for (let offset = 0; offset < batch.situations.length; offset += 1) {
    const situation = batch.situations[(start + offset) % batch.situations.length]
    if (!consumed.has(situation.id)) return situation
  }
  return null
}
