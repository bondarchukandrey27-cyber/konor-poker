export interface MttSolverRequest {
  config_toml: string
  hero_player: 0 | 1
  oop_cards: [string, string]
  ip_cards: [string, string]
  seed?: number
}

export interface MttSolverAction {
  kind: 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'allin'
  amount_to: number | null
}

export type MttSolverEvent =
  | {
      type: 'decision'
      street: string
      board: string[]
      pot: number
      stacks: [number, number]
      player: 0 | 1
      combo: string
      actions: MttSolverAction[]
      frequencies: number[]
      expected: number
      action_evs?: number[]
      /** Exact node provenance and derived values in saved Full Hands exports. */
      best_ev?: number
      action_ev_losses?: number[]
      ev_unit?: 'bb'
      solver_node_id?: string
      selected: number
    }
  | { type: 'deal'; street: string; card: string; board: string[] }
  | { type: 'terminal'; result: { kind: 'fold'; folder: number; pot: number } | { kind: 'showdown'; pot: number } }

export interface MttSolverResult {
  session_id: string
  initial_step: MttSolverStep
  iterations: number
  exploitability_pct_of_pot: number | null
  payoff_unit: 'chips' | 'cste'
  solve_seconds: number
  preflight: {
    nodes: { decision: number; chance: number; fold: number; showdown: number; total: number }
    boards: number
    root_combos: [number, number]
    strategy_entries: number
    solver_storage_bytes: number
    chance_map_bytes: number
    estimated_peak_bytes: number
  }
}

export interface MttSolverDecision {
  street: string
  board: string[]
  pot: number
  stacks: [number, number]
  player: 0 | 1
  combo: string
  actions: MttSolverAction[]
  frequencies: number[]
  expected: number
  action_evs?: number[]
  /** Exact node provenance and derived values in saved Full Hands exports. */
  best_ev?: number
  action_ev_losses?: number[]
  ev_unit?: 'bb'
  solver_node_id?: string
}

export interface MttSolverStep {
  events: MttSolverEvent[]
  decision: MttSolverDecision | null
  terminal: { kind: 'fold'; folder: number; pot: number } | { kind: 'showdown'; pot: number } | null
}

/** Reject a solver decision unless every exposed action has a numeric EV and
 * the comparison fields agree with those values. Consumers may then safely
 * render the action list without falling back to chart frequencies. */
export function validateSolverDecisionEv(decision: MttSolverDecision): MttSolverDecision {
  if (!Array.isArray(decision.actions) || !Array.isArray(decision.action_evs) ||
      decision.action_evs.length !== decision.actions.length ||
      decision.action_evs.some(value => !Number.isFinite(value)) || decision.ev_unit !== 'bb') {
    throw new Error('Solver decision lacks complete EV coverage')
  }
  const best = Math.max(...decision.action_evs)
  if (decision.best_ev !== undefined && Math.abs(decision.best_ev - best) > 1e-8) {
    throw new Error('Solver decision best EV mismatch')
  }
  if (decision.action_ev_losses !== undefined &&
      (decision.action_ev_losses.length !== decision.actions.length ||
       decision.action_ev_losses.some((loss, index) => !Number.isFinite(loss) || Math.abs(loss - (best - decision.action_evs![index])) > 1e-8))) {
    throw new Error('Solver decision EV loss mismatch')
  }
  return decision
}

export function validateSolverStepEv(step: MttSolverStep): MttSolverStep {
  if (step.decision) validateSolverDecisionEv(step.decision)
  for (const event of step.events) {
    if (event.type === 'decision') validateSolverDecisionEv(event)
  }
  return step
}

type SolverJob =
  | { job_id: string; status: 'queued' | 'running' }
  | { job_id: string; status: 'succeeded'; result: MttSolverResult }
  | { job_id: string; status: 'failed'; error: string }

function getTelegramInitData(): string {
  const telegram = (window as Window & {
    Telegram?: { WebApp?: { initData?: string } }
  }).Telegram?.WebApp
  const initData = telegram?.initData
  if (!initData) throw new Error('Open Konor Poker inside Telegram to use the MTT solver.')
  return initData
}

async function readJson<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => ({})) as { error?: string }
  if (!response.ok) throw new Error(body.error || `MTT solver request failed (${response.status}).`)
  return body as T
}

export async function createMttSolverJob(
  request: MttSolverRequest,
  signal?: AbortSignal,
): Promise<string> {
  const response = await fetch('/api/mtt-solver/jobs', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-telegram-init-data': getTelegramInitData(),
    },
    body: JSON.stringify(request),
    cache: 'no-store',
    signal,
  })
  const job = await readJson<{ job_id: string }>(response)
  if (!job.job_id) throw new Error('The MTT solver returned no job id.')
  return job.job_id
}

export async function waitForMttSolverJob(
  jobId: string,
  options: { signal?: AbortSignal; pollIntervalMs?: number; timeoutMs?: number } = {},
): Promise<MttSolverResult> {
  const { signal, pollIntervalMs = 1000, timeoutMs = 15 * 60 * 1000 } = options
  const started = Date.now()

  while (Date.now() - started < timeoutMs) {
    if (signal?.aborted) throw new DOMException('The solver request was cancelled.', 'AbortError')
    const response = await fetch(`/api/mtt-solver/jobs/${encodeURIComponent(jobId)}`, {
      headers: { 'x-telegram-init-data': getTelegramInitData() },
      cache: 'no-store',
      signal,
    })
    const job = await readJson<SolverJob>(response)

    if (job.status === 'succeeded') {
      validateSolverStepEv(job.result.initial_step)
      return job.result
    }
    if (job.status === 'failed') throw new Error(job.error)

    await new Promise<void>((resolve, reject) => {
      const onAbort = () => {
        window.clearTimeout(timer)
        reject(new DOMException('The solver request was cancelled.', 'AbortError'))
      }
      const timer = window.setTimeout(() => {
        signal?.removeEventListener('abort', onAbort)
        resolve()
      }, pollIntervalMs)
      signal?.addEventListener('abort', onAbort, { once: true })
    })
  }

  throw new Error('The MTT solver is taking too long. Please try again later.')
}

export async function takeMttSolverAction(
  sessionId: string,
  action: number,
  signal?: AbortSignal,
): Promise<MttSolverStep> {
  const response = await fetch(`/api/mtt-solver/sessions/${encodeURIComponent(sessionId)}/action`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-telegram-init-data': getTelegramInitData(),
    },
    body: JSON.stringify({ action }),
    cache: 'no-store',
    signal,
  })
  return validateSolverStepEv(await readJson<MttSolverStep>(response))
}

export async function closeMttSolverSession(sessionId: string): Promise<void> {
  const response = await fetch(`/api/mtt-solver/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
    headers: { 'x-telegram-init-data': getTelegramInitData() },
    cache: 'no-store',
  })
  if (!response.ok && response.status !== 404) {
    const body = await response.json().catch(() => ({})) as { error?: string }
    throw new Error(body.error || `Could not close solver session (${response.status}).`)
  }
}

export async function solveMttPostflop(
  request: MttSolverRequest,
  options: { signal?: AbortSignal; pollIntervalMs?: number; timeoutMs?: number } = {},
): Promise<MttSolverResult> {
  const jobId = await createMttSolverJob(request, options.signal)
  return waitForMttSolverJob(jobId, options)
}
