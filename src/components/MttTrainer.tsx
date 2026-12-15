'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { BoardCards, HoleCards } from './HoleCards'
import { KonorCoach, type SeaRating } from './KonorCoach'
import { KonorAIAsk } from './KonorAIAsk'
import { RangeGrid } from './RangeGrid'
import { TableDiagram } from './TableDiagram'
import {
  generateInteractiveMttHand,
  getMttHeroDecision,
  applyMttHeroActionStep,
  playMttBotAction,
  replayRecordedMttBotAction,
  rewindMttHandBeforeRecordedActions,
  mttAggressiveTarget,
  type MttHandSetup,
  type MttHandState,
  type MttActionRecord,
  type MttRangeSets,
  type MttDecision,
} from '@/lib/mttHandSim'
import { loadMttRanges, type MttRangeType } from '@/lib/mttRanges'
import { PLAYER_COUNTS, POSITION_LABELS, positionsFor, type PlayerCount, type Position } from '@/lib/positions'
import { resolveActions, type Action } from '@/lib/range'
import type { Grade } from '@/lib/trainer'
import type { Stack } from '@/lib/scenarios'
import { cardLabel, type Card } from '@/lib/cards'
import { actionLabel } from '@/lib/fullHands'
import { useLanguage } from '@/lib/i18n'
import { readStoredXp, writeStoredXp, xpForDecision } from '@/lib/playerProgress'
import { mergeCareerAchievementStats, newAchievementReward } from '@/lib/careerAchievements'
import { recordChallengeDecision } from '@/lib/trainingChallenges'
import { playPokerSound, triggerHaptic } from '@/lib/haptics'
import {
  loadMttTournamentCatalog,
  nextTournamentCursor,
  readTournamentCursor,
  selectTournamentHand,
  tournamentKey,
  tournamentName,
  recordTournamentHand,
  readTournamentProgress,
  tournamentTotals,
  tournamentHandCount,
  type TournamentProgress,
  tournamentStorageKey,
  type TournamentSelection,
} from '@/lib/mttTournaments'
import { summarizeTournament, achievementsFor } from '@/lib/tournamentAnalytics'
import {
  loadMttFullHand,
  loadMttFullHandIndex,
  loadMttFullHandPreflopEvIndex,
  followsRecordedMttAction,
  nextMttFullHandSolverStep,
  pickMttFullHand,
  pickUnseenMttFullHandPreflopEvNode,
  type MttFullHandScript,
  type MttFullHandPreflopEvIndex,
} from '@/lib/mttFullHands'
import {
  advanceSolverPlay,
  chooseSolverAction,
  loadSolverDecision,
  solverNodePlayer,
  startSolverPlay,
  type SolverDecision,
  type SolverPlay,
  type SolverActionOverride,
} from '@/lib/solverPlay'
import { getMttSolverNode, solverActionToken } from '@/lib/solver'
import { classifyPostflopTexture } from '@/lib/postflopTexture'
import {
  prepareMttSolverHand,
  solverCardsForPosition,
  type MttSolverHand,
} from '@/lib/mttSolver'
import {
  buildMttSolverRequest,
  dealMttPostflopFlop,
} from '@/lib/mttPostflopRange'
import {
  closeMttSolverSession,
  solveMttPostflop,
  takeMttSolverAction,
  type MttSolverRequest,
  type MttSolverStep,
  type MttSolverEvent,
  type MttSolverDecision,
} from '@/lib/mttSolverClient'
import { hasCompleteSolverEvs, resolvePricedPostflopChoice as resolvePostflopChoice, PRIMARY_POSTFLOP_ACTIONS, type PrimaryPostflopAction } from '@/lib/postflopActionChoices'
import { buildSidePots, callAmount, settleSidePotsAtShowdown } from '@/lib/postflopBetting'
import { chooseFallbackBotAction, fallbackBoard, playFallbackPostflop, type FallbackPostflopHand } from '@/lib/mttPostflopFallback'
import { assertCompleteEvCoverage, continuationAction } from '@/lib/continuationEv'
import { playUnifiedPostflopAction, transitionPreflopToPostflop, unifiedLegalActions, type UnifiedHandState } from '@/lib/unifiedHandEngine'
import { modelMoves, modelPostflopHistory, movesFromSolverLine, priceModelPostflop, replayModelMoves, type ModelMove, type PostflopPrice } from '@/lib/modelPostflop'
import { assessActionEv, assessModelEv, assessStrategyFrequency, evHistoryFields, type EvHistoryFields } from '@/lib/strategyAssessment'
import { loadPreflopEquityTable, type PreflopEquityTable, type MttTerminalEv } from '@/lib/mttPreflopEv'
import { resolvePricedPreflopEv } from '@/lib/mttPreflopEvGate'
import { currentPreflopPrice, runPreflopModelEv, type PricedPreflopNode } from '@/lib/preflopModelWorkerClient'
import type { PreflopModelResult } from '@/lib/preflopModelEv'
import { botDelayMs, readBotSpeed, saveBotSpeed, type BotSpeed } from '@/lib/botPacing'
import { mergePersonalEvents, personalDecisionFromAction, personalEventsFromHands, readPersonalStore, selectPersonalTip, writePersonalStore, type PersonalCoachStore } from '@/lib/personalCoach'
import { evReadyPreflopSituations, loadPreflopTrainingPack, type PreflopTrainingPack } from '@/lib/preflopTrainingLibrary'
import { classifyPreflopErrors, type PreflopTrainingSituation } from '@/lib/preflopTraining'
import { matchesTrainingEvent, prioritizeForTrainingEvent } from '@/lib/preflopDifficulty'
import { planImproved, recordAdaptiveEvent, unseenCorrectiveSituationIds, type AdaptivePreflopProgress, type AdaptivePreflopPlan } from '@/lib/adaptivePreflop'
import { dealPreflopTrainingSituation, filterUnseenTrainingSituations, nextTrainingPackIndex, trainingCandidateCount } from '@/lib/preflopTrainingDeal'
import { createOpponentPool, observeOpponent, opponentEffectiveSample, opponentNote, opponentStorageKey, resetOpponentMemory, type OpponentProfile } from '@/lib/intelligentOpponents'
import { adaptPreflopRange, adaptiveRangeExplanation, type AdaptiveRangeMode } from '@/lib/adaptiveRanges'
import { bossIdForTrainingMode, bossOpponents } from '@/lib/bossOpponents'
import { modeStackOverrides, trainingModeRules } from '@/lib/trainingModes'
import { postflopRangeWeights } from '@/lib/postflopRangeData'
import { readTrainingEventProgress, trainingEvents, trainingWeekKey } from '@/lib/trainingEvents'
import { XpGain } from './XpGain'

const STACKS: Stack[] = [5, 10, 20, 40, 100]

interface Verdict {
  ev?: MttTerminalEv | PreflopModelResult
  decision: MttDecision
  action: Action
  grade: Grade | null
}

type SolverStatus = 'checking' | 'loading' | 'bot' | 'hero' | 'verdict' | 'fallback-verdict' | 'advancing' | 'complete' | 'unsupported'

interface SolverActionRecord extends EvHistoryFields {
  personal_coach_event_id?: string
  action_kind?: string
  best_action_kind?: string
  approximate?: boolean
  street: string
  title: string
  selected: string
  expected: string
  grade: Grade | null
  probabilities: number[]
  options: string[]
  strategy_frequency?: number
}

interface SolverVerdict {
  selected: number
  grade: Grade | null
  tier: SeaRating | null
  actualAction?: SolverActionOverride
  approximate?: boolean
}

interface SolverSession {
  status: SolverStatus
  spot?: MttSolverHand
  play?: SolverPlay
  decision?: SolverDecision
  verdict?: SolverVerdict
  actions: SolverActionRecord[]
  message?: string
  moves?: ModelMove[]
  switchToModel?: boolean
  pendingStaticMove?: ModelMove
  scripted?: { events: MttSolverEvent[]; nextIndex: number; heroPlayer: 0 | 1 }
  fallback?: FallbackPostflopHand
  dynamic?: {
    request?: MttSolverRequest
    sessionId?: string
    flop: string[]
    bets: { ip: number; oop: number }
    pot: number
    stacks: [number, number]
    step?: MttSolverStep
    playback?: { events: MttSolverEvent[]; index: number; finalStep: MttSolverStep }
    board?: string[]
    currentStreet?: string
    lastBotAction?: { position: Position; label: string }
    selectedAction?: number
    selectedActionOverride?: SolverActionOverride
    heroPosition: Position
    villainPosition: Position
    heroIsOop: boolean
    winner?: Position | 'split'
  }
}


type SolverBets = { ip: number; oop: number }

function displayFallbackHand(dynamic: NonNullable<SolverSession['dynamic']>, fallback: FallbackPostflopHand, showdownWinner?: Position | 'split'): NonNullable<SolverSession['dynamic']> {
  const [oop, ip] = fallback.betting.seats
  return { ...dynamic, bets: { oop: oop.streetCommitted, ip: ip.streetCommitted },
    stacks: [oop.stack, ip.stack], pot: fallback.betting.pot,
    board: fallback.terminal === 'showdown' ? fallback.board : fallbackBoard(fallback),
    currentStreet: fallback.terminal === 'showdown' ? 'river' : fallback.betting.street,
    step: { events: [], decision: null, terminal: fallback.terminal === 'showdown'
      ? { kind: 'showdown', pot: fallback.betting.pot }
      : fallback.terminal ? { kind: 'fold', folder: fallback.terminal === 'hero-fold' ? fallback.heroPlayer : fallback.heroPlayer === 0 ? 1 : 0, pot: fallback.betting.pot } : null },
    winner: fallback.terminal === 'hero-fold' ? dynamic.villainPosition
      : fallback.terminal === 'villain-fold' ? dynamic.heroPosition
        : fallback.terminal === 'showdown' ? showdownWinner : undefined,
  }
}

function applySolverActionToBets(
  bets: SolverBets,
  player: 0 | 1,
  action: { kind: string; amount_to: number | null },
  stacks?: readonly [number, number],
): SolverBets {
  const side = player === 0 ? 'oop' : 'ip'
  const other = side === 'ip' ? 'oop' : 'ip'
  if (action.kind === 'fold' || action.kind === 'check') return bets
  const stack = stacks?.[player]
  const amount = action.kind === 'call'
    ? Math.min(Math.max(bets[side], bets[other]), bets[side] + (stack ?? Number.POSITIVE_INFINITY))
    : action.kind === 'allin'
      ? bets[side] + (stack ?? 0)
      : action.amount_to
  if (amount === null || amount === undefined) return bets
  return { ...bets, [side]: Math.max(bets[side], amount) }
}

function applyActualSolverEvents(
  initial: { bets: SolverBets; pot: number; stacks: [number, number] },
  events: readonly MttSolverEvent[],
  selectedBranch?: { player: 0 | 1; index: number },
) {
  let { bets, pot, stacks } = initial
  let skip = selectedBranch
  for (const event of events) {
    if (event.type === 'deal') { bets = { ip: 0, oop: 0 }; skip = undefined; continue }
    if (event.type !== 'decision') continue
    if (skip && event.player === skip.player && event.selected === skip.index) { skip = undefined; continue }
    const action = event.actions[event.selected]
    if (!action || action.kind === 'fold' || action.kind === 'check') continue
    const side = event.player === 0 ? 'oop' : 'ip'
    const other = side === 'ip' ? 'oop' : 'ip'
    const due = Math.max(0, bets[other] - bets[side])
    const target = action.kind === 'call'
      ? bets[side] + Math.min(due, stacks[event.player])
      : action.kind === 'allin'
        ? bets[side] + stacks[event.player]
        : Math.min(action.amount_to ?? bets[side], bets[side] + stacks[event.player])
    const added = Math.max(0, target - bets[side])
    bets = { ...bets, [side]: Math.max(bets[side], target) }
    stacks = [...stacks] as [number, number]
    stacks[event.player] = Math.max(0, stacks[event.player] - added)
    pot += added
  }
  return { bets, pot, stacks }
}

function remainingSolverEvents(events: readonly MttSolverEvent[], selectedBranch?: { player: 0 | 1; index: number }): MttSolverEvent[] {
  if (!selectedBranch) return [...events]
  let skipped = false
  return events.filter((event) => {
    if (!skipped && event.type === 'decision' && event.player === selectedBranch.player && event.selected === selectedBranch.index) {
      skipped = true
      return false
    }
    return true
  })
}

function receiveDynamicSolverStep(current: SolverSession, step: MttSolverStep, speed: BotSpeed, selectedBranch?: { player: 0 | 1; index: number }): SolverSession {
  if (!current.dynamic) return current
  const events = remainingSolverEvents(step.events, selectedBranch)
  if (speed !== 'skip' && events.some((event) => event.type === 'decision')) {
    return { ...current, status: 'bot', dynamic: { ...current.dynamic, playback: { events, index: 0, finalStep: step },
      step: { events: [], decision: null, terminal: null }, selectedAction: undefined, selectedActionOverride: undefined } }
  }
  const ledger = applyActualSolverEvents({ bets: current.dynamic.bets, pot: current.dynamic.pot, stacks: current.dynamic.stacks }, events)
  const moves = appendModelMoves(current, events)
  return { ...current, status: dynamicSolverStatus(step, current.dynamic.heroIsOop, ledger.stacks),
    moves,
    dynamic: { ...current.dynamic, ...ledger, step, playback: undefined,
      board: step.decision?.board ?? [...events].reverse().find((event) => event.type === 'deal' || event.type === 'decision')?.board ?? current.dynamic.board,
      currentStreet: step.decision?.street ?? [...events].reverse().find((event) => event.type === 'deal' || event.type === 'decision')?.street ?? current.dynamic.currentStreet,
      selectedAction: undefined, selectedActionOverride: undefined } }
}

function appendModelMoves(session: SolverSession, events: readonly MttSolverEvent[]): ModelMove[] {
  const dynamic = session.dynamic
  if (!dynamic) return session.moves ?? []
  const { heroIsOop, heroPosition, villainPosition } = dynamic
  return [...(session.moves ?? []), ...modelMoves(events, heroIsOop ? heroPosition : villainPosition, heroIsOop ? villainPosition : heroPosition)]
}

function previewSolverAction(bets: SolverBets, decision: MttSolverDecision, selected: number, override?: SolverActionOverride) {
  const action = decision.actions[selected]
  if (!action) return { bets, added: 0 }
  const player = decision.player
  const side = player === 0 ? 'oop' : 'ip'
  const addedBets = override?.amountTo !== undefined
    ? { ...bets, [side]: Math.max(bets[side], override.amountTo) }
    : applySolverActionToBets(bets, player, action, decision.stacks)
  return { bets: addedBets, added: Math.max(0, addedBets[side] - bets[side]) }
}

function previewSolverPlayAction(bets: SolverBets, decision: SolverDecision, selected: number, override?: SolverActionOverride) {
  const action = decision.node.actions[selected]
  if (!action) return { bets, added: 0 }
  const side = solverNodePlayer(decision.node)
  const other = side === 'ip' ? 'oop' : 'ip'
  const kind = action.kind.toLowerCase()
  const amount = override?.amountTo ?? (kind === 'fold' || kind === 'check'
    ? bets[side]
    : kind === 'call'
      ? Math.max(bets[side], bets[other])
      : action.amount ?? bets[side])
  const nextBets = { ...bets, [side]: Math.max(bets[side], amount) }
  return { bets: nextBets, added: Math.max(0, nextBets[side] - bets[side]) }
}

function dynamicActionLabel(action: { kind: string; amount_to: number | null }, t: (key: string, params?: Record<string, string | number>) => string): string {
  switch (action.kind) {
    case 'fold': return t('Fold')
    case 'check': return t('Check')
    case 'call': return t('Call')
    case 'bet': return t('Bet to {{amount}} BB', { amount: (action.amount_to ?? 0).toFixed(1) })
    case 'raise': return t('Raise to {{amount}} BB', { amount: (action.amount_to ?? 0).toFixed(1) })
    case 'allin': return t('All-in')
    default: return action.kind
  }
}

function primaryActionLabel(
  choice: PrimaryPostflopAction,
  actions: readonly { kind: string }[],
  t: (key: string, params?: Record<string, string | number>) => string,
  callDue = 0,
): string {
  if (choice === 'fold') return t('Fold')
  if (choice === 'check-call') return callDue <= 0 && actions.some((action) => action.kind.toLowerCase() === 'check')
    ? t('Check') : t('Call {{amount}}bb', { amount: Number(callDue.toFixed(1)) })
  if (actions.some((action) => action.kind.toLowerCase() === 'bet')) return t('Bet')
  if (actions.some((action) => action.kind.toLowerCase() === 'raise')) return t('Raise')
  return `${t('Bet')} / ${t('Raise')}`
}

function decisionGridClass(count: number): string {
  return count === 5 ? 'actions--five' : count === 4 ? 'actions--four' : `actions--row actions--count-${count}`
}

function dynamicSolverStatus(step: MttSolverStep, heroIsOop: boolean, stacks?: readonly [number, number]): SolverStatus {
  if (!step.decision) return step.terminal ? 'complete' : 'unsupported'
  const heroPlayer: 0 | 1 = heroIsOop ? 0 : 1
  if (step.decision.player === heroPlayer && stacks && stacks[heroPlayer] <= 1e-9) return 'bot'
  return step.decision.player === heroPlayer ? 'hero' : 'bot'
}

function hasPlayableSolverPrice(session: SolverSession, hand: MttHandState): boolean {
  const dynamic = session.dynamic
  const live = dynamic?.step?.decision
  const saved = session.decision
  const play = session.play
  if (live && dynamic) {
    return PRIMARY_POSTFLOP_ACTIONS.some(choice => resolvePostflopChoice({
      actions: live.actions, frequencies: live.frequencies, evs: live.action_evs, choice,
      street: live.street as 'flop' | 'turn' | 'river', pot: live.pot,
      bets: [dynamic.bets.oop, dynamic.bets.ip], stacks: live.stacks, heroPlayer: live.player,
    }).index !== null)
  }
  if (saved && play) {
    const remaining = (position: Position, used: number) =>
      Math.max(0, (hand.seats.find(seat => seat.position === position)?.remainingStack ?? 0) - used)
    return PRIMARY_POSTFLOP_ACTIONS.some(choice => resolvePostflopChoice({
      actions: saved.node.actions, frequencies: saved.probabilities.map(value => value / 100),
      evs: saved.action_evs, choice, street: play.street, pot: play.pot,
      bets: [play.bets.oop, play.bets.ip],
      stacks: [remaining('BB', play.invested.oop), remaining('BTN', play.invested.ip)],
      heroPlayer: hand.hero === 'BB' ? 0 : 1,
    }).index !== null)
  }
  return false
}

function sampleMttSolverAction(frequencies: readonly number[]): number {
  const total = frequencies.reduce((sum, frequency) => sum + Math.max(0, frequency), 0)
  if (total <= 0) return 0
  let roll = Math.random() * total
  for (let index = 0; index < frequencies.length; index++) {
    roll -= Math.max(0, frequencies[index])
    if (roll <= 0) return index
  }
  return Math.max(0, frequencies.length - 1)
}

function displayCard(text: string): Card {
  return {
    rank: text[0] as Card['rank'],
    suit: text[1] as Card['suit'],
  }
}

export type TrainingMode = 'academy' | 'career' | 'duel' | 'rush' | 'exam'

export function MttTrainer({ mode = 'career' }: { mode?: TrainingMode } = {}) {
  const { t, language } = useLanguage()
  const searchParams = useSearchParams()
  const replayHandId = searchParams.get('replayHand')
  const coachStrategyMessage = (tier: SeaRating | null, action: string, frequency: number, preferred: string, preferredFrequency: number, approximate = false, street = '') => {
    if (approximate) return t('The available strategy uses a nearby bet size. Your actual size changes the price to call, so compare its purpose rather than treating the displayed frequency as an exact score.')
    if (!tier) return t('coach.noev.specific', { action, preferred: preferred || t('another legal line'), street: street || t('this decision') })
    const key = preferredFrequency > frequency + 0.05 ? `coach.${tier}.alternative` : `coach.${tier}`
    return t(key, { action, frequency: frequency.toFixed(1), preferred, preferredFrequency: preferredFrequency.toFixed(1) })
  }
  const coachEvMessage = (action: string, bestAction: string, loss: number, pot: number) => {
    const share = loss / Math.max(pot, 0.01)
    const key = share <= 0.05 ? 'coach.ev.good' : share <= 0.15 ? 'coach.ev.close' : 'coach.ev.leak'
    return t(key, { action, bestAction, loss: loss.toFixed(2) })
  }
  // Modes share the same legal engine but start from distinct tournament
  // constraints.  The stack profile is deliberately passed into the engine
  // (rather than only changing labels) so every mode produces a different
  // decision environment while preserving the supported 6/8-player seats.
  const modeRules = trainingModeRules(mode)
  const [players, setPlayers] = useState<PlayerCount>(modeRules.players)
  const [rangeType, setRangeType] = useState<MttRangeType>('gto')
  const [seat, setSeat] = useState<Position | 'random'>('random')
  const [ranges, setRanges] = useState<MttRangeSets>({})
  const [loadedRangeType, setLoadedRangeType] = useState<MttRangeType | null>(null)
  const [loading, setLoading] = useState(true)
  const [showWelcome, setShowWelcome] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hand, setHand] = useState<MttHandState | null>(null)
  const [handAnimationId, setHandAnimationId] = useState(0)
  const [verdict, setVerdict] = useState<Verdict | null>(null)
  const [sessionXp, setSessionXp] = useState(0)
  const [completedTournamentCount, setCompletedTournamentCount] = useState(0)
  const [eventProgress, setEventProgress] = useState(0)
  const [equityTable, setEquityTable] = useState<PreflopEquityTable | null>(null)
  const [pricedModelNode, setPricedModelNode] = useState<PricedPreflopNode | null>(null)
  const [preflopModelLoading, setPreflopModelLoading] = useState(false)
  const [preflopPack, setPreflopPack] = useState<PreflopTrainingPack | null>(null)
  const [preflopPackState, setPreflopPackState] = useState<'loading' | 'ready' | 'unavailable'>('loading')
  const [preflopEvIndex, setPreflopEvIndex] = useState<MttFullHandPreflopEvIndex | null>(null)
  const [preflopSituation, setPreflopSituation] = useState<PreflopTrainingSituation | null>(null)
  const [adaptivePlan, setAdaptivePlan] = useState<AdaptivePreflopPlan | null>(null)
  const [adaptiveOutcome, setAdaptiveOutcome] = useState<'improved' | 'needs-more' | null>(null)
  const [opponents, setOpponents] = useState<OpponentProfile[]>(() => createOpponentPool())
  const [selectedOpponentPosition, setSelectedOpponentPosition] = useState<Position | null>(null)
  const [adaptiveRangeMode, setAdaptiveRangeMode] = useState<AdaptiveRangeMode>('base')
  const adaptiveProgressRef = useRef<AdaptivePreflopProgress>({ events: [], completedPlans: [] })
  const adaptivePracticeEventsRef = useRef<AdaptivePreflopProgress['events']>([])
  useEffect(() => {
    let cancelled = false
    loadPreflopEquityTable().then((table) => { if (!cancelled) setEquityTable(table) }).catch(() => { /* EV remains unavailable. */ })
    return () => { cancelled = true }
  }, [])
  useEffect(() => {
    try {
      setShowWelcome(window.localStorage.getItem('sharky-onboarding-v1') !== '1')
      setSessionXp(readStoredXp(window.localStorage))
      setSoundEnabled(window.localStorage.getItem('sharky-sound-enabled-v1') !== '0')
      const storedTournaments = Number(window.localStorage.getItem('sharky-completed-tournaments-v1') ?? 0)
      if (Number.isSafeInteger(storedTournaments) && storedTournaments >= 0) setCompletedTournamentCount(storedTournaments)
    } catch { /* XP animation still works for this session. */ }
  }, [])
  useEffect(() => {
    let cancelled = false
    loadPreflopTrainingPack().then((pack) => { if (!cancelled) { setPreflopPack(pack); setPreflopPackState('ready') } }).catch(() => { if (!cancelled) setPreflopPackState('unavailable') })
    return () => { cancelled = true }
  }, [])
  useEffect(() => {
    let cancelled = false
    loadMttFullHandPreflopEvIndex().then((index) => { if (!cancelled) setPreflopEvIndex(index) }).catch(() => { if (!cancelled) setPreflopEvIndex(null) })
    return () => { cancelled = true }
  }, [])
  const [solverSession, setSolverSession] = useState<SolverSession | null>(null)
  const [modelHand, setModelHand] = useState<UnifiedHandState | null>(null)
  const [modelRecords, setModelRecords] = useState<SolverActionRecord[]>([])
  const [modelPrice, setModelPrice] = useState<{ hand: UnifiedHandState; terms: PostflopPrice } | null>(null)
  const [modelReview, setModelReview] = useState<{ terms: PostflopPrice; selected: number; street: string } | null>(null)
  const [modelFailure, setModelFailure] = useState(false)
  const [modelRetry, setModelRetry] = useState(0)
  const [preservedRunout, setPreservedRunout] = useState<readonly string[] | null>(null)
  const multiwayPostflop = modelHand?.postflop
  const [postflopChartWeights, setPostflopChartWeights] = useState<Map<string, import('@/lib/range').ActionWeights> | null>(null)
  const [fullHandScript, setFullHandScript] = useState<MttFullHandScript | null>(null)
  const [tournamentSelection, setTournamentSelection] = useState<TournamentSelection | null>(null)
  const [completedTournament, setCompletedTournament] = useState<{ selection: TournamentSelection; progress: TournamentProgress } | null>(null)
  const [personalAdvice, setPersonalAdvice] = useState<string | null>(null)
  const [aiCoachAnswer, setAiCoachAnswer] = useState<string | null>(null)
  const personalStoreRef = useRef<PersonalCoachStore>({ events: [], total: 0 })
  const personalUserRef = useRef('local')
  const personalHandIdRef = useRef('')
  const [scriptPreflopIndex, setScriptPreflopIndex] = useState(0)
  const [preflopReplay, setPreflopReplay] = useState<{ actions: MttActionRecord[]; index: number; initial?: boolean; target?: MttHandState } | null>(null)
  const [botSpeed, setBotSpeed] = useState<BotSpeed>('normal')
  const [soundEnabled, setSoundEnabled] = useState(true)
  const botSpeedRef = useRef<BotSpeed>('normal')
  const dealGenerationRef = useRef(0)
  // PlayPage keeps MttTrainer mounted while the user switches modes. Reset
  // the active hand and force a fresh deal so the new mode's constraints are
  // applied immediately instead of only on a full page reload.
  useEffect(() => {
    dealGenerationRef.current += 1
    setPlayers(modeRules.players)
    setHand(null)
    setVerdict(null)
    setSolverSession(null)
    setFullHandScript(null)
    setTournamentSelection(null)
    setPreflopSituation(null)
    setPreflopReplay(null)
    setModelHand(null)
    setModelRecords([])
    setModelReview(null)
    setModelFailure(false)
    setPreservedRunout(null)
    initialDealKeyRef.current = null
  }, [mode])
  useEffect(() => {
    // Invalidate a deal started with the previous table size before the
    // post-update deal effect runs.
    dealGenerationRef.current += 1
    initialDealKeyRef.current = null
  }, [players])
  useEffect(() => { try { setBotSpeed(readBotSpeed(window.localStorage)) } catch { /* Keep normal speed. */ } }, [])
  useEffect(() => { try { window.localStorage.removeItem('sharky-mtt-opponent-notes-v1') } catch { /* Training works without browser storage. */ } }, [])
  useEffect(() => { botSpeedRef.current = botSpeed }, [botSpeed])
  useEffect(() => {
    const active = trainingEvents().find((event) => event.id === modeRules.eventId)
      ?? trainingEvents().find((event) => event.active)
    if (!active) return
    try { setEventProgress(readTrainingEventProgress(window.localStorage, active.id, new Date(), active.target)) } catch { /* Continue without persistence. */ }
  }, [mode])
  const [botRunning, setBotRunning] = useState(false)
  const savedHandRef = useRef<MttHandState | null>(null)
  const fullHandActionsRef = useRef<MttActionRecord[]>([])
  const preflopPackLastIdRef = useRef<string | null>(null)
  const preflopPackDealtRef = useRef<Set<string>>(new Set())
  const observedPersonalActionRef = useRef<string | null>(null)
  const aiCoachRequestRef = useRef<string | null>(null)
  useEffect(() => {
    const telegram = (window as Window & { Telegram?: { WebApp?: { initData?: string; initDataUnsafe?: { user?: { id?: number } } } } }).Telegram?.WebApp
    const userId = telegram?.initData && telegram.initDataUnsafe?.user?.id ? String(telegram.initDataUnsafe.user.id) : 'local'
    personalUserRef.current = userId
    try {
      const cursorKey = `sharky-preflop-pack-cursor-v2:${userId}`
      const lastKey = `sharky-preflop-pack-last-v2:${userId}`
      const storedCursor = Number(window.localStorage.getItem(cursorKey))
      preflopPackCursorRef.current = Number.isSafeInteger(storedCursor) && storedCursor >= 0 ? storedCursor : Math.floor(Math.random() * 10_000)
      preflopPackLastIdRef.current = window.localStorage.getItem(lastKey)
      const dealtRaw = window.localStorage.getItem(`sharky-preflop-pack-dealt-v1:${userId}`)
      if (dealtRaw) {
        const parsed = JSON.parse(dealtRaw)
        if (Array.isArray(parsed)) preflopPackDealtRef.current = new Set(parsed.filter((id): id is string => typeof id === 'string'))
      }
    } catch { preflopPackCursorRef.current = Math.floor(Math.random() * 10_000) }
    try { personalStoreRef.current = readPersonalStore(window.localStorage, userId) } catch { /* Training works without browser storage. */ }
    try {
      const raw = window.localStorage.getItem(`sharky-adaptive-preflop-v1:${userId}`)
      if (raw) {
        const restored = JSON.parse(raw) as AdaptivePreflopProgress
        adaptiveProgressRef.current = restored
        if (restored.plan) setAdaptivePlan(restored.plan)
      }
    } catch { /* Adaptive progress starts empty if storage is unavailable. */ }
    try { const raw = window.localStorage.getItem(opponentStorageKey(userId)); if (raw) setOpponents(JSON.parse(raw) as OpponentProfile[]) } catch { /* Keep stable defaults. */ }
    if (!telegram?.initData) return
    let cancelled = false
    fetch('/api/history?coach=1', { headers: { 'X-Telegram-Init-Data': telegram.initData } })
      .then(async (response) => response.ok ? response.json() : null)
      .then((data) => {
        if (cancelled || !Array.isArray(data?.hands)) return
        const events = mergePersonalEvents(personalStoreRef.current.events, personalEventsFromHands(data.hands))
        personalStoreRef.current = { ...personalStoreRef.current, events, total: Math.max(personalStoreRef.current.total, events.length) }
        writePersonalStore(window.localStorage, userId, personalStoreRef.current)
      }).catch(() => { /* Local observations remain available. */ })
    return () => { cancelled = true }
  }, [])
  const observedActionRef = useRef<string | null>(null)
  useEffect(() => {
    const record = hand?.actionHistory.at(-1)
    if (!hand || !record || record.position === hand.hero || observedActionRef.current === `${personalHandIdRef.current}:${hand.actionHistory.length}`) return
    observedActionRef.current = `${personalHandIdRef.current}:${hand.actionHistory.length}`
    setOpponents((current) => {
      const index = hand.seats.findIndex((seat) => seat.position === record.position)
      if (index < 0) return current
      const profile = current[index % current.length]
      const next = current.map((item) => item.id === profile.id ? observeOpponent(item, { opponentId: item.id, userId: personalUserRef.current, tournamentKey: activeTournamentKeyRef.current ?? 'training', position: record.position, action: record.action, scenario: record.scenario, opportunity: true, source: preflopSituation ? 'training' : 'natural', at: Date.now() }) : item)
      try { window.localStorage.setItem(opponentStorageKey(personalUserRef.current), JSON.stringify(next)) } catch { /* Continue in memory. */ }
      return next
    })
  }, [hand, preflopSituation])
  useEffect(() => {
    if (!completedTournament) return
    setOpponents((current) => current.map(resetOpponentMemory))
  }, [completedTournament])
  const tournamentCursorRef = useRef(new Map<string, number>())
  const activeTournamentKeyRef = useRef<string | null>(null)
  const advancingHandRef = useRef(false)
  const dynamicSolvePromisesRef = useRef(new WeakMap<object, ReturnType<typeof solveMttPostflop>>())
  const activeDynamicSolvesRef = useRef(new Set<object>())

  // Static exported postflop nodes contain the complete combo strategy. Keep
  // that exact node available for a RangeGrid; dynamic Rust sessions expose
  // only the dealt combo and therefore must not be expanded into a fake chart.
  useEffect(() => {
    const line = solverSession?.play?.line
    if (!line || solverSession?.dynamic) { setPostflopChartWeights(null); return }
    let cancelled = false
    void getMttSolverNode(line).then((node) => {
      if (!cancelled) setPostflopChartWeights(node ? postflopRangeWeights(node) : null)
    }).catch(() => { if (!cancelled) setPostflopChartWeights(null) })
    return () => { cancelled = true }
  }, [solverSession?.play?.line, solverSession?.dynamic])

  const setup: MttHandSetup = useMemo(() => ({
    players,
    rangeType,
    stacks: modeStackOverrides(mode, players),
    seat: seat === 'random' ? undefined : seat,
    // The live table may continue legal multiway preflop branches.  Solver
    // and batch generators keep their default heads-up-only safety gate.
    allowMultiway: true,
    opponents: Object.fromEntries(positionsFor(players).filter((position) => position !== (seat === 'random' ? undefined : seat)).map((position, index) => {
      const profile = opponents[index % opponents.length]
      const bossId = bossIdForTrainingMode(mode)
      const unlocked = bossOpponents(sessionXp, completedTournamentCount).find((boss) => boss.id === bossId)?.unlocked ?? false
      return [position, index === 0 && unlocked ? { ...profile, bossId } : profile]
    })),
  }), [players, rangeType, seat, opponents, mode, sessionXp, completedTournamentCount])

  useEffect(() => {
    let cancelled = false

    setLoading(true)
    setLoadedRangeType(null)
    setError(null)
    setRanges({})

    Promise.all(
      STACKS.map(async (stack) => ({
        stack,
        entries: await loadMttRanges(stack, rangeType),
      })),
    )
      .then((loaded) => {
        if (cancelled) return
        const result: MttRangeSets = {}
        for (const item of loaded) result[item.stack] = item.entries
        setRanges(result)
        setLoadedRangeType(rangeType)
        setLoading(false)
      })
      .catch((err: Error) => {
        if (cancelled) return
        setError(replayHandId ? (language === 'en' ? 'Could not replay this saved hand.' : 'Не вдалося відтворити цю збережену роздачу.') : err.message)
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [rangeType, replayHandId, language])

  const deal = useCallback(async (advance = false) => {
    if (STACKS.some((stack) => !ranges[stack])) return
    const generation = dealGenerationRef.current
    const stillCurrent = () => generation === dealGenerationRef.current

    try {
      personalHandIdRef.current = crypto.randomUUID()
      setHand(null)
      setVerdict(null)
      setBotRunning(false)
      setSolverSession(null)
      setPersonalAdvice(null)
      setAiCoachAnswer(null)
      setSelectedOpponentPosition(null)
      setModelHand(null)
      setModelRecords([])
      setModelReview(null)
      setModelPrice(null)
      setModelFailure(false)
      setPreservedRunout(null)
      setPreflopSituation(null)
      preflopPackBoundHandRef.current = null
      setFullHandScript(null)
      setScriptPreflopIndex(0)
      setPreflopReplay(null)
      if (replayHandId && !advance) {
        try {
          const script = await loadMttFullHand(replayHandId)
          if (!stillCurrent()) return
          setTournamentSelection(null)
          setFullHandScript(script)
          fullHandActionsRef.current = []
          setHandAnimationId((id) => id + 1)
          const firstState = script.preflop.decisions[0]?.state ?? script.preflop.completed
          const initialActions = firstState.actionHistory.filter((item) => item.position !== firstState.hero)
          if (initialActions.length && botSpeedRef.current !== 'skip') {
            setHand(rewindMttHandBeforeRecordedActions(firstState))
            setPreflopReplay({ actions: initialActions, index: 0, initial: true, target: firstState })
          } else setHand(firstState)
          setVerdict(null)
          setSolverSession(null)
          setError(null)
          savedHandRef.current = null
          return
        } catch {
          setError(t('Could not replay this saved hand.'))
          return
        }
      }
      // The 10k training catalogue currently contains chart-only rows. When
      // no row has verified EV yet, deal the separately indexed exact
      // terminal Full Hand nodes instead of presenting an unpriced decision.
      // Each node is persisted per user so a reload cannot repeat a completed
      // mathematical spot.
      const compatibleExactIndex = preflopEvIndex
        ? { ...preflopEvIndex, nodes: preflopEvIndex.nodes.filter((node) => node.players === players && (seat === 'random' || node.hero === seat)) }
        : null
      if (mode === 'academy' && (!preflopPack || evReadyPreflopSituations(preflopPack).length === 0) && compatibleExactIndex?.nodes.length) {
        let consumed = new Set<string>()
        try {
          const raw = window.localStorage.getItem(`sharky-full-hand-ev-dealt-v1:${personalUserRef.current}`)
          const parsed = raw ? JSON.parse(raw) : []
          if (Array.isArray(parsed)) consumed = new Set(parsed.filter((value): value is string => typeof value === 'string'))
        } catch { /* Continue with an in-memory archive cursor. */ }
        const skipped = new Set<string>()
        const start = Math.floor(Math.random() * Math.max(1, compatibleExactIndex.nodes.length))
        for (let offset = 0; offset < compatibleExactIndex.nodes.length; offset += 1) {
          const node = pickUnseenMttFullHandPreflopEvNode(compatibleExactIndex, new Set([...consumed, ...skipped]), start + offset)
          if (!node) break
          const nodeKey = `${node.handId}:${node.decisionIndex}`
          try {
            const script = await loadMttFullHand(node.handId)
            const exact = script.preflop.decisions[node.decisionIndex]
            if (!exact?.ev || exact.ev.source !== 'terminal-all-in-equity') { skipped.add(nodeKey); continue }
            if (!stillCurrent()) return
            consumed.add(nodeKey)
            try { window.localStorage.setItem(`sharky-full-hand-ev-dealt-v1:${personalUserRef.current}`, JSON.stringify([...consumed])) } catch { /* Keep the archive available in memory. */ }
            setTournamentSelection(null)
            setFullHandScript(script)
            fullHandActionsRef.current = []
            setScriptPreflopIndex(node.decisionIndex)
            setHandAnimationId((id) => id + 1)
            setHand(exact.state)
            setVerdict(null)
            setSolverSession(null)
            setError(null)
            savedHandRef.current = null
            return
          } catch { skipped.add(nodeKey) /* Skip a malformed archive node and try the next one. */ }
        }
        setError(language === 'en' ? 'All verified preflop EV spots have been completed.' : 'Усі перевірені префлоп-ситуації з EV вже пройдено.')
        return
      }
      if (mode === 'academy' && (!preflopPack || evReadyPreflopSituations(preflopPack).length === 0) && preflopEvIndex && !compatibleExactIndex?.nodes.length) {
        setError(language === 'en' ? 'No verified EV spot matches this table size and seat.' : 'Немає перевіреної EV-ситуації для цього столу та позиції.')
        return
      }
      // The verified 10k pack contains tournament spots for 6/8/9-max.
      // Duel must use the live heads-up engine instead of silently importing
      // a multiway spot whose positions and seat count cannot match BTN/BB.
      if (rangeType === 'gto' && preflopPack && mode !== 'duel') {
        const correctiveRequested = Boolean(adaptivePlan?.similarSituationIds.length)
        const plannedIds = adaptivePlan ? unseenCorrectiveSituationIds(adaptivePlan, preflopPack.situations, preflopPackDealtRef.current) : []
        const planned = plannedIds.length ? preflopPack.situations.filter((item) => plannedIds.includes(item.id)) : []
        if (correctiveRequested && planned.length === 0) {
          setError(t('The corrective training situation could not be dealt without changing its chart or cards.'))
          return
        }
        const eventId = modeRules.eventId ?? trainingEvents().find((event) => event.active)?.id
        const pool = planned.length ? planned : prioritizeForTrainingEvent(filterUnseenTrainingSituations(preflopPack.situations, preflopPackDealtRef.current), eventId)
        if (!planned.length && pool.length === 0) {
          setError(t('All available preflop situations have already been completed. Start a new training cycle to review them again.'))
          return
        }
        // Try a small deterministic window of pack entries. A single hard-to-deal
        // combination must not silently eject the user back to the old random catalog.
        // Sample a wider deterministic window so the large verified pack is
        // actually visible in play even when several entries are hard to deal
        // with the current range/seat combination. Corrective plans stay
        // strict: they must use their assigned situation only.
        // Corrective practice must not fail because the first assigned entry is
        // hard to deal for the current random card order. Try every assigned
        // situation (up to the plan size) before reporting that the plan cannot
        // be dealt; ordinary play keeps its bounded window for responsiveness.
        const candidates = trainingCandidateCount(planned.length, pool.length)
        for (let candidateIndex = 0; candidateIndex < candidates; candidateIndex++) {
          const cursor = preflopPackCursorRef.current++
          let selected = pool[nextTrainingPackIndex(cursor, pool.length, planned.length > 0)]
          if (selected && !planned.length && selected.id === preflopPackLastIdRef.current && pool.length > 1) {
            selected = pool[nextTrainingPackIndex(cursor + 1, pool.length, false)]
          }
          const training = selected ? dealPreflopTrainingSituation(selected, ranges, Math.random, planned.length ? 3000 : 120) : null
          if (!training) continue
          setTournamentSelection(null)
          setHandAnimationId((id) => id + 1)
          setHand(training.hand)
          setVerdict(null)
          setSolverSession(null)
          setError(null)
          savedHandRef.current = null
          preflopPackLastIdRef.current = selected.id
          // Corrective situations also come from the unseen set. Mark every
          // successfully dealt spot immediately so a reload or abandoned
          // corrective series cannot silently return the same strategic spot.
          preflopPackDealtRef.current.add(selected.id)
          try {
            window.localStorage.setItem(`sharky-preflop-pack-cursor-v2:${personalUserRef.current}`, String(preflopPackCursorRef.current))
            window.localStorage.setItem(`sharky-preflop-pack-last-v2:${personalUserRef.current}`, selected.id)
            window.localStorage.setItem(`sharky-preflop-pack-dealt-v1:${personalUserRef.current}`, JSON.stringify([...preflopPackDealtRef.current]))
          } catch { /* Training remains available without browser storage. */ }
          return
        }
        if (planned.length) {
          setError(t('The corrective training situation could not be dealt without changing its chart or cards.'))
          return
        }
      }
      if (rangeType === 'gto') {
        try {
          const catalog = await loadMttTournamentCatalog()
          if (!stillCurrent()) return
          const key = tournamentKey(players, seat)
          let stored = tournamentCursorRef.current.get(key) ?? 0
          let completedStored = false
          if (!tournamentCursorRef.current.has(key)) {
            try { stored = readTournamentCursor(window.localStorage, key) } catch { /* Continue in memory. */ }
            try { completedStored = window.localStorage.getItem(`sharky-mtt-completed-v1:${key}`) === String(stored) } catch { /* Continue in memory. */ }
          }
          const cursor = (advance && activeTournamentKeyRef.current === key) || completedStored
            ? nextTournamentCursor(catalog, key, stored)
            : stored
          // Each mode has a real training focus. Career follows the rotating event;
          // the other modes pin a compatible catalog slice instead of only changing
          // the label in the UI.
          const modeEvent = modeRules.eventId
          const activeEventId = modeEvent ?? trainingEvents().find((event) => event.active)?.id
          const selected = selectTournamentHand(catalog, players, seat, cursor, activeEventId)
          if (selected) {
            const script = await loadMttFullHand(selected.handId)
            if (!stillCurrent()) return
            tournamentCursorRef.current.set(key, selected.cursor)
            activeTournamentKeyRef.current = key
            try {
              window.localStorage.setItem(tournamentStorageKey(key), String(selected.cursor))
              window.localStorage.removeItem(`sharky-mtt-completed-v1:${key}`)
            } catch { /* Training still works without local storage. */ }
            setTournamentSelection(selected)
            setFullHandScript(script)
            fullHandActionsRef.current = []
            setHandAnimationId((id) => id + 1)
            const firstState = script.preflop.decisions[0]?.state ?? script.preflop.completed
            const initialActions = firstState.actionHistory.filter((item) => item.position !== firstState.hero)
            if (initialActions.length && botSpeedRef.current !== 'skip') {
              setHand(rewindMttHandBeforeRecordedActions(firstState))
              setPreflopReplay({ actions: initialActions, index: 0, initial: true, target: firstState })
            } else setHand(firstState)
            setVerdict(null)
            setSolverSession(null)
            setError(null)
            savedHandRef.current = null
            return
          }
          const catalogCount = tournamentHandCount(catalog, key, activeEventId)
          // Heads-up Duel intentionally has no exported 50-hand tournament
          // deck yet; it must fall through to the live engine rather than
          // presenting an incorrect "deck complete" error for count=0.
          if (catalogCount > 0 && cursor >= catalogCount) {
            setError(t('This training tournament deck is complete. Start a new tournament cycle to review these hands again.'))
            return
          }
        } catch {
          // Keep the existing saved-hand selection available if the optional tournament catalog cannot load.
        }
        try {
          const index = await loadMttFullHandIndex()
          if (!stillCurrent()) return
          const chosen = pickMttFullHand(index, {
            players,
            ...(seat === 'random' ? {} : { hero: seat }),
          })
          if (chosen) {
            const script = await loadMttFullHand(chosen.id)
            if (!stillCurrent()) return
            activeTournamentKeyRef.current = null
            setTournamentSelection(null)
            setFullHandScript(script)
            fullHandActionsRef.current = []
            setHandAnimationId((id) => id + 1)
            const firstState = script.preflop.decisions[0]?.state ?? script.preflop.completed
            const initialActions = firstState.actionHistory.filter((item) => item.position !== firstState.hero)
            if (initialActions.length && botSpeedRef.current !== 'skip') {
              setHand(rewindMttHandBeforeRecordedActions(firstState))
              setPreflopReplay({ actions: initialActions, index: 0, initial: true, target: firstState })
            } else setHand(firstState)
            setVerdict(null)
            setSolverSession(null)
            setError(null)
            savedHandRef.current = null
            return
          }
        } catch {
          // Keep the existing live MTT trainer available if no static pack has been generated yet.
        }
      }

      const result = generateInteractiveMttHand(setup, ranges)
      activeTournamentKeyRef.current = null
      setTournamentSelection(null)
      savedHandRef.current = null
      setSolverSession(null)
      setHandAnimationId((id) => id + 1)
      setHand(result.hand)
      setVerdict(null)
      setSolverSession(null)
      setError(null)
    } catch (err) {
      setHand(null)
      setError(err instanceof Error ? err.message : 'Could not generate a hand.')
    }
  }, [ranges, setup, rangeType, players, seat, preflopPack, preflopEvIndex, adaptivePlan, t, replayHandId, mode, language])

  const initialDealKeyRef = useRef<string | null>(null)

  useEffect(() => {
    if (!loading && loadedRangeType === rangeType && !error && Object.keys(ranges).length === 5) {
      const key = `${mode}:${players}:${rangeType}:${loadedRangeType}:${preflopPack ? 'pack' : 'catalog'}:${preflopEvIndex?.nodes.length ?? 0}:${Object.keys(ranges).sort().join(',')}`
      if (initialDealKeyRef.current === key) return
      initialDealKeyRef.current = key
      deal(false)
    }
  }, [loading, loadedRangeType, rangeType, error, ranges, preflopPack, preflopEvIndex, deal, mode, players])

  useEffect(() => {
    if (!botRunning || !hand || hand.ended) {
      if (botRunning && hand?.ended) setBotRunning(false)
      return
    }

    const actor = hand.toAct === null ? null : hand.seats[hand.toAct]

    if (!actor || actor.position === hand.hero) {
      setBotRunning(false)
      return
    }

    const timer = window.setTimeout(() => {
      setHand((current) => {
        if (!current || current.ended) return current
        return playMttBotAction(current, setup, ranges)
      })
    }, botDelayMs(botSpeed))

    return () => window.clearTimeout(timer)
  }, [botRunning, hand, botSpeed, setup, ranges])

  const awaitingPostflop = !!hand?.ended && !hand.unsupportedReason &&
    (hand.endReason === 'preflop-complete' || hand.endReason === 'all-in') &&
    hand.seats.filter(seat => !seat.folded).length >= 2

  useEffect(() => {
    if (!hand || !awaitingPostflop || modelHand || verdict) return
    const dynamic = solverSession?.dynamic
    const missingPrice = solverSession?.status === 'hero' && !hasPlayableSolverPrice(solverSession, hand)
    if (hand.validFlop && !preservedRunout && solverSession?.status !== 'unsupported' && !missingPrice) return
    const board = preservedRunout ?? fullHandScript?.board ?? solverSession?.play?.board ??
      dynamic?.board ?? dynamic?.step?.decision?.board ?? dynamic?.flop ?? []
    const moves = dynamic ? solverSession?.moves ?? [] : [
      ...movesFromSolverLine(solverSession?.play?.line ?? ''),
      ...(solverSession?.pendingStaticMove ? [solverSession.pendingStaticMove] : []),
    ]
    try {
      const transferred = replayModelMoves(
        transitionPreflopToPostflop(hand, setup.opponents ?? {}, Math.random, board), moves)
      setModelRecords(solverSession?.actions ?? [])
      setModelHand(transferred)
      setSolverSession(null)
    } catch (error) {
      console.error('Could not restore the live betting ledger', error)
      setModelFailure(true)
    }
  }, [hand, awaitingPostflop, modelHand, solverSession, fullHandScript, setup, verdict, modelRetry, preservedRunout])

  useEffect(() => {
    if (!modelHand || !multiwayPostflop || multiwayPostflop.terminal || modelReview ||
      multiwayPostflop.nextPlayer === modelHand.preflop.hero) return
    const timer = window.setTimeout(() => {
      const action = continuationAction(multiwayPostflop, modelHand.profiles, Math.random)
      setModelHand(current => current === modelHand ? playUnifiedPostflopAction(current, action) : current)
    }, botDelayMs(botSpeed))
    return () => window.clearTimeout(timer)
  }, [modelHand, multiwayPostflop, modelReview, botSpeed])

  useEffect(() => {
    if (!modelHand || !multiwayPostflop || multiwayPostflop.terminal || modelReview ||
      multiwayPostflop.nextPlayer !== modelHand.preflop.hero) return
    const controller = new AbortController()
    setModelFailure(false)
    const seed = Math.floor(Math.random() * 2 ** 32)
    void priceModelPostflop(modelHand, 1024, seed, controller.signal)
      .then(terms => assertCompleteEvCoverage<PostflopPrice[number]>(unifiedLegalActions(modelHand), terms))
      .then(terms => { if (!controller.signal.aborted) setModelPrice({ hand: modelHand, terms }) })
      .catch(() => { if (!controller.signal.aborted) setModelFailure(true) })
    return () => controller.abort()
  }, [modelHand, multiwayPostflop, modelReview, modelRetry])

  // A completed heads-up MTT preflop hand may continue through the one
  // postflop spot currently present in the Rust export.
  useEffect(() => {
    if (!hand?.ended || !hand.validFlop || solverSession || fullHandScript || modelHand || preservedRunout) return
    setSolverSession({ status: 'checking', actions: [] })
  }, [hand, solverSession, fullHandScript, modelHand, preservedRunout])

  useEffect(() => {
    if (solverSession?.status !== 'checking' || !hand) return

    const spot = prepareMttSolverHand(hand, setup)

    if (!spot) {
      const flop = dealMttPostflopFlop(hand)
      const request = flop && buildMttSolverRequest(hand, setup, ranges, flop, Date.now())
      const active = hand.seats.filter((seat) => seat.enteredPot && !seat.folded)
      const villain = active.find((seat) => seat.position !== hand.hero)
      if (!request || !flop || !villain) {
        setSolverSession({
          status: 'unsupported',
          actions: [],
          message: t('This hand is not a heads-up postflop spot with MTT ranges available.'),
        })
        return
      }
      setSolverSession({
        status: 'loading',
        actions: [],
        message: t('Building an experimental postflop strategy for this MTT hand…'),
        dynamic: {
          request,
          flop: flop.map((card) => `${card.rank}${card.suit}`),
          bets: { ip: 0, oop: 0 },
          pot: hand.pot,
          stacks: [0, 0],
          heroPosition: hand.hero,
          villainPosition: villain.position,
          heroIsOop: request.hero_player === 0,
        },
      })
      return
    }

    setSolverSession({
      status: 'loading',
      spot,
      play: startSolverPlay(spot.board, hand.pot),
      actions: [],
    })
  }, [solverSession, hand, setup])

  useEffect(() => {
    if (
      solverSession?.status !== 'loading' ||
      !solverSession.dynamic?.request ||
      solverSession.dynamic.sessionId
    ) return

    let cancelled = false
    const dynamic = solverSession.dynamic
    const request = dynamic.request
    if (!request) return
    activeDynamicSolvesRef.current.add(dynamic)
    let solve = dynamicSolvePromisesRef.current.get(dynamic)
    if (!solve) {
      solve = solveMttPostflop(request)
      dynamicSolvePromisesRef.current.set(dynamic, solve)
    }
    void solve.then((result) => {
      if (!activeDynamicSolvesRef.current.has(dynamic)) {
        void closeMttSolverSession(result.session_id)
        return
      }
      setSolverSession((current) => {
        if (current?.dynamic !== dynamic) return current
        const firstDecision = result.initial_step.events.find((event) => event.type === 'decision')
        const ready = { ...current, dynamic: {
          ...dynamic,
          stacks: firstDecision?.stacks ?? result.initial_step.decision?.stacks ?? [0, 0] as [number, number],
          request: undefined,
          sessionId: result.session_id,
        }, message: `Generated MTT strategy · ${result.solve_seconds.toFixed(1)}s · ${result.iterations} iterations` }
        return receiveDynamicSolverStep(ready, result.initial_step, botSpeedRef.current)
      })
    }).catch((err: Error) => {
      if (cancelled && !activeDynamicSolvesRef.current.has(dynamic)) return
      setSolverSession((current) => current?.dynamic === dynamic
        ? {
            ...current,
            status: 'unsupported',
            message: err.message || 'The generated MTT solver could not complete this hand.',
          }
        : current)
    })

    return () => {
      cancelled = true
      activeDynamicSolvesRef.current.delete(dynamic)
    }
  }, [solverSession])

  useEffect(() => {
    const sessionId = solverSession?.dynamic?.sessionId
    if (!sessionId) return
    return () => { void closeMttSolverSession(sessionId).catch(() => undefined) }
  }, [solverSession?.dynamic?.sessionId])

  useEffect(() => {
    if (solverSession?.status !== 'loading' || !solverSession.play || !solverSession.spot || !hand) return

    let cancelled = false
    const { play, spot } = solverSession
    const heroPosition = hand.hero

    async function loadDecision() {
      try {
        const node = await getMttSolverNode(play.line)

        if (!node) {
          throw new Error('The exported solver tree has no decision for this line.')
        }

        const actor = solverNodePlayer(node) === 'oop' ? 'BB' : 'BTN'
        const handCards = solverCardsForPosition(spot, actor)
        const decision = await loadSolverDecision(play, handCards)

        if (!decision) {
          throw new Error('The dealt hand is outside the solver range at this node.')
        }

        if (cancelled) return

        setSolverSession((current) => current?.status === 'loading'
          ? {
              ...current,
              status: actor === heroPosition ? 'hero' : 'bot',
              decision,
            }
          : current)
      } catch (err) {
        if (cancelled) return

        setSolverSession((current) => current?.status === 'loading'
          ? {
              ...current,
              status: 'unsupported',
              message: t('This solver line is unavailable.'),
            }
          : current)
      }
    }

    void loadDecision()
    return () => { cancelled = true }
  }, [solverSession, hand])

  useEffect(() => {
    if (solverSession?.status !== 'bot' || !solverSession.play || !solverSession.decision) return

    const timer = window.setTimeout(() => {
      void advanceSolverPlay(
        solverSession.play!,
        solverSession.decision!.node,
        chooseSolverAction(solverSession.decision!.strategy),
      ).then((play) => {
        setSolverSession((current) => current?.status === 'bot'
          ? {
              ...current,
              status: play.done
                ? play.unsupported ? 'unsupported' : 'complete'
                : 'loading',
              play,
              decision: undefined,
              message: play.unsupported ? 'The exported solver tree has no continuation for this runout.' : current.message,
            }
          : current)
      }).catch((err: Error) => {
        setSolverSession((current) => current?.status === 'bot'
          ? { ...current, status: 'unsupported', message: err.message }
          : current)
      })
    }, botDelayMs(botSpeed))

    return () => window.clearTimeout(timer)
  }, [solverSession, botSpeed])

  useEffect(() => {
    const dynamic = solverSession?.dynamic
    const decision = dynamic?.step?.decision
    if (solverSession?.status !== 'bot' || !dynamic?.sessionId || dynamic.playback || !decision) return
    const heroPlayer: 0 | 1 = dynamic.heroIsOop ? 0 : 1
    const heroAllIn = dynamic.stacks[heroPlayer] <= 1e-9
    const automaticAction = heroAllIn && decision.player === heroPlayer
      ? decision.actions.findIndex((action) => action.kind === 'check') >= 0
        ? decision.actions.findIndex((action) => action.kind === 'check')
        : decision.actions.findIndex((action) => action.kind === 'call')
      : -1
    const selected = automaticAction >= 0 ? automaticAction : sampleMttSolverAction(decision.frequencies)
    const delay = botDelayMs(botSpeed)
    const timer = window.setTimeout(() => {
      setSolverSession((current) => current?.status === 'bot'
        ? { ...current, status: 'advancing' }
        : current)
      void takeMttSolverAction(dynamic.sessionId!, selected).then((step) => {
        setSolverSession((current) => {
          if (current?.status !== 'advancing' || !current.dynamic) return current
          return receiveDynamicSolverStep(current, step, botSpeedRef.current)
        })
      }).catch((err: Error) => {
        setSolverSession((current) => current?.status === 'advancing'
          ? { ...current, status: 'unsupported', message: err.message }
          : current)
      })
    }, delay)
    return () => window.clearTimeout(timer)
  }, [solverSession, botSpeed])

  useEffect(() => {
    const playback = solverSession?.dynamic?.playback
    if (solverSession?.status !== 'bot' || !playback) return
    const event = playback.events[playback.index]
    const delay = event?.type === 'decision' ? botDelayMs(botSpeed) : 0
    const timer = window.setTimeout(() => {
      setSolverSession((current) => {
        if (current?.status !== 'bot' || !current.dynamic?.playback || current.dynamic.playback.index !== playback.index) return current
        if (!event) return { ...current, status: dynamicSolverStatus(playback.finalStep, current.dynamic.heroIsOop, current.dynamic.stacks),
          dynamic: { ...current.dynamic, playback: undefined, step: playback.finalStep } }
        const ledger = applyActualSolverEvents({ bets: current.dynamic.bets, pot: current.dynamic.pot, stacks: current.dynamic.stacks }, [event])
        const botPosition = event.type === 'decision'
          ? event.player === (current.dynamic.heroIsOop ? 0 : 1) ? current.dynamic.heroPosition : current.dynamic.villainPosition
          : undefined
        const next = { ...current, moves: appendModelMoves(current, [event]), dynamic: { ...current.dynamic, ...ledger,
          playback: { ...playback, index: playback.index + 1 },
          board: event.type === 'decision' || event.type === 'deal' ? event.board : current.dynamic.board,
          currentStreet: event.type === 'decision' || event.type === 'deal' ? event.street : current.dynamic.currentStreet,
          lastBotAction: event.type === 'decision' && botPosition
            ? { position: botPosition, label: dynamicActionLabel(event.actions[event.selected], t) }
            : current.dynamic.lastBotAction,
        } }
        if (playback.index + 1 < playback.events.length) return next
        return { ...next, status: dynamicSolverStatus(playback.finalStep, next.dynamic.heroIsOop, next.dynamic.stacks),
          dynamic: { ...next.dynamic, playback: undefined, step: playback.finalStep,
            board: playback.finalStep.decision?.board ?? next.dynamic.board,
            currentStreet: playback.finalStep.decision?.street ?? next.dynamic.currentStreet } }
      })
    }, delay)
    return () => window.clearTimeout(timer)
  }, [solverSession, botSpeed, t])

  useEffect(() => {
    const fallback = solverSession?.fallback
    if (solverSession?.status !== 'bot' || !fallback || fallback.terminal) return
    const bot = fallback.heroPlayer === 0 ? 1 : 0
    if (fallback.nextPlayer !== bot) return
    const timer = window.setTimeout(() => {
      setSolverSession((current) => {
        if (current?.status !== 'bot' || current.fallback !== fallback || !current.dynamic) return current
        const action = chooseFallbackBotAction(fallback, setup.opponents?.[current.dynamic.villainPosition])
        const next = playFallbackPostflop(fallback, bot, action)
        const winner = fullHandScript?.postflop.result?.winner
        const showdownWinner = winner === 'split' ? 'split'
          : winner === 'hero' ? current.dynamic.heroPosition
            : winner === 'villain' ? current.dynamic.villainPosition : undefined
        return { ...current, fallback: next, status: next.terminal ? 'complete'
          : next.nextPlayer === fallback.heroPlayer ? 'hero' : 'bot',
          dynamic: { ...displayFallbackHand(current.dynamic, next, showdownWinner),
            lastBotAction: { position: current.dynamic.villainPosition,
              label: 'amountTo' in action ? `${action.kind} ${action.amountTo.toFixed(1)} BB` : action.kind } } }
      })
    }, botDelayMs(botSpeed))
    return () => window.clearTimeout(timer)
  }, [solverSession, botSpeed, fullHandScript, setup])

  useEffect(() => {
    if (solverSession?.status !== 'bot' || !solverSession.scripted || !solverSession.dynamic) return
    const { events, nextIndex, heroPlayer } = solverSession.scripted
    const event = events[nextIndex]
    const delay = event?.type === 'decision' && event.player !== heroPlayer ? botDelayMs(botSpeed) : 0
    const timer = window.setTimeout(() => {
      setSolverSession((current) => {
        if (current?.status !== 'bot' || !current.scripted || !current.dynamic || current.scripted.nextIndex !== nextIndex) return current
        if (!event) return { ...current, status: 'unsupported' }
        if (event.type === 'decision' && event.player === heroPlayer) {
          const next = nextMttFullHandSolverStep(events, nextIndex, heroPlayer)
          return { ...current, status: 'hero', scripted: { ...current.scripted, nextIndex: next.nextIndex }, dynamic: { ...current.dynamic, step: next.step, board: event.board, currentStreet: event.street, pot: event.pot, stacks: event.stacks, lastBotAction: undefined } }
        }
        const step: MttSolverStep = { events: [event], decision: null, terminal: event.type === 'terminal' ? event.result : null }
        const ledger = applyActualSolverEvents({ bets: current.dynamic.bets, pot: current.dynamic.pot, stacks: current.dynamic.stacks }, step.events)
        const botPosition = event.type === 'decision'
          ? event.player === heroPlayer ? current.dynamic.heroPosition : current.dynamic.villainPosition
          : undefined
        return {
          ...current,
          moves: appendModelMoves(current, [event]),
          status: event.type === 'terminal' ? 'complete' : 'bot',
          scripted: { ...current.scripted, nextIndex: nextIndex + 1 },
          dynamic: { ...current.dynamic, ...ledger, step,
            board: event.type === 'deal' || event.type === 'decision' ? event.board : current.dynamic.board,
            currentStreet: event.type === 'deal' || event.type === 'decision' ? event.street : current.dynamic.currentStreet,
            lastBotAction: event.type === 'decision' && botPosition
              ? { position: botPosition, label: dynamicActionLabel(event.actions[event.selected], t) }
              : current.dynamic.lastBotAction,
          },
        }
      })
    }, delay)
    return () => window.clearTimeout(timer)
  }, [solverSession, botSpeed, t])

  const decision = useMemo(
    () => hand ? getMttHeroDecision(hand, setup, ranges) : null,
    [hand, setup, ranges],
  )

  const preflopPackBoundHandRef = useRef<string | null>(null)
  const preflopPackCursorRef = useRef(0)
  useEffect(() => {
    if (!preflopPack || !hand || !decision || preflopPackBoundHandRef.current === personalHandIdRef.current) return
    const evReadySituations = evReadyPreflopSituations(preflopPack)
    if (evReadySituations.length === 0) {
      // The source pack currently contains chart-only rows. Do not bind one
      // to a live hand and make it look like a numerically evaluated spot.
      setPreflopSituation(null)
      preflopPackBoundHandRef.current = personalHandIdRef.current
      return
    }
    const stack = STACKS.reduce((best, candidate) => Math.abs(candidate - hand.seats[hand.toAct ?? 0].remainingStack) < Math.abs(best - hand.seats[hand.toAct ?? 0].remainingStack) ? candidate : best, STACKS[0])
    const exact = evReadySituations.filter((item) => item.stack === stack && item.hero === decision.position && item.scenario === decision.scenario && item.hand === hand.seats[hand.toAct ?? 0].hand)
    const compatible = exact.length ? exact : evReadySituations.filter((item) => item.stack === stack && item.hero === decision.position && item.scenario === decision.scenario)
    const candidate = compatible.length ? compatible[preflopPackCursorRef.current++ % compatible.length] : undefined
    if (candidate) {
      preflopPackBoundHandRef.current = personalHandIdRef.current
      setPreflopSituation(candidate)
    }
  }, [preflopPack, hand, decision])

  const hero = hand?.seats.find((s) => s.position === hand.hero)
  const currentModelTerms = modelPrice?.hand === modelHand ? modelPrice?.terms : undefined
  const modelActionLabel = (action: PostflopPrice[number]['action']) => action.kind === 'call'
    ? t('Call {{amount}}bb', { amount: Number(action.amount.toFixed(1)) })
    : action.kind === 'allin' ? `${t('All-in')} ${action.amountTo.toFixed(1)} BB`
      : dynamicActionLabel({ kind: action.kind, amount_to: 'amountTo' in action ? action.amountTo : null }, t)
  const modelActionLock = useRef<UnifiedHandState | null>(null)
  const answerModelPostflop = (index: number) => {
    if (!modelHand || !multiwayPostflop || !currentModelTerms || modelReview ||
      multiwayPostflop.nextPlayer !== hand?.hero || modelActionLock.current === modelHand) return
    const term = currentModelTerms[index]
    if (!term) return
    const next = playUnifiedPostflopAction(modelHand, term.action)
    const options = currentModelTerms.map(item => modelActionLabel(item.action))
    const street = multiwayPostflop.betting.street
    const evidence = modelPostflopHistory(currentModelTerms, index, multiwayPostflop.betting.pot)
    modelActionLock.current = modelHand
    setModelRecords(records => [...records, {
      ...evidence, action_kind: term.action.kind, best_action_kind: currentModelTerms[term.best].action.kind,
      personal_coach_event_id: `${personalHandIdRef.current}:postflop:${records.length}`,
      street, selected: options[index], expected: options[term.best], options, probabilities: [],
      title: `${hand.hero} · ${street}`, approximate: true,
    }])
    setModelReview({ terms: currentModelTerms, selected: index, street })
    setModelHand(next)
  }
  const resolvedPostflopActions = modelHand ? modelRecords : solverSession?.actions

  useEffect(() => {
    if (!hand?.ended || !hero) return
    const heroFoldedPostflop = resolvedPostflopActions?.at(-1)?.action_kind === 'fold'
    if (modelHand ? !multiwayPostflop?.terminal : awaitingPostflop && solverSession?.status !== 'complete') return
    if (fullHandScript && !modelHand && solverSession?.status !== 'complete' && hand.endReason !== 'hero-fold' && !heroFoldedPostflop) return
    if (
      !modelHand && hand.validFlop &&
      (!solverSession || (['checking', 'loading', 'bot', 'hero', 'verdict', 'advancing'].includes(solverSession.status) && !heroFoldedPostflop))
    ) return
    if (savedHandRef.current === hand) return

    const telegram = (
      window as Window & {
        Telegram?: {
          WebApp?: {
            initData: string
          }
        }
      }
    ).Telegram?.WebApp

    const initData = telegram?.initData

    if (!initData) {
      console.error('MTT history was not saved: Telegram initData is missing.')
      return
    }

    savedHandRef.current = hand

    const heroActions = hand.actionHistory.filter(
      (item) => item.position === hand.hero,
    )
    const solverActions = resolvedPostflopActions ?? []
    const savedActions = [...hand.actionHistory, ...solverActions]

    const activePositions = hand.seats
      .filter((item) => !item.folded)
      .map((item) => item.position)

    const handData = {
      format: 'mtt',
      range_type: rangeType,
      players,
      hero_position: hand.hero,
      stack_bb: hero.startingStack,
      hero_hand: hero.hand,
      board: multiwayPostflop
        ? multiwayPostflop.board.slice(0, multiwayPostflop.terminal === 'showdown' ? 5 :
            multiwayPostflop.betting.street === 'flop' ? 3 : multiwayPostflop.betting.street === 'turn' ? 4 : 5)
        : solverSession?.dynamic
        ? (solverSession.dynamic.board ?? solverSession.dynamic.step?.decision?.board ?? solverSession.dynamic.step?.events.reduce(
            (board, event) => event.type === 'deal' ? event.board : board,
            solverSession.dynamic.flop,
          ) ?? solverSession.dynamic.flop)
            .map((card) => cardLabel(displayCard(card)))
        : solverSession?.spot?.board.map((card) => cardLabel(displayCard(card))) ?? [],
      actions: savedActions.map((item, index) => ({
        ...item,
        rating_version: item.ev_source === 'postflop-continuation-model' ? 'model-ev-v1'
          : item.grade === null ? 'unrated' : item.ev_loss_bb !== undefined ? 'action-ev-v1' : 'strategy-frequency-v1',
        ...(index === 0 && tournamentSelection ? {
          tournament: { number: tournamentSelection.number, handNumber: tournamentSelection.handNumber, handCount: tournamentSelection.handCount, handId: tournamentSelection.handId },
        } : {}),
      })),
      result: heroFoldedPostflop || hand.endReason === 'hero-fold' ? 'hero-fold' : multiwayPostflop?.terminal
        ? `model_${multiwayPostflop.terminal}` : solverSession?.status === 'complete'
        ? 'solver_line_complete'
        : solverSession?.status === 'unsupported'
          ? 'solver_unsupported'
        : `${hand.endReason ?? 'finished'}${activePositions.length ? `:${activePositions.join(',')}` : ''}`,
      is_correct: solverActions.some((item) => item.grade === null)
        ? null
        : heroActions.length + solverActions.length > 0
        ? heroActions.every((item) => item.grade === 'correct') && solverActions.every((item) => item.grade === 'correct')
        : null,
    }

    fetch('/api/history', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ initData, hand: handData }),
    })
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) {
          throw new Error(data.error || 'Could not save MTT hand history')
        }
        console.log('MTT hand saved to Supabase:', data.handId)
      })
      .catch((err) => {
        if (savedHandRef.current === hand) {
          savedHandRef.current = null
        }
        console.error('MTT history save failed:', err)
      })
  }, [hand, hero, rangeType, players, solverSession, fullHandScript, tournamentSelection, modelHand, multiwayPostflop, awaitingPostflop, resolvedPostflopActions])

  const preflopModelResult = currentPreflopPrice(pricedModelNode, hand, setup, ranges)
  const answer = useCallback((action: Action, raiseTarget?: number) => {
    if (!hand || !decision || verdict) return
    const exactEv = resolvePricedPreflopEv(fullHandScript, hand, setup, ranges, decision, equityTable)
    const modelAlternatives = preflopModelResult?.alternatives ?? []
    const modelIndex = modelAlternatives.findIndex((item) => item.action === action)
    const actionIndex = exactEv ? exactEv.actions.indexOf(action) : modelIndex
    if ((!exactEv && !preflopModelResult) || actionIndex < 0) return
    if (!exactEv && action === 'raise' && raiseTarget !== undefined && raiseTarget !== modelAlternatives[modelIndex].amountTo) return
    const modelEvs = modelAlternatives.map((item) => item.evBb)
    const evAssessment = exactEv
      ? assessActionEv(exactEv.action_evs, exactEv.frequencies, actionIndex, exactEv.pot)
      : assessModelEv(modelEvs, actionIndex, Math.max(0.01, hand.pot), modelAlternatives.map((item) => item.standardErrorBb))
    if (!evAssessment) return
    triggerHaptic(action === 'fold' ? 'warning' : 'light')
    playPokerSound(action === 'fold' ? 'warning' : 'action')
    if (action === 'fold') setBotRunning(false)

    const strategyAvailable = decision.strategyAvailable !== false
    const weights = decision.weights
    const grade = evAssessment.grade
    if (strategyAvailable && preflopPack && preflopSituation) {
      const progress = recordAdaptiveEvent(adaptiveProgressRef.current, { situationId: preflopSituation.id, scenario: decision.scenario, position: decision.position, hand: hero?.hand ?? preflopSituation.hand, action, frequency: weights[action], exact: true }, preflopPack.situations)
      adaptiveProgressRef.current = progress
      if (progress.plan) {
        if (!adaptivePlan || adaptivePlan.patternKey !== progress.plan.patternKey) {
          setAdaptivePlan(progress.plan)
          adaptivePracticeEventsRef.current = []
          setAdaptiveOutcome(null)
        } else {
          const practice = [...adaptivePracticeEventsRef.current, { situationId: preflopSituation.id, scenario: decision.scenario, position: decision.position, hand: hero?.hand ?? preflopSituation.hand, action, frequency: weights[action], exact: true }].slice(-12)
          adaptivePracticeEventsRef.current = practice
          if (practice.length >= 6) setAdaptiveOutcome(planImproved(adaptivePlan, practice) ? 'improved' : 'needs-more')
        }
      }
      try { window.localStorage.setItem(`sharky-adaptive-preflop-v1:${personalUserRef.current}`, JSON.stringify(progress)) } catch { /* Continue without persistence. */ }
    }

    if (fullHandScript) {
      try {
        const next = applyMttHeroActionStep(hand, setup, ranges, action, grade, raiseTarget)
        const chosenAction = next.actionHistory.at(-1)
        if (chosenAction && exactEv) Object.assign(chosenAction, evHistoryFields(exactEv.action_evs, exactEv.frequencies, actionIndex, exactEv.pot, exactEv.source), { solver_node_id: exactEv.node_key })
        if (chosenAction && !exactEv && preflopModelResult) Object.assign(chosenAction, { action_evs: modelEvs, selected_action: actionIndex, decision_pot_bb: Math.max(0.01, hand.pot), best_ev_bb: Math.max(...modelEvs), selected_ev_bb: modelEvs[actionIndex], ev_loss_bb: evAssessment.loss, ev_source: preflopModelResult.source })
        if (chosenAction) {
          Object.assign(chosenAction, { street: 'preflop', scenario: decision.scenario, grade, strategy_frequency: strategyAvailable ? weights[action] : undefined, preflop_error_categories: strategyAvailable ? classifyPreflopErrors({ scenario: decision.scenario, hero: decision.position, actionWeights: weights }) : [] })
          Object.assign(chosenAction, { personal_coach_event_id: `${personalHandIdRef.current}:preflop:${fullHandActionsRef.current.length}` })
          fullHandActionsRef.current.push(chosenAction)
        }
        setHand(next)
        setVerdict({ decision, action, grade, ev: exactEv ?? preflopModelResult ?? undefined })
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not record this action.')
      }
      return
    }

    try {
      const next = applyMttHeroActionStep(hand, setup, ranges, action, grade, raiseTarget)
      const chosenAction = next.actionHistory.at(-1)
      if (chosenAction) Object.assign(chosenAction, { street: 'preflop', scenario: decision.scenario, grade, strategy_frequency: weights[action], preflop_error_categories: classifyPreflopErrors({ scenario: decision.scenario, hero: decision.position, actionWeights: weights }), personal_coach_event_id: `${personalHandIdRef.current}:preflop:${next.actionHistory.filter((item) => item.position === next.hero).length - 1}` })
      if (chosenAction && exactEv) Object.assign(chosenAction, evHistoryFields(exactEv.action_evs, exactEv.frequencies, actionIndex, exactEv.pot, exactEv.source), { solver_node_id: exactEv.node_key })
      if (chosenAction && !exactEv && preflopModelResult) Object.assign(chosenAction, { action_evs: modelEvs, selected_action: actionIndex, decision_pot_bb: Math.max(0.01, hand.pot), best_ev_bb: Math.max(...modelEvs), selected_ev_bb: modelEvs[actionIndex], ev_loss_bb: evAssessment.loss, ev_source: preflopModelResult.source })
      setHand(next)
      setVerdict({ decision, action, grade, ev: exactEv ?? preflopModelResult ?? undefined })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not apply action.')
    }
  }, [hand, decision, verdict, setup, ranges, fullHandScript, equityTable, preflopModelResult, preflopPack, preflopSituation, hero, adaptivePlan])

  const answerSolver = useCallback((selected: number, actualAction?: SolverActionOverride, exact = true) => {
    if (
      !solverSession?.play ||
      !solverSession.decision ||
      solverSession.status !== 'hero'
    ) return

    const { decision: solverDecision, play } = solverSession
    if (!exact || actualAction || !solverDecision.actions[selected] ||
      !hasCompleteSolverEvs({ actions: solverDecision.node.actions, evs: solverDecision.action_evs })) return
    if (solverDecision.node.actions[selected]?.kind.toLowerCase() === 'fold') setBotRunning(false)
    const evAssessment = assessActionEv(solverDecision.action_evs, solverDecision.probabilities.map((p) => p / 100), selected, play.pot, exact)
    const assessment = evAssessment ?? assessStrategyFrequency(solverDecision.probabilities[selected] ?? 0, exact)
    const grade = assessment.grade
    const actor = solverNodePlayer(solverDecision.node)
    const labels = solverDecision.actions.map((action) =>
      actionLabel(action, play.bets, actor),
    )
    const title = `${solverSession.spot?.heroPosition} vs ${solverSession.spot?.villainPosition} · ${play.street}`

    setSolverSession((current) => current === solverSession
      ? {
          ...current,
          status: 'verdict',
          verdict: { selected, grade, tier: assessment.tier, actualAction, approximate: !exact },
          actions: [
            ...current.actions,
            {
              personal_coach_event_id: `${personalHandIdRef.current}:postflop:${current.actions.length}`,
              action_kind: solverDecision.node.actions[selected]?.kind,
              best_action_kind: solverDecision.node.actions[solverDecision.action_evs?.indexOf(Math.max(...solverDecision.action_evs)) ?? solverDecision.expected]?.kind,
              approximate: !exact,
              ...evHistoryFields(solverDecision.action_evs, solverDecision.probabilities.map((p) => p / 100), selected, play.pot, 'quantized-export-profile', exact),
              solver_node_id: `mtt20-btn-bb:${solverDecision.node.node}`,
              street: play.street,
              title,
              selected: labels[selected] ?? 'Unknown',
              expected: labels[solverDecision.expected] ?? 'Unknown',
              grade,
              probabilities: exact ? solverDecision.probabilities : [],
              options: labels,
              strategy_frequency: exact ? (solverDecision.probabilities[selected] ?? 0) / 100 : undefined,
            },
          ],
        }
      : current)
  }, [solverSession])

  const answerDynamicSolver = useCallback((selected: number, actualAction?: SolverActionOverride, exact = true) => {
    triggerHaptic(actualAction?.kind === 'fold' ? 'warning' : 'light')
    playPokerSound(actualAction?.kind === 'fold' ? 'warning' : actualAction?.kind === 'allin' ? 'street' : 'action')
    const dynamic = solverSession?.dynamic
    const decision = dynamic?.step?.decision
    if (
      solverSession?.status !== 'hero' || !dynamic || !decision ||
      (!dynamic.sessionId && !solverSession.scripted) || !hand
    ) return
    if (!exact || actualAction || !decision.actions[selected] ||
      !hasCompleteSolverEvs({ actions: decision.actions, evs: decision.action_evs })) return
    if (decision.actions[selected]?.kind === 'fold') setBotRunning(false)

    const frequencyAssessment = assessStrategyFrequency((decision.frequencies[selected] ?? 0) * 100, exact)
    const evAssessment = assessActionEv(decision.action_evs, decision.frequencies, selected, decision.pot, exact)
    const assessment = evAssessment ?? frequencyAssessment
    const grade = assessment.grade
    const options = decision.actions.map((action) => dynamicActionLabel(action, t))
    const preview = previewSolverAction(dynamic.bets, decision, selected, actualAction)
    setSolverSession((current) => {
      if (current !== solverSession || !current.dynamic?.step?.decision) return current
      const switchToModel = !!current.scripted &&
        !followsRecordedMttAction(current.scripted.events, current.scripted.nextIndex, decision.player, selected)
      return {
          ...current,
          status: 'verdict',
          switchToModel,
          moves: [...(current.moves ?? []), { actor: hand.hero, action: decision.actions[selected] }],
          dynamic: {
            ...current.dynamic,
            decision,
            bets: preview.bets,
            pot: current.dynamic.pot + preview.added,
            stacks: current.dynamic.stacks.map((stack, index) => Math.max(0, stack - (decision.player === index ? preview.added : 0))) as [number, number],
            selectedAction: selected,
            selectedActionOverride: actualAction,
          },
          verdict: { selected, grade, tier: assessment.tier, actualAction, approximate: !exact },
          actions: [
            ...current.actions,
            {
              personal_coach_event_id: `${personalHandIdRef.current}:postflop:${current.actions.length}`,
              action_kind: decision.actions[selected]?.kind,
              best_action_kind: decision.actions[decision.action_evs?.indexOf(Math.max(...decision.action_evs)) ?? decision.expected]?.kind,
              approximate: !exact,
              ...evHistoryFields(decision.action_evs, decision.frequencies, selected, decision.pot, 'rust-dcfr-average', exact),
              solver_node_id: decision.solver_node_id,
              street: decision.street,
              title: `${dynamic.heroPosition} vs ${dynamic.villainPosition} · ${decision.street}`,
              selected: options[selected] ?? 'Unknown',
              expected: options[decision.expected] ?? 'Unknown',
              grade,
              probabilities: exact ? decision.frequencies.map((frequency) => frequency * 100) : [],
              options,
              strategy_frequency: exact ? decision.frequencies[selected] ?? 0 : undefined,
            },
          ],
        }
    })
  }, [solverSession, fullHandScript])

  const continueSolver = useCallback(() => {
    const dynamic = solverSession?.dynamic
    if (solverSession?.status === 'verdict' && solverSession.switchToModel) {
      setSolverSession(current => current === solverSession ? { ...current, status: 'unsupported' } : current)
      return
    }
    if (solverSession?.status === 'fallback-verdict' && solverSession.fallback) {
      setSolverSession((current) => current?.status === 'fallback-verdict' && current.fallback
        ? { ...current, status: current.fallback.terminal ? 'complete'
          : current.fallback.nextPlayer === current.fallback.heroPlayer ? 'hero' : 'bot' }
        : current)
      return
    }
    if (solverSession?.status === 'verdict' && solverSession.scripted && dynamic) {
      setSolverSession((current) => current?.status === 'verdict' && current.scripted && current.dynamic
        ? current.fallback ? {
            ...current,
            status: current.fallback.terminal ? 'complete'
              : current.fallback.nextPlayer === current.fallback.heroPlayer ? 'hero' : 'bot',
            dynamic: displayFallbackHand(current.dynamic, current.fallback,
              current.fallback.showdownWinner === 'hero' ? current.dynamic.heroPosition : current.fallback.showdownWinner === 'villain' ? current.dynamic.villainPosition : current.fallback.showdownWinner === 'split' ? 'split' : fullHandScript?.postflop.result?.winner === 'split' ? 'split'
                : fullHandScript?.postflop.result?.winner === 'hero' ? current.dynamic.heroPosition
                  : fullHandScript?.postflop.result?.winner === 'villain' ? current.dynamic.villainPosition : undefined),
            scripted: undefined, verdict: undefined,
          } : {
            ...current,
            status: 'bot',
            dynamic: {
              ...current.dynamic,
              selectedAction: undefined,
            },
            verdict: undefined,
          }
        : current)
      return
    }
    if (solverSession?.status === 'verdict' && dynamic?.sessionId && dynamic.selectedAction !== undefined) {
      setSolverSession((current) => current?.status === 'verdict'
        ? { ...current, status: 'advancing', verdict: undefined }
        : current)
      void takeMttSolverAction(dynamic.sessionId, dynamic.selectedAction).then((step) => {
        setSolverSession((current) => {
          if (current?.status !== 'advancing' || !current.dynamic) return current
          const selectedBranch = current.dynamic.selectedAction === undefined || !current.dynamic.step?.decision
            ? undefined
            : { player: current.dynamic.step.decision.player, index: current.dynamic.selectedAction }
          return receiveDynamicSolverStep(current, step, botSpeedRef.current, selectedBranch)
        })
      }).catch((err: Error) => {
        setSolverSession((current) => current?.status === 'advancing'
          ? { ...current, status: 'unsupported', message: err.message }
          : current)
      })
      return
    }
    if (
      solverSession?.status !== 'verdict' ||
      !solverSession.play ||
      !solverSession.decision
    ) return

    setSolverSession((current) => current?.status === 'verdict'
      ? { ...current, status: 'advancing', verdict: undefined,
          pendingStaticMove: movesFromSolverLine(solverActionToken(solverSession.decision!.node.actions[solverSession.verdict?.selected ?? solverSession.decision!.expected]))[0] }
      : current)

    void advanceSolverPlay(
      solverSession.play,
      solverSession.decision.node,
      solverSession.verdict?.selected ?? solverSession.decision.expected,
      solverSession.verdict?.actualAction,
    ).then((play) => {
      setSolverSession((current) => current?.status === 'advancing'
        ? {
            ...current,
            status: play.done
              ? play.unsupported ? 'unsupported' : 'complete'
              : 'loading',
            play,
            pendingStaticMove: undefined,
            decision: undefined,
              message: play.unsupported ? 'The exported solver tree has no continuation for this runout.' : current.message,
          }
        : current)
    }).catch((err: Error) => {
      setSolverSession((current) => current?.status === 'advancing'
        ? { ...current, status: 'unsupported', message: err.message }
        : current)
    })
  }, [solverSession, fullHandScript])

  const finalizeCurrentHand = useCallback(() => {
    if (advancingHandRef.current) return
    if (modelHand && !multiwayPostflop?.terminal) return
    if (!modelHand && awaitingPostflop && solverSession?.status !== 'complete' &&
      solverSession?.actions.at(-1)?.action_kind !== 'fold') return
    advancingHandRef.current = true
    const actionRecords = [
      ...(hand?.actionHistory.filter(item => item.position === hand.hero) ?? []),
      ...(resolvedPostflopActions ?? []),
    ]
    const latestAction = actionRecords.at(-1)
    const latestGrade = latestAction?.grade ?? null
    const handXp = xpForDecision(latestGrade, latestAction?.ev_loss_bb, latestAction?.strategy_frequency)
    const challengeReward = recordChallengeDecision(window.localStorage, new Date(), latestGrade, latestAction && 'street' in latestAction ? latestAction.street : 'preflop')
    setSessionXp((value) => {
      const next = value + handXp + challengeReward.rewardXp
      writeStoredXp(window.localStorage, next)
      return next
    })
    const activeEvent = trainingEvents().find((event) => event.id === modeRules.eventId)
      ?? trainingEvents().find((event) => event.active)
    const eventSpot = preflopSituation ?? (verdict?.decision ? { scenario: verdict.decision.scenario, hero: verdict.decision.position, stack: verdict.decision.effectiveStack } : null)
    if (activeEvent && eventSpot && matchesTrainingEvent(eventSpot, activeEvent.id)) {
      const week = trainingWeekKey()
      setEventProgress((value) => {
        const next = Math.min(activeEvent.target, value + 1)
        if (value < activeEvent.target && next === activeEvent.target) setSessionXp((xp) => {
          const total = xp + activeEvent.rewardXp
          writeStoredXp(window.localStorage, total)
          return total
        })
        try { window.localStorage.setItem(`sharky-event-progress-v1:${activeEvent.id}:${week}`, String(next)) } catch { /* Event remains available in memory. */ }
        return next
      })
    }
    if (tournamentSelection) {
      const grades = actionRecords.map((item) => item.grade)
      const result = hand?.endReason === 'hero-fold' || resolvedPostflopActions?.at(-1)?.action_kind === 'fold'
        ? 'hero-fold' : multiwayPostflop?.terminal ?? solverSession?.dynamic?.step?.terminal?.kind ?? hand?.endReason ?? 'complete'
      let progress: TournamentProgress = { hands: {} }
      const decisionRecords = actionRecords.map((item) => ({
        street: 'street' in item ? item.street : undefined,
        position: 'position' in item ? String(item.position) : hand?.hero,
        grade: item.grade,
        selected: 'selected' in item ? item.selected : undefined,
      }))
      const verifiedLosses = actionRecords.filter(item => item.grade !== null && typeof item.ev_loss_bb === 'number'
        && item.ev_source !== 'postflop-continuation-model' && item.ev_source !== 'preflop-full-hand-model')
      const evLossBb = verifiedLosses.length ? verifiedLosses.reduce((sum, item) => sum + item.ev_loss_bb!, 0) : undefined
      try { progress = recordTournamentHand(window.localStorage, tournamentSelection, grades, result, { evLossBb, decisions: decisionRecords }) }
      catch { progress = readTournamentProgress({ getItem: () => null }, tournamentSelection) }
      if (tournamentSelection.handNumber === tournamentSelection.handCount) {
        try { window.localStorage.setItem(`sharky-mtt-completed-v1:${tournamentKey(players, seat)}`, String(tournamentSelection.cursor)) } catch { /* Continue without browser storage. */ }
        const summary = summarizeTournament(progress)
        const achievementStats = {
          hands: summary.played,
          decisions: summary.correct + summary.partial + summary.wrong,
          correctDecisions: summary.correct,
          completedTournaments: completedTournamentCount + 1,
          byStreet: Object.fromEntries(Object.entries(summary.byStreet).map(([street, value]) => [street, { decisions: value.decisions, correctDecisions: value.correct }])) as Record<string, { decisions: number; correctDecisions: number }>,
        }
        let previouslyEarned: string[] = []
        let previousAchievementStats = { hands: 0, decisions: 0, correctDecisions: 0, completedTournaments: 0, byStreet: {} as Record<string, { decisions: number; correctDecisions: number }> }
        try {
          const stored = JSON.parse(window.localStorage.getItem('sharky-career-achievements-v1') ?? '[]')
          previouslyEarned = Array.isArray(stored) ? stored.filter((id): id is string => typeof id === 'string') : []
          const storedStats = JSON.parse(window.localStorage.getItem('sharky-career-achievement-stats-v1') ?? 'null')
          if (storedStats && typeof storedStats === 'object') previousAchievementStats = storedStats
        } catch { previouslyEarned = []; previousAchievementStats = { hands: 0, decisions: 0, correctDecisions: 0, completedTournaments: 0, byStreet: {} } }
        const cumulativeAchievementStats = mergeCareerAchievementStats(previousAchievementStats, achievementStats)
        const reward = newAchievementReward(cumulativeAchievementStats, previouslyEarned)
        if (reward.ids.length > 0) {
          try { window.localStorage.setItem('sharky-career-achievements-v1', JSON.stringify([...new Set([...previouslyEarned, ...reward.ids])])) } catch { /* Keep the reward in memory. */ }
          setSessionXp((xp) => { const total = xp + reward.xp; writeStoredXp(window.localStorage, total); return total })
        }
        try { window.localStorage.setItem('sharky-career-achievement-stats-v1', JSON.stringify(cumulativeAchievementStats)) } catch { /* Keep cumulative progress in memory. */ }
        setCompletedTournament({ selection: tournamentSelection, progress })
        setCompletedTournamentCount((count) => {
          const next = count + 1
          try { window.localStorage.setItem('sharky-completed-tournaments-v1', String(next)) } catch { /* Keep the current session progress. */ }
          return next
        })
        return
      }
      try { window.localStorage.setItem(`sharky-mtt-completed-v1:${tournamentKey(players, seat)}`, String(tournamentSelection.cursor)) } catch { /* Continue without browser storage. */ }
    }
    void deal(true).finally(() => { advancingHandRef.current = false })
  }, [tournamentSelection, solverSession, hand, deal, completedTournamentCount, awaitingPostflop, modelHand, multiwayPostflop, resolvedPostflopActions])

  const continueHand = useCallback(() => {
    if (!hand) return

    if (fullHandScript && verdict) {
      if (verdict.action === 'fold') { finalizeCurrentHand(); return }
      const nextIndex = scriptPreflopIndex + 1
      const recorded = (fullHandScript.preflop.decisions[nextIndex]?.state ?? fullHandScript.preflop.completed)
        .actionHistory[fullHandScript.preflop.decisions[scriptPreflopIndex].state.actionHistory.length]
      const chosen = fullHandActionsRef.current.at(-1)
      if (!recorded || !chosen || recorded.action !== chosen.action || Math.abs(recorded.amount - chosen.amount) > 1e-8) {
        setPreservedRunout(fullHandScript.board)
        setFullHandScript(null)
        setPreflopReplay(null)
        setVerdict(null)
        if (!hand.ended) setBotRunning(true)
        return
      }
      if (preflopReplay && preflopReplay.index < preflopReplay.actions.length) return
      if (!preflopReplay && botSpeed !== 'skip') {
        const target = nextIndex < fullHandScript.preflop.decisions.length
          ? fullHandScript.preflop.decisions[nextIndex].state : fullHandScript.preflop.completed
        const before = fullHandScript.preflop.decisions[scriptPreflopIndex].state.actionHistory.length + 1
        const actions = target.actionHistory.slice(before).filter((item) => item.position !== hand.hero)
        if (actions.length) { setPreflopReplay({ actions, index: 0 }); return }
      }
      setPreflopReplay(null)
      setVerdict(null)
      setBotRunning(false)
      if (nextIndex < fullHandScript.preflop.decisions.length) {
        setScriptPreflopIndex(nextIndex)
        setHand(fullHandScript.preflop.decisions[nextIndex].state)
        return
      }

      const completed = fullHandScript.preflop.completed
      const recordedHeroCount = completed.actionHistory.filter(action => action.position === completed.hero).length
      let heroActionIndex = fullHandActionsRef.current.length - recordedHeroCount
      setHand({
        ...completed,
        actionHistory: completed.actionHistory.map(action => action.position === completed.hero
          ? fullHandActionsRef.current[heroActionIndex++] ?? action : action),
      })
      if (!completed.validFlop || (!fullHandScript.postflop.allInPreflop && fullHandScript.postflop.events.length === 0)) {
        setPreservedRunout(fullHandScript.board)
        return
      }
      if (fullHandScript.postflop.allInPreflop) {
        const result = fullHandScript.postflop.result
        const order: Position[] = ['SB', 'BB', 'UTG', 'UTG1', 'UTG2', 'LJ', 'HJ', 'CO', 'BTN']
        const heroIsOop = order.indexOf(fullHandScript.hero) < order.indexOf(fullHandScript.villain)
        setSolverSession({
          status: 'complete',
          actions: [],
          message: result
            ? language === 'ua'
              ? `Олл-ін префлоп · ${result.winner === 'split' ? 'банк поділено' : result.winner === 'hero' ? 'герой перемагає' : 'суперник перемагає'} · ${result.heroHand} проти ${result.villainHand}`
              : `All-in before the flop · ${result.winner === 'split' ? 'Split pot' : result.winner === 'hero' ? 'Hero wins' : 'Opponent wins'} · ${result.heroHand} vs ${result.villainHand}`
            : t('All-in before the flop · result unavailable.'),
          dynamic: {
            flop: fullHandScript.board.slice(0, 3),
            // A preflop all-in is already terminal: expose the complete
            // runout and its actual street so the table cannot render a
            // river label with only three board cards.
            board: fullHandScript.board,
            currentStreet: 'river',
            step: {
              events: [{ type: 'deal', street: 'river', card: fullHandScript.board.at(-1) ?? '', board: fullHandScript.board }],
              decision: null,
              terminal: { kind: 'showdown', pot: hand.pot },
            },
            heroPosition: fullHandScript.hero,
            villainPosition: fullHandScript.villain,
            heroIsOop,
            bets: { ip: 0, oop: 0 },
            pot: hand.pot,
            stacks: [0, 0],
            winner: result?.winner === 'split'
              ? 'split'
              : result?.winner === 'hero'
                ? fullHandScript.hero
                : result
                  ? fullHandScript.villain
                  : undefined,
          },
        })
        return
      }

      const postflopOrder: Position[] = ['SB', 'BB', 'UTG', 'UTG1', 'UTG2', 'LJ', 'HJ', 'CO', 'BTN']
      const heroPlayer: 0 | 1 = postflopOrder.indexOf(fullHandScript.hero) < postflopOrder.indexOf(fullHandScript.villain) ? 0 : 1
      setSolverSession({
        status: 'bot',
        actions: [],
        scripted: {
          events: fullHandScript.postflop.events,
          nextIndex: 0,
          heroPlayer,
        },
        dynamic: {
          flop: fullHandScript.board.slice(0, 3),
          bets: { ip: 0, oop: 0 },
          pot: hand.pot,
          stacks: [fullHandScript.postflop.events.find((event) => event.type === 'decision')?.stacks?.[0] ?? 0, fullHandScript.postflop.events.find((event) => event.type === 'decision')?.stacks?.[1] ?? 0],
          step: { events: [], decision: null, terminal: null },
          board: fullHandScript.board.slice(0, 3),
          currentStreet: 'flop',
          heroPosition: fullHandScript.hero,
          villainPosition: fullHandScript.villain,
          heroIsOop: heroPlayer === 0,
        },
        message: t('Precomputed MTT solver strategy'),
      })
      return
    }

    if (hand.ended) {
      setBotRunning(false)
      setVerdict(null)

      if (awaitingPostflop && solverSession?.status !== 'complete') return

      if (
        hand.validFlop &&
        (!solverSession || !['unsupported', 'complete'].includes(solverSession.status))
      ) return

      finalizeCurrentHand()
      return
    }

    setVerdict(null)

    if (botSpeed === 'skip') {
      let current = hand

      for (let step = 0; step < 200 && !current.ended; step++) {
        const actor = current.toAct === null ? null : current.seats[current.toAct]

        if (!actor || actor.position === current.hero) break

        const next = playMttBotAction(current, setup, ranges)
        if (next === current) break
        current = next
      }

      setHand(current)
      setBotRunning(false)
    } else {
      setBotRunning(true)
    }
  }, [hand, botSpeed, setup, ranges, solverSession, fullHandScript, verdict, scriptPreflopIndex, preflopReplay, finalizeCurrentHand, awaitingPostflop])

  useEffect(() => {
    if (!preflopReplay || !hand || !fullHandScript) return
    if (preflopReplay.index >= preflopReplay.actions.length) {
      const timer = window.setTimeout(() => {
        if (preflopReplay.initial) {
          if (preflopReplay.target) setHand(preflopReplay.target)
          setPreflopReplay(null)
        } else continueHand()
      }, 0)
      return () => window.clearTimeout(timer)
    }
    const record = preflopReplay.actions[preflopReplay.index]
    const next = preflopReplay.actions[preflopReplay.index + 1]
    const timer = window.setTimeout(() => {
      setHand((current) => current ? replayRecordedMttBotAction(current, record, next?.position) : current)
      setPreflopReplay((current) => current && current.index === preflopReplay.index ? { ...current, index: current.index + 1 } : current)
    }, botDelayMs(botSpeed))
    return () => window.clearTimeout(timer)
  }, [preflopReplay, hand, fullHandScript, botSpeed, continueHand])

  useEffect(() => {
    const solverFold = solverSession?.actions.at(-1)?.action_kind === 'fold' &&
      (solverSession.status === 'verdict' || solverSession.status === 'fallback-verdict' || solverSession.status === 'complete')
    if (verdict?.action !== 'fold' && !solverFold) return
    const timer = window.setTimeout(finalizeCurrentHand, 3200)
    return () => window.clearTimeout(timer)
  }, [verdict, solverSession, finalizeCurrentHand])

  const folded = useMemo(
    () => {
      const result = new Set(multiwayPostflop
        ? multiwayPostflop.betting.seats.filter(seat => seat.folded).map(seat => seat.id as Position)
        : hand?.seats.filter((s) => s.folded).map((s) => s.position) ?? [])
      if (solverSession?.play?.folded) result.add(solverSession.play.folded === 'ip' ? 'BTN' : 'BB')
      const dynamic = solverSession?.dynamic
      const folder = dynamic?.step?.terminal?.kind === 'fold'
        ? dynamic.step.terminal.folder
        : solverSession?.status === 'verdict' && dynamic?.selectedAction !== undefined && dynamic.step?.decision?.actions[dynamic.selectedAction]?.kind === 'fold'
          ? dynamic.step.decision.player
          : undefined
      if (folder !== undefined && dynamic) {
        const isOop = folder === 0
        result.add((isOop === dynamic.heroIsOop ? dynamic.heroPosition : dynamic.villainPosition))
      }
      const selected = solverSession?.status === 'verdict' && solverSession.verdict && solverSession.decision
        ? solverSession.decision.actions[solverSession.verdict.selected]?.a === 'F'
        : false
      if (selected && solverSession?.decision) result.add(solverNodePlayer(solverSession.decision.node) === 'ip' ? 'BTN' : 'BB')
      return result
    },
    [hand, solverSession, multiwayPostflop],
  )

  const bets = useMemo(() => {
    if (!hand) return {}
    if (multiwayPostflop) return Object.fromEntries(multiwayPostflop.betting.seats.map(seat => [seat.id, seat.streetCommitted])) as Partial<Record<Position, number>>
    if (solverSession?.dynamic) {
      const { bets: streetBets, heroPosition, villainPosition, heroIsOop } = solverSession.dynamic
      return {
        ...(streetBets.oop > 0 ? { [heroIsOop ? heroPosition : villainPosition]: streetBets.oop } : {}),
        ...(streetBets.ip > 0 ? { [heroIsOop ? villainPosition : heroPosition]: streetBets.ip } : {}),
      } as Partial<Record<Position, number>>
    }
    if (solverSession?.play) {
      const preview = solverSession.status === 'verdict' && solverSession.verdict && solverSession.decision
        ? previewSolverPlayAction(solverSession.play.bets, solverSession.decision, solverSession.verdict.selected, solverSession.verdict.actualAction)
        : undefined
      const currentBets = preview?.bets ?? solverSession.play.bets
      return {
        ...(currentBets.ip > 0 ? { BTN: currentBets.ip } : {}),
        ...(currentBets.oop > 0 ? { BB: currentBets.oop } : {}),
      } as Partial<Record<Position, number>>
    }
    return Object.fromEntries(
      hand.seats.filter((s) => s.streetCommitted > 0).map((s) => [s.position, s.streetCommitted]),
    ) as Partial<Record<Position, number>>
  }, [hand, solverSession, multiwayPostflop])

  const stacks = useMemo(() => {
    if (!hand) return {}
    if (multiwayPostflop) return Object.fromEntries(multiwayPostflop.betting.seats.map(seat => [seat.id, seat.stack])) as Partial<Record<Position, number>>
    if (solverSession?.dynamic) {
      const decision = solverSession.dynamic.step?.decision
      if (!decision) return {}
      const [oop, ip] = solverSession.dynamic.stacks
      const { heroPosition, villainPosition, heroIsOop } = solverSession.dynamic
      return { [heroIsOop ? heroPosition : villainPosition]: oop, [heroIsOop ? villainPosition : heroPosition]: ip }
    }
    return Object.fromEntries(
      hand.seats.map((s) => {
        const invested = solverSession?.play
          ? s.position === 'BTN'
            ? solverSession.play.invested.ip + (solverSession.status === 'verdict' && solverSession.verdict && solverSession.decision
                ? previewSolverPlayAction(solverSession.play.bets, solverSession.decision, solverSession.verdict.selected, solverSession.verdict.actualAction).added
                : 0)
            : s.position === 'BB'
              ? solverSession.play.invested.oop + (solverSession.status === 'verdict' && solverSession.verdict && solverSession.decision
                  ? previewSolverPlayAction(solverSession.play.bets, solverSession.decision, solverSession.verdict.selected, solverSession.verdict.actualAction).added
                  : 0)
              : 0
          : 0
        return [s.position, Math.max(0, s.remainingStack - invested)]
      }),
    ) as Partial<Record<Position, number>>
  }, [hand, solverSession, multiwayPostflop])

  const labels = useMemo(() => {
    if (!hand) return {}
    return Object.fromEntries(
      hand.seats
        .filter((s) => s.lastAction)
        .map((s) => [s.position, s.lastAction!]),
    ) as Partial<Record<Position, string>>
  }, [hand])
  const opponentSeatNames = useMemo(() => {
    if (!hand) return undefined
    const map: Partial<Record<Position, string>> = {}
    hand.seats.filter((seat) => seat.position !== hand.hero).forEach((seat, index) => { map[seat.position] = opponents[index % opponents.length]?.nickname })
    map[hand.hero] = t('You')
    return map
  }, [hand, opponents, t])
  const selectedOpponent = selectedOpponentPosition ? opponents[hand ? Math.max(0, hand.seats.filter((seat) => seat.position !== hand.hero).findIndex((seat) => seat.position === selectedOpponentPosition)) % opponents.length : 0] : null
  const adaptiveSnapshot = useMemo(() => {
    if (!selectedOpponent || !decision) return null
    const scenario = decision.scenario === 'open' ? 'open-vs-blinds' : decision.scenario === 'vs-3bet' ? 'three-bet' : 'bb-defense'
    return adaptPreflopRange(resolveActions(decision.entry.range), selectedOpponent, { scenario, heroPosition: decision.position, villainPosition: selectedOpponentPosition ?? decision.villain ?? 'BB', stack: decision.effectiveStack })
  }, [selectedOpponent, decision, selectedOpponentPosition])

  const chartWeights = useMemo(
    () => {
      if (preflopSituation) {
        const entry = ranges[preflopSituation.stack as Stack]?.find((item) => item.id === preflopSituation.chartId)
        if (entry) return resolveActions(entry.range)
      }
      return verdict ? resolveActions(verdict.decision.entry.range) : null
    },
    [preflopSituation, ranges, verdict],
  )

  const participants = hand?.seats.filter((s) => s.enteredPot && !s.folded).length ?? 0
  const foldedCount = hand?.seats.filter((s) => s.folded).length ?? 0
  const solverActor = solverSession?.decision
    ? solverNodePlayer(solverSession.decision.node)
    : solverSession?.dynamic?.step?.decision
      ? solverSession.dynamic.step.decision.player === 0 ? 'oop' : 'ip'
      : null
  const shownBoard = multiwayPostflop
    ? multiwayPostflop.board.slice(0, !modelReview && multiwayPostflop.terminal === 'showdown' ? 5 :
      (modelReview?.street ?? multiwayPostflop.betting.street) === 'flop' ? 3 :
      (modelReview?.street ?? multiwayPostflop.betting.street) === 'turn' ? 4 : 5).map(displayCard)
    : solverSession?.dynamic
    ? (solverSession.dynamic.board ?? solverSession.dynamic.step?.decision?.board ?? solverSession.dynamic.step?.events.reduce(
        (board, event) => event.type === 'deal' ? event.board : board,
        solverSession.dynamic.flop,
      ) ?? solverSession.dynamic.flop).slice(0, ({ flop: 3, turn: 4, river: 5 } as Record<string, number>)[solverSession.dynamic.currentStreet ?? 'flop'] ?? 3).map(displayCard)
    : solverSession?.play
      ? solverSession.play.board.slice(
        0,
        solverSession.play.done
          ? 5
          : solverSession.play.street === 'flop'
            ? 3
            : solverSession.play.street === 'turn' ? 4 : 5,
      ).map(displayCard)
      : []
  const shownBoardTexture = useMemo(() => classifyPostflopTexture(shownBoard.map(cardLabel)), [shownBoard])
  const solverActorPosition = solverActor
    ? solverSession?.dynamic
      ? (solverActor === 'oop') === solverSession.dynamic.heroIsOop
        ? solverSession.dynamic.heroPosition
        : solverSession.dynamic.villainPosition
      : solverActor === 'oop' ? 'BB' : 'BTN'
    : undefined
  const dynamic = solverSession?.dynamic
  const dynamicFolder = dynamic?.step?.terminal?.kind === 'fold' ? dynamic.step.terminal.folder : undefined
  const dynamicWinner = dynamic?.winner ?? (dynamicFolder !== undefined
    ? (dynamicFolder === 0) === dynamic?.heroIsOop ? dynamic?.villainPosition : dynamic?.heroPosition
    : undefined)
  const handWinner = hand?.ended && hand.endReason === 'uncontested'
    ? hand.seats.find((seat) => !seat.folded)?.position
    : undefined
  const solverWinner = solverSession?.play?.folded
    ? (solverSession.play.folded === 'ip' ? 'BTN' : 'BB') === solverSession.spot?.heroPosition
      ? solverSession.spot.villainPosition
      : solverSession.spot?.heroPosition
    : undefined
  const winner = dynamicWinner ?? handWinner ?? solverWinner
  const street = modelReview?.street ?? multiwayPostflop?.betting.street ?? (dynamic
    ? dynamic.currentStreet ?? dynamic.step?.decision?.street ?? [...(dynamic.step?.events ?? [])].reverse().find((event) => event.type === 'deal')?.street ?? (dynamic.step?.terminal ? 'showdown' : 'flop')
    : solverSession?.play?.street ?? 'preflop')
  useEffect(() => {
    const raw = modelReview ? modelRecords.at(-1) : solverSession?.status === 'verdict' || solverSession?.status === 'fallback-verdict'
      ? solverSession.actions.at(-1)
      : verdict ? [...(hand?.actionHistory ?? [])].reverse().find((item) => item.position === hand?.hero) : null
    if (!raw) return
    const record = raw as unknown as Record<string, unknown>
    const id = record.personal_coach_event_id
    if (typeof id !== 'string' || observedPersonalActionRef.current === id) return
    observedPersonalActionRef.current = id
    const event = personalDecisionFromAction(id, record, hand?.hero ?? '')
    if (!event) { setPersonalAdvice(null); return }
    const store = personalStoreRef.current
    if (!store.events.some((item) => item.id === event.id)) {
      store.events = mergePersonalEvents(store.events, [event])
      store.total += 1
    }
    const tip = selectPersonalTip(store, event, language)
    if (tip) store.lastTip = { pattern: tip.pattern, at: store.total, variant: tip.variant }
    setPersonalAdvice(tip?.message ?? null)
    try { writePersonalStore(window.localStorage, personalUserRef.current, store) } catch { /* In-memory advice still works. */ }
  }, [verdict, solverSession, hand, language, modelReview, modelRecords])
  // KONOR intervenes only for a meaningful mistake or a detected pattern;
  // ordinary correct decisions stay quiet and do not consume an AI request.
  useEffect(() => {
    if (!verdict || verdict.decision.strategyAvailable === false || (verdict.grade === 'correct' && !adaptivePlan && !adaptiveOutcome)) return
    const initData = (window as Window & { Telegram?: { WebApp?: { initData?: string } } }).Telegram?.WebApp?.initData ?? ''
    if (!initData) return
    const key = `${personalHandIdRef.current}:${verdict.action}:${adaptivePlan?.patternKey ?? ''}:${adaptiveOutcome ?? ''}:${language}`
    if (aiCoachRequestRef.current === key) return
    aiCoachRequestRef.current = key
    const hero = hand?.seats.find((seat) => seat.position === hand.hero)
    const coachStreet = solverSession?.dynamic?.step?.decision?.street
      ?? solverSession?.fallback?.betting.street
      ?? 'preflop'
    const coachBoard = shownBoard.map(cardLabel)
    const question = language === 'en'
      ? 'Explain this decision specifically: identify the strategic reason, the preferred alternative, and one personal adjustment. Do not invent EV or frequencies.'
      : 'Поясни це рішення конкретно: назви стратегічну причину, кращу альтернативу та одну персональну рекомендацію. Не вигадуй EV або частоти.'
    void fetch('/api/konor/coach', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-telegram-init-data': initData },
      body: JSON.stringify({ question, context: {
        // Serialize cards before sending the context. Passing Card objects would
        // produce `[object Object]` in deterministic fallbacks and gives the
        // model an ambiguous hand description. The same symbols are used by the
        // table, so the explanation always refers to the actual visible cards.
        language, street: coachStreet, cards: hero?.cards?.map(cardLabel) ?? [], board: coachBoard, position: verdict.decision.position,
        stack: hero?.remainingStack, pot: hand?.pot, action: verdict.action,
        scenario: verdict.decision.scenario, baseStrategy: verdict.decision.weights,
        ev: verdict.ev && 'alternatives' in verdict.ev
          ? { source: verdict.ev.source, unit: verdict.ev.unit, alternatives: verdict.ev.alternatives }
          : verdict.ev,
        evConfidence: verdict.ev && 'alternatives' in verdict.ev ? 'model' : verdict.ev ? 'exact' : 'unavailable',
        errors: personalAdvice ?? '', program: adaptivePlan?.patternKey ?? '',
      } }),
    }).then(async (response) => {
      const data = await response.json() as { answer?: unknown }
      if (typeof data.answer === 'string' && data.answer.trim()) setAiCoachAnswer(data.answer.trim())
    }).catch(() => { /* The deterministic coach remains visible. */ })
  }, [verdict, adaptivePlan, adaptiveOutcome, language, hand, personalAdvice, solverSession, shownBoard])
  const solverPreview = solverSession?.play && solverSession.status === 'verdict' && solverSession.verdict && solverSession.decision
    ? previewSolverPlayAction(solverSession.play.bets, solverSession.decision, solverSession.verdict.selected, solverSession.verdict.actualAction)
    : undefined
  const dynamicPot = dynamic?.pot
  const tablePot = multiwayPostflop?.betting.pot ?? dynamicPot ?? (solverSession?.play ? solverSession.play.pot + (solverPreview?.added ?? 0) : hand?.pot ?? 0)
  const sidePots = useMemo(() => {
    if (multiwayPostflop) {
      return multiwayPostflop.payouts?.pots.map(item => item.pot)
        ?? (multiwayPostflop.betting.seats.some(seat => seat.allIn) ? buildSidePots(multiwayPostflop.betting) : [])
    }
    if (!hand || !hand.seats.some((seat) => seat.allIn)) return []
    return buildSidePots({ seats: hand.seats.map((seat) => ({
      id: seat.position, stack: seat.remainingStack, committed: seat.committed,
      streetCommitted: seat.streetCommitted, folded: seat.folded, allIn: seat.allIn,
    })) })
  }, [hand, multiwayPostflop])
  const sidePotSettlement = useMemo(() => {
    if (multiwayPostflop) return multiwayPostflop.payouts ?? null
    if (!hand?.ended || sidePots.length === 0) return null
    const board = fullHandScript?.board
      ?? solverSession?.fallback?.board
      ?? solverSession?.dynamic?.board
      ?? solverSession?.play?.board
      ?? []
    const cardsBySeat = Object.fromEntries(hand.seats.map((seat) => [
      seat.position,
      seat.cards.map((card) => `${card.rank}${card.suit}`),
    ]))
    return settleSidePotsAtShowdown(sidePots, cardsBySeat, board)
  }, [hand, sidePots, fullHandScript, solverSession, multiwayPostflop])
  const allInPositions = useMemo(() => new Set<Position>([
    ...(hand?.seats.filter((seat) => seat.allIn).map((seat) => seat.position) ?? []),
    ...Object.entries(stacks).filter(([, stack]) => typeof stack === 'number' && stack <= 0.0001).map(([position]) => position as Position),
  ]), [hand, stacks])
  const dynamicDecision = solverSession?.status === 'hero' ? dynamic?.step?.decision : null
  const staticDecision = solverSession?.status === 'hero' ? solverSession.decision : null
  const dynamicFrequencies = dynamicDecision?.frequencies ?? []
  const staticFrequencies = staticDecision?.probabilities.map((frequency) => frequency / 100) ?? []
  const preflopEv = verdict?.ev
  // Use the same validated result for readiness, buttons and the action handler.
  const pricedPreflopEv = useMemo(
    () => resolvePricedPreflopEv(fullHandScript, hand, setup, ranges, decision, equityTable),
    [fullHandScript, hand, setup, ranges, decision, equityTable],
  )
  useEffect(() => {
    if (!hand || !decision || verdict || pricedPreflopEv || hand.ended) {
      setPricedModelNode(null)
      setPreflopModelLoading(false)
      return
    }
    const controller = new AbortController()
    setPreflopModelLoading(true)
    const seed = hand.actionHistory.length * 7919 + hand.seats.reduce((sum, item) => sum + item.remainingStack + item.streetCommitted, 0)
    runPreflopModelEv(hand, setup, ranges, setup.opponents ?? {}, 256, seed, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setPricedModelNode({ hand, setup, ranges, result }) })
      .catch(() => { if (!controller.signal.aborted) setPricedModelNode(null) })
      .finally(() => { if (!controller.signal.aborted) setPreflopModelLoading(false) })
    return () => controller.abort()
  }, [hand, decision, verdict, pricedPreflopEv, setup, ranges, modelRetry])
  const preflopEvActions = useMemo(() => new Set<Action>(pricedPreflopEv?.actions ?? preflopModelResult?.alternatives.map((item) => item.action) ?? []), [pricedPreflopEv, preflopModelResult])
  const preflopActionEvReady = preflopEvActions.size > 0
  const preflopAggressiveLabel = useMemo(() => {
    if (!hand || !decision) return t('Raise')
    const target = mttAggressiveTarget(hand, setup, decision)
    return target === null ? t('Raise') : `${t('Raise')} ${target.toFixed(1)} BB`
  }, [hand, decision, setup, t])
  const exactVerdictEv = preflopEv && 'action_evs' in preflopEv ? preflopEv : null
  const modelVerdictEv = preflopEv && 'alternatives' in preflopEv ? preflopEv : null
  const preflopEvAssessment = preflopEv && verdict
    ? exactVerdictEv
      ? assessActionEv(exactVerdictEv.action_evs, exactVerdictEv.frequencies, exactVerdictEv.actions.indexOf(verdict.action), exactVerdictEv.pot)
      : modelVerdictEv
        ? assessModelEv(modelVerdictEv.alternatives.map((item) => item.evBb), modelVerdictEv.alternatives.findIndex((item) => item.action === verdict.action), Math.max(0.01, hand?.pot ?? 0), modelVerdictEv.alternatives.map((item) => item.standardErrorBb))
        : null
    : null
  const preflopEvRows = preflopEvAssessment && verdict ? (exactVerdictEv
    ? exactVerdictEv.actions.map((action, index) => ({ label: t(action[0].toUpperCase() + action.slice(1)), ev: exactVerdictEv.action_evs[index], frequency: exactVerdictEv.frequencies[index] * 100, selected: action === verdict.action }))
    : modelVerdictEv?.alternatives.map((item) => ({ label: t(item.action[0].toUpperCase() + item.action.slice(1)), ev: item.evBb, frequency: undefined, error: item.standardErrorBb, selected: item.action === verdict.action }))) : undefined
  const preflopEvMessage = preflopEvAssessment && verdict && preflopEv
    ? modelVerdictEv
      ? `${language === 'ua' ? 'Модельний EV повної роздачі' : 'Full-hand model EV'}: ${language === 'ua' ? 'похибка' : 'error'} ±${modelVerdictEv.alternatives.find((item) => item.action === verdict.action)?.errorBoundBb.toFixed(2) ?? '—'} BB.`
      : coachEvMessage(t(verdict.action[0].toUpperCase() + verdict.action.slice(1)), t(exactVerdictEv?.actions[exactVerdictEv.action_evs.indexOf(exactVerdictEv.best_ev)] === 'call' ? 'Call' : 'Fold'), preflopEvAssessment.loss, exactVerdictEv?.pot ?? 0)
    : null
  const staticCoachDecision = solverSession?.decision
  const staticCoachAssessment = staticCoachDecision && solverSession?.verdict && solverSession.play
    ? assessActionEv(staticCoachDecision.action_evs, staticCoachDecision.probabilities.map((p) => p / 100), solverSession.verdict.selected, solverSession.play.pot, !solverSession.verdict.approximate)
    : null
  const staticCoachRows = staticCoachAssessment && staticCoachDecision?.action_evs && solverSession?.play
    ? staticCoachDecision.action_evs.map((ev, index) => ({
      label: actionLabel(staticCoachDecision.actions[index], solverSession.play!.bets, solverNodePlayer(staticCoachDecision.node)),
      ev, frequency: staticCoachDecision.probabilities[index], selected: index === solverSession.verdict?.selected,
    })) : undefined
  const staticCoachMessage = staticCoachRows && staticCoachAssessment && solverSession?.verdict && solverSession.play
    ? coachEvMessage(staticCoachRows[solverSession.verdict.selected].label,
      staticCoachRows.reduce((a, b) => a.ev > b.ev ? a : b).label, staticCoachAssessment.loss, solverSession.play.pot)
    : null
  const dynamicCoachDecision = solverSession?.dynamic?.step?.decision
  const useDynamicCoachEv = solverSession?.status === 'verdict' && !!solverSession.verdict && !!dynamicCoachDecision && !!assessActionEv(dynamicCoachDecision.action_evs, dynamicCoachDecision.frequencies, solverSession.verdict.selected, dynamicCoachDecision.pot, !solverSession.verdict.approximate)
  const dynamicCoachEvRows = useDynamicCoachEv && dynamicCoachDecision?.action_evs?.map((ev, index) => ({
    label: dynamicActionLabel(dynamicCoachDecision.actions[index], t),
    ev,
    frequency: (dynamicCoachDecision.frequencies[index] ?? 0) * 100,
    selected: index === solverSession?.verdict?.selected,
  }))
  const dynamicCoachBestIndex = dynamicCoachDecision?.action_evs?.length
    ? dynamicCoachDecision.action_evs.indexOf(Math.max(...dynamicCoachDecision.action_evs))
    : -1
  const dynamicCoachEvLoss = useDynamicCoachEv && dynamicCoachDecision?.action_evs && solverSession?.verdict
    ? Math.max(...dynamicCoachDecision.action_evs) - (dynamicCoachDecision.action_evs[solverSession.verdict.selected] ?? 0)
    : undefined
  const dynamicCoachMessage = dynamicCoachEvLoss !== undefined && dynamicCoachDecision && solverSession?.verdict && dynamicCoachBestIndex >= 0
    ? coachEvMessage(dynamicActionLabel(dynamicCoachDecision.actions[solverSession.verdict.selected], t), dynamicActionLabel(dynamicCoachDecision.actions[dynamicCoachBestIndex], t), dynamicCoachEvLoss, dynamicCoachDecision.pot)
    : null
  const activeTrainingEvent = useMemo(
    () => trainingEvents().find((event) => event.id === modeRules.eventId)
      ?? trainingEvents().find((event) => event.active),
    [mode],
  )
  const preflopEvReadyCount = preflopPack ? evReadyPreflopSituations(preflopPack).length : null
  const activeBoss = useMemo(() => {
    const bossId = bossIdForTrainingMode(mode)
    return bossOpponents(sessionXp, completedTournamentCount).find((boss) => boss.id === bossId) ?? null
  }, [mode, sessionXp, completedTournamentCount])
  const fallbackCoachMessage = useMemo(() => {
    if (!solverSession?.fallback || !hand || !hero) return null
    const street = solverSession.fallback.betting.street
    const action = solverSession.actions.at(-1)?.selected ?? ''
    const boardText = shownBoard.length ? shownBoard.join(' ') : language === 'ua' ? 'ще немає борду' : 'no board yet'
    const handText = hero.cards.map((card) => displayCard(cardLabel(card))).join(' ')
    const pot = solverSession.fallback.betting.pot.toFixed(1)
    const texture = classifyPostflopTexture(shownBoard.map(cardLabel))
    const textureUa: Record<string, string> = { dry: 'сухий', dynamic: 'динамічний', monotone: 'монотонний', paired: 'спарений', 'flush-draw': 'з флеш-дро', 'straight-draw': 'зі стріт-дро' }
    const textureText = texture.length ? (language === 'ua' ? texture.map((item) => textureUa[item] ?? item).join(', ') : texture.join(', ')) : language === 'ua' ? 'ще не визначена' : 'not classified'
    const due = callAmount(solverSession.fallback.betting, String(solverSession.fallback.heroPlayer))
    const potOdds = due > 0 ? due / Math.max(0.01, solverSession.fallback.betting.pot + due) : 0
    if (language === 'ua') return `KONOR: ${street === 'flop' ? 'Флоп' : street === 'turn' ? 'Терн' : 'Рівер'} · ${handText}. Борд ${boardText} (${textureText}). Твоя дія: ${action || '—'}. Банк ${pot} BB${due > 0 ? `, колл ${due.toFixed(1)} BB (потрібно близько ${(potOdds * 100).toFixed(0)}% еквіті)` : ', ти можеш чекнути'}. Точний EV для цієї fallback-гілки недоступний; оцінка спирається на легальність, ціну колла та текстуру борду.`
    return `KONOR: ${street} · ${handText}. Board ${boardText} (${textureText}). Your action: ${action || '—'}. Pot ${pot} BB${due > 0 ? `, call ${due.toFixed(1)} BB (about ${(potOdds * 100).toFixed(0)}% equity required)` : ', you can check'}. Exact EV is unavailable for this fallback branch; the explanation uses legality, call price and board texture.`
  }, [solverSession, hand, hero, shownBoard, language])
  const displayedAction = [...fullHandActionsRef.current, ...(resolvedPostflopActions ?? [])].at(-1)
  const handXp = xpForDecision(verdict?.grade ?? displayedAction?.grade ?? null, verdict?.ev && 'action_ev_losses' in verdict.ev ? verdict.ev.action_ev_losses[verdict.ev.actions.indexOf(verdict.action)] : displayedAction?.ev_loss_bb, verdict ? verdict.decision.weights[verdict.action] : displayedAction?.strategy_frequency)
  if (loading) {
    return <section className="card"><p>{t('Loading MTT {{type}} ranges…', { type: rangeType.toUpperCase() })}</p></section>
  }

  if (mode === 'academy' && preflopPack && preflopEvReadyCount === 0 && !preflopEvIndex?.nodes.length) {
    return <section className="card" role="status" aria-live="polite">
      <div className="range-card__head">
        <div className="range-card__title">
          <h2>{language === 'ua' ? 'Префлоп-розрахунки в черзі' : 'Preflop calculations queued'}</h2>
          <span>{language === 'ua' ? 'Неперевірені рішення не видаються.' : 'Unverified decisions are not dealt.'}</span>
        </div>
        <span className="pill">EV</span>
      </div>
      <p>{language === 'ua'
        ? 'У вихідному пакеті немає ситуацій з exact або documented approximate EV. Префлоп-тренування відновиться після додавання перевірених вузлів; це не підмінюється частотами чарту.'
        : 'The source pack contains no situations with exact or documented approximate EV. Preflop training will resume after verified nodes are added; chart frequencies are not used as a substitute.'}</p>
      <p className="editor__help">{language === 'ua' ? 'Гра за столом і доступні solver-вузли залишаються без змін.' : 'Table play and available solver nodes remain available.'}</p>
    </section>
  }

  if (mode === 'academy' && preflopPackState !== 'ready' && !preflopEvIndex?.nodes.length) {
    return <section className="card" role="status" aria-live="polite">
      <div className="range-card__head">
        <div className="range-card__title">
          <h2>{preflopPackState === 'loading' ? (language === 'ua' ? 'Завантаження EV-пака' : 'Loading EV pack') : (language === 'ua' ? 'EV-пак недоступний' : 'EV pack unavailable')}</h2>
          <span>{language === 'ua' ? 'Неперевірені рішення не видаються.' : 'Unverified decisions are not dealt.'}</span>
        </div>
        <span className="pill">EV</span>
      </div>
      <p>{preflopPackState === 'loading'
        ? (language === 'ua' ? 'Очікую локальний пакет ситуацій із підтвердженим EV.' : 'Waiting for the local situation pack with verified EV.')
        : (language === 'ua' ? 'Локальний пакет EV не завантажився. Гра за столом доступна в режимі «Грати».' : 'The local EV pack did not load. Table play remains available in Play mode.')}</p>
    </section>
  }

  if (error && !hand) {
    const tournamentDeckComplete = error.includes('training tournament deck') || error.includes('Колоду навчального турніру')
    return (
      <section className="card">
        <h2>{t('MTT error')}</h2>
        <p>{error}</p>
        {tournamentDeckComplete
          ? <button className="btn btn--primary" onClick={() => {
            const key = tournamentKey(players, seat)
            tournamentCursorRef.current.set(key, 0)
            activeTournamentKeyRef.current = null
            try { window.localStorage.setItem(tournamentStorageKey(key), '0'); window.localStorage.removeItem(`sharky-mtt-completed-v1:${key}`) } catch { /* Keep reset in memory. */ }
            setError(null)
            void deal(false)
          }}>{t('Start a new tournament cycle')}</button>
          : <button className="btn btn--primary" onClick={() => void deal(false)}>{t('Try again')}</button>}
      </section>
    )
  }

  if (completedTournament) {
    const totals = tournamentTotals(completedTournament.progress)
    const summary = summarizeTournament(completedTournament.progress)
    const achievements = achievementsFor(summary)
    return <section className="card tournament-finish">
      <span className="tournament-finish__eyebrow">SHARKY · {t('Training tournament')}</span>
      <h2>{tournamentName(completedTournament.selection.number)}</h2>
      <p>{t('Training tournament complete. Your decisions have been saved for review.')}</p>
      <div className="score">
        <div className="score__item"><strong className="score__value">{totals.played}</strong><span className="score__label">{t('Hands played')}</span></div>
        <div className="score__item"><strong className="score__value">{totals.correct}</strong><span className="score__label">{t('Correct decisions')}</span></div>
        <div className="score__item"><strong className="score__value">{totals.partial}</strong><span className="score__label">{t('Mixed decisions')}</span></div>
        <div className="score__item"><strong className="score__value">{totals.wrong}</strong><span className="score__label">{t('Review decisions')}</span></div>
      </div>
      <p className="editor__help">{t('Hero folds')}: {totals.folds} · {t('This is a training simulation, not an official tournament or a cash prize.')}</p>
      <div className="table">
        <div className="tableRow"><strong>{t('Verified EV loss')}</strong><span>{summary.evLossBb === null ? t('Not enough exact Solver data') : `${summary.evLossBb.toFixed(2)} BB`}</span></div>
        <div className="tableRow"><strong>{t('Main weakness')}</strong><span>{summary.weakness ? t(summary.weakness) : t('Not enough data')}</span></div>
        <div className="tableRow"><strong>{t('Common errors')}</strong><span>{summary.commonErrors.length ? summary.commonErrors.join(', ') : t('No repeated errors')}</span></div>
        {Object.entries(summary.byStreet).map(([street, value]) => <div className="tableRow" key={street}><strong>{t(street)}</strong><span>{value.correct}/{value.decisions} {t('correct')}</span></div>)}
      </div>
      <div className="table"><strong>{t('Achievements')}</strong>{achievements.filter((item) => item.earned).map((item) => <div className="tableRow" key={item.id}><span>{t(item.title)}</span><span>{t(item.description)}</span></div>)}</div>
      <button className="btn btn--primary" onClick={() => { setCompletedTournament(null); advancingHandRef.current = false; void deal(true) }}>{t('Continue')}</button>
    </section>
  }

  const selectedOpponentConfidence = selectedOpponent
    ? opponentEffectiveSample(selectedOpponent) >= 20 ? t('Established confidence')
      : opponentEffectiveSample(selectedOpponent) >= 5 ? t('Developing confidence')
        : t('Low confidence')
    : ''

  return (
    <>
      {showWelcome && !hand && <section className="card onboarding-card" role="dialog" aria-labelledby="sharky-welcome-title">
        <div className="range-card__head"><div className="range-card__title"><h2 id="sharky-welcome-title">{language === 'ua' ? 'Вітаємо у SHARKY' : 'Welcome to SHARKY'}</h2><span>{language === 'ua' ? 'KONOR поруч під час кожного рішення.' : 'KONOR stays with you through every decision.'}</span></div></div>
        <p>{language === 'ua' ? 'Грай за столом, отримуй XP за підтверджені якісні рішення та виконуй тематичні події. Після важливих помилок KONOR покаже конкретну причину й наступний крок.' : 'Play at the table, earn XP for confirmed quality decisions and complete themed events. After meaningful mistakes, KONOR explains the exact reason and next step.'}</p>
        <button className="btn btn--primary" onClick={() => { setShowWelcome(false); try { window.localStorage.setItem('sharky-onboarding-v1', '1') } catch { /* Optional onboarding preference. */ } void deal(false) }}>{language === 'ua' ? 'Почати першу роздачу' : 'Start the first hand'}</button>
      </section>}
      <section className="card">
        <div className="range-card__head">
          <div className="range-card__title">
            <h2>{t('MTT Trainer')}</h2>
            <span>{rangeType.toUpperCase()} · {players}-max · {language === 'ua' ? 'турнірний стіл' : 'tournament table'}</span>
          </div>
          <span className="pill">{players}-max</span>
        </div>

        {hand && hero && (
          <>
            {activeBoss && <details className={`event-strip event-strip--compact${activeBoss.unlocked ? ' event-strip--complete' : ''}`}>
              <summary>♛ {language === 'ua' ? `Випробування: ${activeBoss.nickname}` : `Challenge: ${activeBoss.nickname}`}</summary>
              <div role="status">
              <span>{activeBoss.unlocked
                ? (language === 'ua' ? ({ 'Range Architect': 'Перевіряє дисципліновану побудову діапазонів на різних позиціях.', 'Pressure Engine': 'Перевіряє рішення проти постійної агресії.', 'Final Table Fox': 'Перевіряє стабільність у складних турнірних ситуаціях.' } as Record<string, string>)[activeBoss.title] : activeBoss.description)
                : (language === 'ua' ? `Розблокування: ${activeBoss.requiredXp} XP і ${activeBoss.requiredTournaments} завершених турніри.` : `Unlocks at ${activeBoss.requiredXp} XP and ${activeBoss.requiredTournaments} completed tournaments.`)}</span>
              <small>{language === 'ua' ? `Прогрес: ${sessionXp}/${activeBoss.requiredXp} XP · ${completedTournamentCount}/${activeBoss.requiredTournaments} турніри` : `Progress: ${sessionXp}/${activeBoss.requiredXp} XP · ${completedTournamentCount}/${activeBoss.requiredTournaments} tournaments`}</small>
              </div>
            </details>}
            <div className="range-card__head">
              <div className="range-card__title">
                <h2>
                  {solverSession
                    ? solverSession.status === 'checking' || solverSession.status === 'loading' || solverSession.status === 'advancing'
                      ? solverSession.dynamic?.request ? t('Calculating MTT postflop…') : t('Loading solver decision…')
                      : solverSession.status === 'bot'
                        ? t(solverSession.fallback ? 'Bots acting…' : 'Solver opponent acting…')
                        : solverSession.status === 'hero' || solverSession.status === 'verdict' || solverSession.status === 'fallback-verdict'
                          ? t('Postflop decision')
                          : solverSession.status === 'complete'
                            ? t(solverSession.fallback ? 'Hand finished' : 'Solver line complete')
                            : t('Hand review')
                    : hand.ended
                      ? t('Hand finished')
                      : verdict
                        ? t('Your decision')
                        : botRunning ? t('Bots acting…') : t('{{position}} to act', { position: POSITION_LABELS[hand.hero] })}
                </h2>
                <span>
                  {solverSession?.dynamic
                    ? t('{{hero}} vs {{villain}} · generated flop{{message}}', { hero: solverSession.dynamic.heroPosition, villain: solverSession.dynamic.villainPosition, message: '' })
                    : solverSession?.spot
                    ? t('{{hero}} vs {{villain}} · {{street}} · supported board {{board}}', { hero: solverSession.spot.heroPosition, villain: solverSession.spot.villainPosition, street: t(solverSession.play?.street ?? 'flop'), board: (solverSession.spot.board ?? []).map(displayCard).join(' ') })
                    : solverSession?.message
                      ? t('Review this hand using its pot, position and action history')
                      : hand.ended
                    ? hand.endReason
                    : preflopReplay ? t('Bots acting…') : decision
                      ? `${t(decision.scenario)}${decision.villain ? ` · ${language === 'ua' ? 'проти' : 'vs'} ${decision.villain}` : ''} · ${decision.effectiveStack} BB ${t('effective')}`
                      : t('Waiting for action')}
                </span>
              </div>
              <span className="pill">{(solverSession?.dynamic?.step?.decision?.pot ?? solverSession?.dynamic?.step?.terminal?.pot ?? solverSession?.play?.pot ?? hand.pot).toFixed(1)} {t('BB pot')}</span>
            </div>

            {tournamentSelection && <div className="tournament-strip">
              <strong>{tournamentName(tournamentSelection.number)}</strong>
              <span>{t('Training tournament · virtual opponents')}</span>
            </div>}
            {activeTrainingEvent && <div className={`event-strip${eventProgress >= activeTrainingEvent.target ? ' event-strip--complete' : ''}`} aria-live="polite"><strong>★ {language === 'ua' ? ({ 'BB Defense Week': 'Тиждень захисту BB', 'Short Stack Sprint': 'Спринт коротких стеків', 'Against Aggression': 'Проти агресії', 'Final Table Focus': 'Фокус фінального столу' } as Record<string, string>)[activeTrainingEvent.title] : activeTrainingEvent.title}</strong><span>{eventProgress >= activeTrainingEvent.target ? (language === 'ua' ? 'Подію завершено — нагороду отримано.' : 'Event complete — reward claimed.') : language === 'ua' ? ({ 'BB Defense Week': 'Тренуй захист великого блайнда', 'Short Stack Sprint': 'Тренуй рішення push/fold', 'Against Aggression': 'Тренуй відповіді на рейзи й 3-бети', 'Final Table Focus': 'Тренуй рішення під турнірним тиском' } as Record<string, string>)[activeTrainingEvent.title] : activeTrainingEvent.description}</span><small>{language === 'ua' ? `Ціль: ${eventProgress}/${activeTrainingEvent.target} · Нагорода: ${activeTrainingEvent.rewardXp} XP` : `Goal: ${eventProgress}/${activeTrainingEvent.target} · Reward: ${activeTrainingEvent.rewardXp} XP`}</small><progress className="event-strip__progress" max={activeTrainingEvent.target} value={Math.min(activeTrainingEvent.target, eventProgress)} aria-label={language === 'ua' ? 'Прогрес події' : 'Event progress'} /></div>}
            {mode === 'academy' && preflopEvReadyCount === 0 && <div className="event-strip" role="status" aria-live="polite"><strong>{preflopEvIndex?.nodes.length ? (language === 'ua' ? 'Перевірені префлоп-вузли доступні' : 'Verified preflop nodes available') : (language === 'ua' ? 'Префлоп-розрахунки в черзі' : 'Preflop calculations queued')}</strong><span>{preflopEvIndex?.nodes.length ? (language === 'ua' ? `${preflopEvIndex.nodes.length} exact terminal-вузлів видаються окремо від chart-only пакета.` : `${preflopEvIndex.nodes.length} exact terminal nodes are dealt separately from the chart-only pack.`) : (language === 'ua' ? 'У вихідному пакеті поки немає ситуацій із підтвердженим EV. Неперевірені chart-only рішення не видаються.' : 'The source pack currently has no situations with verified EV. Unverified chart-only decisions are not dealt.')}</span><small>{language === 'ua' ? 'Непідтверджені частоти чарту не використовуються як EV.' : 'Unverified chart frequencies are not used as EV.'}</small></div>}

            <div className="score" style={{ marginBottom: 12 }}>
              <div className="score__item">
                <span className="score__value">{hand.seats.length}</span>
                <span className="score__label">{t('at table')}</span>
              </div>
              <div className="score__item">
                <span className="score__value">{participants}</span>
                <span className="score__label">{t('in pot')}</span>
              </div>
              <div className="score__item">
                <span className="score__value">{foldedCount}</span>
                <span className="score__label">{t('folded')}</span>
              </div>
            </div>

            <div className="table-stage">
            <TableDiagram
              players={players}
              language={language}
              hero={hand.hero}
              villain={solverSession?.dynamic?.villainPosition ?? solverSession?.spot?.villainPosition ?? decision?.villain ?? verdict?.decision.villain}
              bets={bets}
              stacks={stacks}
              acting={(multiwayPostflop?.nextPlayer as Position | undefined) ?? solverActorPosition ?? (hand.toAct === null ? undefined : hand.seats[hand.toAct]?.position)}
              folded={folded}
              labels={dynamic?.lastBotAction ? { ...labels, [dynamic.lastBotAction.position]: dynamic.lastBotAction.label } : labels}
              seatNames={opponentSeatNames}
              fixedSeatLayout={!!tournamentSelection}
              pot={tablePot}
              street={street}
              board={shownBoard.map(cardLabel)}
              animationKey={handAnimationId}
              winner={winner}
              allIn={allInPositions}
              sidePots={sidePots}
              clickable={new Set(hand.seats.filter((seat) => seat.position !== hand.hero).map((seat) => seat.position))}
              selected={selectedOpponentPosition ?? undefined}
              onSeatClick={(position) => setSelectedOpponentPosition((current) => current === position ? null : position)}
            />
            {hand.ended && <div className="table-xp-indicator"><XpGain compact amount={handXp} totalXp={sessionXp} /></div>}
            </div>
            {!selectedOpponentPosition && <p className="editor__help" style={{ marginTop: 6 }}>{t('Tap an opponent avatar to inspect notes and adaptive ranges.')}</p>}
            {selectedOpponent && selectedOpponentPosition && <p className="editor__help" style={{ marginTop: 6 }}>{t('Opponent confidence')}: {selectedOpponentConfidence}</p>}
            {selectedOpponent && selectedOpponentPosition && <div className="card" role="dialog" style={{ marginTop: 10, position: 'relative' }}><button type="button" aria-label={t('Close')} className="btn" style={{ position: 'absolute', top: 6, right: 6, minWidth: 32, padding: '4px 8px' }} onClick={() => setSelectedOpponentPosition(null)}>×</button><strong>{selectedOpponent.nickname}</strong><p>{opponentNote(selectedOpponent, selectedOpponentPosition, language)}</p><small>{selectedOpponent.stats.observedHands} {t('observations')} · VPIP {selectedOpponent.stats.observedHands ? Math.round(selectedOpponent.stats.vpip / selectedOpponent.stats.observedHands * 100) : '—'}% · PFR {selectedOpponent.stats.observedHands ? Math.round(selectedOpponent.stats.pfr / selectedOpponent.stats.observedHands * 100) : '—'}%</small><small style={{ display: 'block', marginTop: 4 }}>3-Bet {selectedOpponent.stats.threeBetOpportunities ? Math.round(selectedOpponent.stats.threeBet / selectedOpponent.stats.threeBetOpportunities * 100) : '—'}% · Fold to 3-Bet {selectedOpponent.stats.foldToThreeBetOpportunities ? Math.round(selectedOpponent.stats.foldToThreeBet / selectedOpponent.stats.foldToThreeBetOpportunities * 100) : '—'}% · Call {selectedOpponent.stats.callOpportunities ? Math.round(selectedOpponent.stats.calls / selectedOpponent.stats.callOpportunities * 100) : '—'}%</small>{adaptiveSnapshot ? <><p>{adaptiveRangeExplanation(adaptiveSnapshot, language)}</p><div className="actions">{(['base', 'adapted', 'difference'] as const).map((mode) => <button key={mode} className={`btn ${adaptiveRangeMode === mode ? 'btn--primary' : ''}`} onClick={() => setAdaptiveRangeMode(mode)}>{t(mode === 'base' ? 'Base' : mode === 'adapted' ? 'Adapted' : 'Difference')}</button>)}</div><RangeGrid weights={adaptiveRangeMode === 'adapted' ? adaptiveSnapshot.adapted : adaptiveRangeMode === 'difference' ? adaptiveSnapshot.delta : adaptiveSnapshot.base} comparison={adaptiveSnapshot.delta} highlight={hero?.hand} mode={adaptiveRangeMode} /></> : <p className="editor__help">{t('Adaptive range is unavailable until this opponent has enough relevant observations. The base chart remains unchanged.')}</p>}</div>}

            <details className="speed-control">
              <summary>{t('Bot speed')}: {t(botSpeed === 'normal' ? 'Normal' : botSpeed === 'fast' ? 'Fast' : 'Skip')}</summary>
              <div className="actions" style={{ marginTop: 8 }}>
                {([['normal', t('Normal')], ['fast', t('Fast')], ['skip', t('Skip')]] as const).map(([speed, label]) => (
                  <button key={speed} type="button" className={`btn ${botSpeed === speed ? 'btn--primary' : ''}`} onClick={() => { setBotSpeed(speed); try { saveBotSpeed(window.localStorage, speed) } catch { /* keep current speed */ } }}>{label}</button>
                ))}
              </div>
            </details>

            {shownBoard.length > 0 && <><BoardCards cards={shownBoard} animationKey={handAnimationId} language={language} />{shownBoardTexture.length > 0 && <p className="editor__help" style={{ marginTop: 6 }} role="status" aria-live="polite">{t('Board texture')}: {shownBoardTexture.map((item) => t(item)).join(' · ')}</p>}</>}
            <HoleCards key={handAnimationId} cards={hero.cards} folded={hero.folded} language={language} />

            {!modelHand && awaitingPostflop && modelFailure &&
              <button className="btn" onClick={() => setModelRetry(value => value + 1)}>{language === 'ua' ? 'Відновити роздачу' : 'Resume hand'}</button>}
            {multiwayPostflop && (
              <div className="multiway-postflop-panel" role="region" aria-label={language === 'ua' ? 'Постфлоп' : 'Postflop'}>
                {modelReview ? <>
                  <KonorCoach position={hand.hero} street={modelReview.street}
                    evActions={modelReview.terms.map((term, index) => ({ label: modelActionLabel(term.action), ev: term.evBb,
                      error: term.standardErrorBb, selected: index === modelReview.selected }))}
                    evLoss={modelReview.terms[modelReview.selected].gapBb} evSource="postflop-continuation-model"
                    message={(() => {
                      const term = modelReview.terms[modelReview.selected]
                      const best = modelReview.terms[term.best]
                      const gap = term.gapBb.toFixed(2)
                      const error = term.gapErrorBb.toFixed(2)
                      const bestLabel = modelActionLabel(best.action)
                      return language === 'ua'
                        ? `Найвища оцінка EV: ${bestLabel}. Різниця з вашим вибором: ${gap} BB (стандартна похибка ${error} BB; ${term.samples} симуляцій).${term.uncertain && term.gapBb > 0 ? ' Даних недостатньо для впевненого висновку.' : ''}`
                        : `Highest estimated EV: ${bestLabel}. Gap from your choice: ${gap} BB (standard error ${error} BB; ${term.samples} simulations).${term.uncertain && term.gapBb > 0 ? ' The comparison is inconclusive.' : ''}`
                    })()} />
                  <button className="btn btn--primary verdict__next" onClick={() => setModelReview(null)}>{t('Continue this hand')}</button>
                </> : !multiwayPostflop.terminal && multiwayPostflop.nextPlayer === hand.hero ? (
                  currentModelTerms ? <div className={`actions decision-grid ${decisionGridClass(currentModelTerms.length)}`}>
                    {currentModelTerms.map(({ action }, index) =>
                      <button type="button" key={modelActionLabel(action)}
                        className={`btn decision-button decision-button--${action.kind === 'fold' ? 'fold' : action.kind === 'check' || action.kind === 'call' ? 'call' : 'raise'}`}
                        onClick={() => answerModelPostflop(index)}>{modelActionLabel(action)}</button>)}
                  </div> : modelFailure
                    ? <button className="btn" onClick={() => setModelRetry(value => value + 1)}>{language === 'ua' ? 'Повторити розрахунок' : 'Retry calculation'}</button>
                    : <p role="status">{language === 'ua' ? 'Розраховуємо EV…' : 'Calculating EV…'}</p>
                ) : null}
                {!modelReview && multiwayPostflop.terminal && multiwayPostflop.payouts && <div className="editor__help" role="status"><strong>{language === 'ua' ? 'Підтверджені виплати' : 'Confirmed payouts'}</strong>{multiwayPostflop.payouts.pots.map((item, index) => <span key={`${item.pot.cap}-${index}`} style={{ display: 'block' }}>{index === 0 ? (language === 'ua' ? 'Основний банк' : 'Main pot') : `${language === 'ua' ? 'Побічний банк' : 'Side pot'} ${index}`} · {item.winners.join(', ')} · {Object.entries(item.shares).map(([id, amount]) => `${id} ${amount.toFixed(1)} BB`).join(', ')}</span>)}</div>}
                {!modelReview && multiwayPostflop.terminal && <button type="button" className="btn btn--primary multiway-postflop__next" onClick={finalizeCurrentHand}>{t('Next hand')}</button>}
              </div>
            )}

            {solverSession?.status === 'hero' && dynamicDecision && (
              <>
                <div className={`actions decision-grid ${decisionGridClass(3)}`} style={{ marginTop: 16 }}>
                  {PRIMARY_POSTFLOP_ACTIONS.map((choice) => {
                    const resolved = resolvePostflopChoice({
                      actions: dynamicDecision.actions, frequencies: dynamicFrequencies, evs: dynamicDecision.action_evs,
                      choice, street: dynamicDecision.street as 'flop' | 'turn' | 'river', pot: dynamicDecision.pot,
                      bets: [solverSession.dynamic!.bets.oop, solverSession.dynamic!.bets.ip],
                      stacks: dynamicDecision.stacks, heroPlayer: dynamicDecision.player,
                    })
                    return <button
                      key={choice}
                      className={`btn decision-button decision-button--${choice === 'fold' ? 'fold' : choice === 'check-call' ? 'call' : 'raise'}`}
                      disabled={!resolved.legal || resolved.index === null}
                      onClick={() => {
                        if (resolved.index !== null) answerDynamicSolver(resolved.index)
                      }}
                    >{primaryActionLabel(choice, dynamicDecision.actions, t,
                      Math.min(solverSession.dynamic!.stacks[dynamicDecision.player], Math.max(0,
                        (dynamicDecision.player === 0 ? solverSession.dynamic!.bets.ip - solverSession.dynamic!.bets.oop
                          : solverSession.dynamic!.bets.oop - solverSession.dynamic!.bets.ip))))}</button>
                  })}
                </div>
                <p className="editor__help">{t('Experimental MTT solve using ranges reconstructed from this hand’s preflop actions. Payout pressure (ICM) is not included yet.')}</p>
              </>
            )}

            {solverSession?.status === 'hero' && staticDecision && solverSession.play && (
              <>
                <div className={`actions decision-grid ${decisionGridClass(3)}`} style={{ marginTop: 16 }}>
                  {PRIMARY_POSTFLOP_ACTIONS.map((choice) => {
                    const resolved = resolvePostflopChoice({
                      actions: staticDecision.node.actions, frequencies: staticFrequencies, evs: staticDecision.action_evs,
                      choice, street: solverSession.play!.street, pot: solverSession.play!.pot,
                      bets: [solverSession.play!.bets.oop, solverSession.play!.bets.ip],
                      stacks: [stacks.BB ?? 0, stacks.BTN ?? 0], heroPlayer: hand.hero === 'BB' ? 0 : 1,
                    })
                    return <button
                      key={choice}
                      className={`btn decision-button decision-button--${choice === 'fold' ? 'fold' : choice === 'check-call' ? 'call' : 'raise'}`}
                      disabled={!resolved.legal || resolved.index === null}
                      onClick={() => {
                        if (resolved.index !== null) answerSolver(resolved.index)
                      }}
                    >{primaryActionLabel(choice, staticDecision.node.actions, t,
                      Math.min(stacks[hand.hero] ?? 0, Math.max(0, hand.hero === 'BB'
                        ? solverSession.play!.bets.ip - solverSession.play!.bets.oop
                        : solverSession.play!.bets.oop - solverSession.play!.bets.ip)))}</button>
                  })}
                </div>
                <p className="editor__help">{language === 'ua'
                  ? `Ця solver-гілка використовує фактичний борд ${shownBoard.map((card) => displayCard(cardLabel(card))).join(' ') || '—'}. Доступні лише дії з підтвердженим EV.`
                  : `This solver branch uses the actual board ${shownBoard.map((card) => displayCard(cardLabel(card))).join(' ') || '—'}. Only actions with verified EV are enabled.`}</p>
              </>
            )}

            {solverSession?.status === 'hero' && solverSession.fallback && (
              <>
              <p role="status">{language === 'ua' ? 'Відновлюємо роздачу…' : 'Resuming hand…'}</p>
              </>
            )}

            {solverSession?.status === 'fallback-verdict' && solverSession.fallback && (
              <>
                <KonorCoach hidden={modeRules.coachHiddenUntilEnd && !hand.ended} rating="unavailable" personalAdvice={personalAdvice}
                  action={solverSession.actions.at(-1)?.selected} position={solverSession.dynamic?.heroPosition ?? hand.hero}
                  street={solverSession.fallback.betting.street} evUnavailable
                  message={fallbackCoachMessage ?? coachStrategyMessage(null, solverSession.actions.at(-1)?.selected ?? '', 0, '', 0, false, solverSession.fallback.betting.street)} />
                <div className="verdict"><button className="btn btn--primary verdict__next" onClick={solverSession.fallback.terminal ? finalizeCurrentHand : continueSolver}>{solverSession.fallback.terminal ? t('Next hand') : t('Continue this hand')}</button></div>
              </>
            )}

            {solverSession?.status === 'verdict' && solverSession.dynamic && solverSession.verdict && (
              <>
              <div className="verdict">
                <button className="btn btn--primary verdict__next" onClick={continueSolver}>{t('Continue this hand')}</button>
              </div>
              <KonorCoach hidden={modeRules.coachHiddenUntilEnd && !hand.ended}
                personalAdvice={personalAdvice}
                rating={solverSession.verdict.tier ? (solverSession.verdict.tier === 'shark' || solverSession.verdict.tier === 'barracuda' ? 'green' : solverSession.verdict.tier === 'fish' ? 'red' : 'yellow') : 'unavailable'}
                coachTier={solverSession.verdict.tier}
                frequency={(solverSession.dynamic.step?.decision?.frequencies[solverSession.verdict.selected] ?? 0) * 100}
                action={solverSession.actions.at(-1)?.selected}
                position={solverSession.dynamic.heroPosition}
                street={solverSession.dynamic.step?.decision?.street ?? 'flop'}
                message={dynamicCoachMessage ?? coachStrategyMessage(
                  solverSession.verdict.tier,
                  solverSession.actions.at(-1)?.selected ?? '',
                  (solverSession.dynamic.step?.decision?.frequencies[solverSession.verdict.selected] ?? 0) * 100,
                  solverSession.actions.at(-1)?.options[solverSession.dynamic.step?.decision?.expected ?? -1] ?? '',
                  (solverSession.dynamic.step?.decision?.frequencies[solverSession.dynamic.step?.decision?.expected ?? -1] ?? 0) * 100,
                  solverSession.verdict.approximate,
                )}
                evActions={dynamicCoachEvRows || undefined}
                evLoss={dynamicCoachEvRows ? dynamicCoachEvLoss : undefined}
              />
              <KonorAIAsk context={{ street: solverSession.dynamic.step?.decision?.street ?? 'flop', action: solverSession.actions.at(-1)?.selected, board: shownBoard, pot: solverSession.dynamic.step?.decision?.pot ?? solverSession.dynamic.pot, position: solverSession.dynamic.heroPosition }} />
              </>
            )}

            {solverSession?.status === 'verdict' && solverSession.decision && solverSession.verdict && solverSession.play && (
              <>
              <div className="verdict">
                <button className="btn btn--primary verdict__next" onClick={continueSolver}>{t('Continue along solver line')}</button>
              </div>
              <KonorCoach hidden={modeRules.coachHiddenUntilEnd && !hand.ended}
                personalAdvice={personalAdvice}
                rating={solverSession.verdict.tier ? (solverSession.verdict.tier === 'shark' || solverSession.verdict.tier === 'barracuda' ? 'green' : solverSession.verdict.tier === 'fish' ? 'red' : 'yellow') : 'unavailable'}
                coachTier={solverSession.verdict.tier}
                frequency={solverSession.decision.probabilities[solverSession.verdict.selected] ?? 0}
                action={solverSession.actions.at(-1)?.selected}
                position={solverSession.spot?.heroPosition ?? hand.hero}
                street={solverSession.play.street}
                evActions={staticCoachRows}
                evLoss={staticCoachAssessment?.loss}
                message={staticCoachMessage ?? coachStrategyMessage(
                  solverSession.verdict.tier,
                  solverSession.actions.at(-1)?.selected ?? '',
                  solverSession.decision.probabilities[solverSession.verdict.selected] ?? 0,
                  solverSession.actions.at(-1)?.options[solverSession.decision.expected] ?? '',
                  solverSession.decision.probabilities[solverSession.decision.expected] ?? 0,
                  solverSession.verdict.approximate,
                )}
              />
              <KonorAIAsk context={{ street: solverSession.play.street, action: solverSession.actions.at(-1)?.selected, board: shownBoard, pot: solverSession.play.pot, position: solverSession.spot?.heroPosition ?? hand.hero }} />
              {postflopChartWeights && postflopChartWeights.size > 0 && (
                <section className="card" style={{ marginTop: 14 }}>
                  <div className="range-card__head">
                    <div className="range-card__title">
                      <h2>{t('Postflop solver range')}</h2>
                      <span>{solverSession.play.street} · {(solverSession.spot?.board ?? []).join(' ')}</span>
                    </div>
                  </div>
                  <p className="editor__help"><strong>{t('Data confidence')}:</strong> {t('Exact exported Solver node')} · {t('Exact combo frequencies from this solver node. Check and Call are grouped as continuing; Bet, Raise and All-in are grouped as aggression.')}</p>
                  <RangeGrid weights={postflopChartWeights} missingAsUnavailable />
                </section>
              )}
              {!postflopChartWeights && <p className="editor__help" role="status" style={{ marginTop: 12 }}>{t('Postflop solver unavailable for this hand.')}</p>}
              </>
            )}

            {solverSession?.status === 'complete' && (
              <div className="verdict">
                <strong>{solverSession.fallback ? t('Hand over.') : solverSession.dynamic ? t('Generated MTT hand complete.') : t('Solver line complete.')}</strong>
                {sidePots.length > 0 && <div className="editor__help" role="status"><strong>{language === 'ua' ? 'Розподіл банків' : 'Pot breakdown'}</strong>{sidePots.map((pot, index) => <span key={`${pot.cap}-${index}`} style={{ display: 'block' }}>{index === 0 ? (language === 'ua' ? 'Основний банк' : 'Main pot') : `${language === 'ua' ? 'Побічний банк' : 'Side pot'} ${index}`} · {pot.amount.toFixed(1)} BB · {language === 'ua' ? 'допущено' : 'eligible'}: {pot.eligible.join(', ')}</span>)}</div>}
                {sidePotSettlement && sidePots.length > 0 && (sidePotSettlement.pots.length > 0
                  ? <div className="editor__help" role="status"><strong>{language === 'ua' ? 'Підтверджені виплати' : 'Confirmed payouts'}</strong>{sidePotSettlement.pots.map((item, index) => <span key={`${item.pot.cap}-${index}`} style={{ display: 'block' }}>{index === 0 ? (language === 'ua' ? 'Основний банк' : 'Main pot') : `${language === 'ua' ? 'Побічний банк' : 'Side pot'} ${index}`} · {item.winners.join(', ')} · {Object.entries(item.shares).map(([id, amount]) => `${id} ${amount.toFixed(1)} BB`).join(', ')}</span>)}</div>
                  : <span className="editor__help" role="status">{language === 'ua' ? 'Виплату не підтверджено: бракує повного коректного борду або карт.' : 'Payout unresolved: a complete valid board or cards are unavailable.'}</span>)}
                <span>{solverSession.fallback
                  ? t(solverSession.fallback.terminal === 'showdown' ? 'The hand reached showdown.' : 'The hand ended with a fold.')
                  : solverSession.message ?? (solverSession.dynamic
                  ? solverSession.dynamic.step?.terminal?.kind === 'showdown'
                    ? t('The solver followed your choices to showdown. This trainer does not display the winner yet.')
                    : t('The solver followed your choices to a fold.')
                  : t('The training line reached the end of the exported river tree. This limited solver data does not calculate the showdown winner.'))}</span>
                <button className="btn btn--primary verdict__next" onClick={finalizeCurrentHand}>{t('Next hand')}</button>
              </div>
            )}

            {solverSession?.status === 'unsupported' && !modelFailure &&
              <p role="status">{language === 'ua' ? 'Відновлюємо роздачу…' : 'Resuming hand…'}</p>}

            {decision && !verdict && !hand.ended && (
              <>
                {preflopActionEvReady ? <div className={`actions decision-grid ${decisionGridClass(3)}`} style={{ marginTop: 16 }}>
                  {preflopEvActions.has('fold') && <button className="btn decision-button decision-button--fold" onClick={() => answer('fold')}>{t('Fold')}</button>}
                  {preflopEvActions.has('call') && <button className="btn decision-button decision-button--call" onClick={() => answer('call')}>{Math.max(...hand.seats.map((seat) => seat.streetCommitted)) <= (hero.streetCommitted ?? 0) ? t('Check') : t('Call')}</button>}
                  {preflopEvActions.has('raise') && <button className="btn decision-button decision-button--raise" onClick={() => answer('raise')}>{preflopAggressiveLabel}</button>}
                </div> : preflopModelLoading
                  ? <p role="status">{language === 'ua' ? 'Розраховуємо EV…' : 'Calculating EV…'}</p>
                  : <button className="btn" onClick={() => setModelRetry(value => value + 1)}>{language === 'ua' ? 'Повторити розрахунок' : 'Retry calculation'}</button>}
                <p className="editor__help">
                  {preflopModelResult ? (language === 'ua' ? 'Модельна оцінка в BB.' : 'Model EV in BB.')
                    : decision.strategyAvailable === false
                    ? (language === 'ua' ? 'Перевіреного EV для цієї гілки немає. Це рішення не оцінюється як помилка.' : 'Verified EV is unavailable for this branch. This decision is not graded.')
                    : t('Choose the action that best matches the {{type}} chart.', { type: rangeType.toUpperCase() })}
                </p>
              </>
            )}

            {verdict && (
              <>
                {adaptivePlan && <div className="verdict" role="status"><strong>{language === 'en' ? `KONOR noticed a repeated pattern in ${adaptivePlan.patternKey.replace(':', ' from ')}. Compare these hands with the chart and play the assigned situations.` : adaptivePlan.message}</strong><span>{adaptivePlan.errors}/{adaptivePlan.opportunities} {t('confirmed opportunities')} · {t('next situations')}: {adaptivePlan.similarSituationIds.length}</span><span>{t('Focus')}: {adaptivePlan.focusHands.join(', ')}</span>{adaptiveOutcome && <span>{language === 'en' ? (adaptiveOutcome === 'improved' ? 'Corrective practice is improving: recent exact decisions meet the target.' : 'Keep practicing this pattern: the recent exact decisions still need more consistency.') : (adaptiveOutcome === 'improved' ? 'Коригувальна практика покращується: останні точні рішення відповідають цілі.' : 'Продовжуй цю тему: останнім точним рішенням ще бракує стабільності.')}</span>}</div>}
                <KonorCoach hidden={modeRules.coachHiddenUntilEnd && !hand.ended}
                  personalAdvice={personalAdvice}
                  rating={verdict.grade === null ? 'unavailable' : verdict.grade === 'correct' ? 'green' : verdict.grade === 'partial' ? 'yellow' : 'red'}
                  coachTier={verdict.decision.strategyAvailable === false ? undefined : preflopEvAssessment?.tier ?? assessStrategyFrequency(verdict.decision.weights[verdict.action] * 100).tier}
                  frequency={verdict.decision.strategyAvailable === false ? undefined : verdict.decision.weights[verdict.action] * 100}
                  action={t(verdict.action[0].toUpperCase() + verdict.action.slice(1))}
                  position={verdict.decision.position}
                  street="preflop"
                  evUnavailable={!preflopEvRows && !preflopModelLoading}
                  evActions={preflopEvRows}
                  evLoss={preflopEvAssessment?.loss}
                  evSource={modelVerdictEv ? 'preflop-full-hand-model' : preflopEvRows ? 'all-in-equity' : undefined}
                  message={modelVerdictEv ? preflopEvMessage ?? '' : verdict.decision.strategyAvailable === false
                    ? (language === 'ua' ? 'Це легальна multiway-дія. Перевіреного стратегічного чарта для цієї кількості учасників поки немає, тому KONOR не оцінює рішення як помилку.' : 'This is a legal multiway action. No verified strategy chart exists for this number of participants yet, so KONOR does not grade the decision.')
                    : aiCoachAnswer ?? preflopEvMessage ?? coachStrategyMessage(
                      assessStrategyFrequency(verdict.decision.weights[verdict.action] * 100).tier,
                      t(verdict.action[0].toUpperCase() + verdict.action.slice(1)),
                      verdict.decision.weights[verdict.action] * 100,
                      t((Object.entries(verdict.decision.weights).sort(([, a], [, b]) => b - a)[0]?.[0] ?? 'call')[0].toUpperCase() + (Object.entries(verdict.decision.weights).sort(([, a], [, b]) => b - a)[0]?.[0] ?? 'call').slice(1)),
                      Math.max(...Object.values(verdict.decision.weights)) * 100,
                    )}
                />
                <div className="verdict">
                  <button
                    className="btn btn--primary verdict__next"
                    onClick={continueHand}
                    disabled={!!preflopReplay}
                  >
                    {preflopReplay ? t('Bots acting…') : hand.ended && !awaitingPostflop ? t('Next hand') : t('Continue')}
                  </button>
                </div>

                {chartWeights && (
                  <section className="card" style={{ marginTop: 14 }}>
                    <div className="range-card__head">
                      <div className="range-card__title">
                        <h2>{t('MTT Chart')}</h2>
                        <span>{verdict.decision.scenario} · {verdict.decision.effectiveStack} BB</span>
                      </div>
                    </div>
                    {preflopSituation && <p className="editor__help">{hero.hand} · {t('Chart frequencies are strategy guidance; mixed actions are acceptable when their frequency is above zero.')}</p>}
                    <RangeGrid weights={chartWeights} highlight={hero.hand} />
                  </section>
                )}
              </>
            )}

            {solverSession && ['checking', 'loading', 'bot', 'advancing'].includes(solverSession.status) && (
              <div className="actions actions--waiting" aria-live="polite">{solverSession.status === 'bot' ? t(solverSession.fallback ? 'Bots acting…' : 'Solver opponent is choosing an action…') : t('Loading the supported solver line…')}</div>
            )}

            {hand.ended && !verdict && !solverSession && !awaitingPostflop && !modelHand && (
              <div className="verdict">
                <strong>{t('Hand over.')}</strong>
                <span>{hand.endReason}{hand.unsupportedReason ? ` · ${hand.unsupportedReason}` : ''}</span>
                <button className="btn btn--primary verdict__next" onClick={finalizeCurrentHand}>{t('Next hand')}</button>
              </div>
            )}
          </>
        )}

        {!hand && !error && (
          <div className="actions actions--waiting">{t('Preparing hand…')}</div>
        )}
      </section>


      <details className="card play-settings">
        <summary>{t('Customize setup')}</summary>
        <div className="play-settings__content">
          <label className="field" style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <input type="checkbox" checked={soundEnabled} onChange={(event) => {
              const enabled = event.target.checked
              setSoundEnabled(enabled)
              try { window.localStorage.setItem('sharky-sound-enabled-v1', enabled ? '1' : '0') } catch { /* Optional preference. */ }
            }} />
            <span className="field__label" style={{ margin: 0 }}>{t('Table sounds')}</span>
          </label>
          <div className="field" style={{ marginBottom: 12 }}>
          <div className="field__label">{t('Players')}</div>
          <div className="actions">
            {PLAYER_COUNTS.map((count) => (
              <button
                key={count}
                className={`btn ${players === count ? 'btn--primary' : ''}`}
                onClick={() => {
                  setPlayers(count)
                  setSeat('random')
                  setHand(null)
                  setVerdict(null)
                  setSolverSession(null)
                  setFullHandScript(null)
                }}
              >
                {count}
              </button>
            ))}
          </div>
        </div>

        <div className="field" style={{ marginBottom: 12 }}>
          <div className="field__label">{t('Range type')}</div>
          <div className="actions">
            {(['gto', 'pto'] as const).map((type) => (
              <button
                key={type}
                className={`btn ${rangeType === type ? 'btn--primary' : ''}`}
                onClick={() => {
                  setRangeType(type)
                  setHand(null)
                  setVerdict(null)
                  setSolverSession(null)
                  setFullHandScript(null)
                }}
              >
                {type.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="field" style={{ marginBottom: 16 }}>
          <div className="field__label">{t('Your position')}</div>
          <select
            className="btn"
            value={seat}
            onChange={(event) => {
              setSeat(event.target.value as Position | 'random')
              setHand(null)
              setVerdict(null)
              setSolverSession(null)
              setFullHandScript(null)
            }}
          >
            <option value="random">{t('Random position')}</option>
            {positionsFor(players).map((position) => (
              <option key={position} value={position}>
                {POSITION_LABELS[position]}
              </option>
            ))}
          </select>
        </div>

        </div>
      </details>
    </>
  )
}
