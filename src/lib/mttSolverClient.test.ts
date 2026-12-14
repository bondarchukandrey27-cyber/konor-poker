import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMttSolverJob, solveMttPostflop, takeMttSolverAction, validateSolverDecisionEv, validateSolverStepEv, waitForMttSolverJob } from './mttSolverClient'

const request = {
  config_toml: 'board = "Qs Jh 2h"',
  hero_player: 0 as const,
  oop_cards: ['As', 'Ac'] as [string, string],
  ip_cards: ['Ks', 'Kc'] as [string, string],
  seed: 12,
}

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('MTT solver HTTP client', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('rejects a decision when any exposed action lacks numeric EV', () => {
    const decision = { actions: [{ kind: 'fold', amount_to: null }, { kind: 'call', amount_to: 2 }], action_evs: [0, 1.25], ev_unit: 'bb' as const, best_ev: 1.25, action_ev_losses: [1.25, 0] } as any
    expect(validateSolverDecisionEv(decision)).toBe(decision)
    expect(() => validateSolverDecisionEv({ ...decision, action_evs: [0] })).toThrow('complete EV coverage')
    expect(() => validateSolverDecisionEv({ ...decision, best_ev: 9 })).toThrow('best EV mismatch')
  })

  it('validates decisions embedded in solver steps before UI consumption', () => {
    const step = { events: [], terminal: null, decision: {
      actions: [{ kind: 'fold', amount_to: null }, { kind: 'call', amount_to: 2 }],
      action_evs: [0, 1], ev_unit: 'bb' as const, best_ev: 1, action_ev_losses: [1, 0],
    } } as any
    expect(validateSolverStepEv(step)).toBe(step)
    expect(() => validateSolverStepEv({ ...step, decision: { ...step.decision, action_evs: undefined } })).toThrow('complete EV coverage')
  })

  it('sends Telegram initData and posts the solve request', async () => {
    vi.stubGlobal('window', {
      Telegram: { WebApp: { initData: 'signed-telegram-data' } },
    })
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ job_id: 'job-1' }, 202))
      .mockResolvedValueOnce(response({ job_id: 'job-1', status: 'succeeded', result: {
        session_id: 'job-1',
        initial_step: { events: [], decision: null, terminal: { kind: 'showdown', pot: 2 } },
      } }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(solveMttPostflop(request, { pollIntervalMs: 0 })).resolves.toMatchObject({ session_id: 'job-1' })
    expect(fetchMock).toHaveBeenCalledWith('/api/mtt-solver/jobs', expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({ 'x-telegram-init-data': 'signed-telegram-data' }),
      body: JSON.stringify(request),
    }))
  })

  it('polls until a job succeeds and returns its generated line', async () => {
    vi.stubGlobal('window', {
      Telegram: { WebApp: { initData: 'signed-telegram-data' } },
      setTimeout: (callback: () => void) => setTimeout(callback, 0),
      clearTimeout,
    })
    const result = { session_id: 'job-1', initial_step: { events: [], decision: null, terminal: null }, iterations: 2 }
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ job_id: 'job-1', status: 'running' }))
      .mockResolvedValueOnce(response({ job_id: 'job-1', status: 'succeeded', result }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(waitForMttSolverJob('job-1', { pollIntervalMs: 0 }))
      .resolves.toEqual(result)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/mtt-solver/jobs/job-1')
  })

  it('returns a readable solver failure', async () => {
    vi.stubGlobal('window', {
      Telegram: { WebApp: { initData: 'signed-telegram-data' } },
    })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      response({ job_id: 'job-1', status: 'failed', error: 'Estimated memory exceeds limit.' }),
    ))

    await expect(waitForMttSolverJob('job-1'))
      .rejects.toThrow('Estimated memory exceeds limit.')
  })

  it('reports when opened without Telegram authentication', async () => {
    vi.stubGlobal('window', { Telegram: { WebApp: { initData: '' } } })
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(createMttSolverJob(request)).rejects.toThrow('Open Konor Poker inside Telegram')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('submits a selected action to the active solver session', async () => {
    vi.stubGlobal('window', {
      Telegram: { WebApp: { initData: 'signed-telegram-data' } },
    })
    const step = { events: [], decision: null, terminal: { kind: 'fold', folder: 1, pot: 2 } }
    const fetchMock = vi.fn().mockResolvedValue(response(step))
    vi.stubGlobal('fetch', fetchMock)

    await expect(takeMttSolverAction('session-1', 2)).resolves.toEqual(step)
    expect(fetchMock).toHaveBeenCalledWith('/api/mtt-solver/sessions/session-1/action', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ action: 2 }),
    }))
  })
})
