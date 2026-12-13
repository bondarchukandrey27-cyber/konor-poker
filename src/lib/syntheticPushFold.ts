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

export async function loadSyntheticPushFoldBatch(url = '/synthetic-push-fold-v1-1000.json'): Promise<SyntheticPushFoldBatch> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Synthetic batch unavailable (${response.status})`)
  return validateSyntheticPushFoldBatch(await response.json())
}
