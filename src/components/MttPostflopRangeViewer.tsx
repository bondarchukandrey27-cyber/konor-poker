'use client'

import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import { HAND_GRID } from '@/lib/hands'
import { getMttSolverChanceCards, getMttSolverNode, solverActionToken, MTT_SOLVER_SPOT, type SolverNode } from '@/lib/solver'
import { aggregatePostflopRange, aggregateSparsePostflopRange } from '@/lib/postflopRangeData'
import { useLanguage } from '@/lib/i18n'
import { loadMttFullHand, loadMttFullHandIndex, type MttFullHandIndex } from '@/lib/mttFullHands'
import { collectSparsePostflopRanges, type SparseRangeNode } from '@/lib/mttSparseRange'
import { classifyPostflopTexture } from '@/lib/postflopTexture'

export type ViewerStreet = 'preflop' | 'flop' | 'turn' | 'river'

interface Props {
  street: Exclude<ViewerStreet, 'preflop'>
  onStreetChange: (street: ViewerStreet) => void
}

const cardToken = /^[2-9TJQKA][cdhs]$/i

function amountLabel(node: SolverNode, index: number, t: (key: string) => string): string {
  const action = node.actions[index]
  if (!action) return ''
  if (action.amount !== undefined) return `${t(action.kind)} ${action.amount.toFixed(2)} BB`
  return t(action.kind[0].toUpperCase() + action.kind.slice(1))
}

export function MttPostflopRangeViewer({ street, onStreetChange }: Props) {
  const { t } = useLanguage()
  const [line, setLine] = useState('')
  const [node, setNode] = useState<SolverNode | null>(null)
  const [cards, setCards] = useState<string[]>([])
  const [viewPosition, setViewPosition] = useState<'BTN' | 'BB'>('BB')
  const [source, setSource] = useState<'dense' | 'archive'>('dense')
  const [archiveIndex, setArchiveIndex] = useState<MttFullHandIndex | null>(null)
  const [sparseNodes, setSparseNodes] = useState<SparseRangeNode[]>([])
  const [archiveFlop, setArchiveFlop] = useState(MTT_SOLVER_SPOT.board.join(' '))
  const [selectedBoard, setSelectedBoard] = useState('')
  const [selectedPosition, setSelectedPosition] = useState('')
  const [selectedPotType, setSelectedPotType] = useState('')
  const [selectedPot, setSelectedPot] = useState('')
  const [selectedLine, setSelectedLine] = useState('')
  const [selectedHand, setSelectedHand] = useState('')
  const [archiveLoading, setArchiveLoading] = useState(false)
  const [archiveError, setArchiveError] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    Promise.all([getMttSolverNode(line), getMttSolverChanceCards(line)])
      .then(([nextNode, nextCards]) => {
        if (cancelled) return
        setNode(nextNode)
        setCards(nextCards)
        setLoading(false)
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(reason instanceof Error ? reason.message : 'Could not load solver data')
          setLoading(false)
        }
      })
    return () => { cancelled = true }
  }, [line])

  useEffect(() => {
    if (source !== 'archive' || archiveIndex) return
    let cancelled = false
    setArchiveLoading(true)
    loadMttFullHandIndex().then((index) => {
      if (cancelled) return
      setArchiveIndex(index)
      setArchiveLoading(false)
      const flops = [...new Set(index.hands.filter((item) => !item.allInPreflop).map((item) => item.board.slice(0, 3).join(' ')))].sort()
      if (!flops.includes(archiveFlop) && flops[0]) setArchiveFlop(flops[0])
    }).catch((reason: unknown) => {
      if (!cancelled) {
        setArchiveError(reason instanceof Error ? reason.message : 'Could not load MTT hand archive')
        setArchiveLoading(false)
      }
    })
    return () => { cancelled = true }
  }, [source, archiveIndex, archiveFlop])

  useEffect(() => {
    if (source !== 'archive' || !archiveIndex || !archiveFlop) return
    let cancelled = false
    setArchiveLoading(true)
    setArchiveError('')
    const entries = archiveIndex.hands.filter((item) => !item.allInPreflop && item.board.slice(0, 3).join(' ') === archiveFlop)
    Promise.all(entries.map((entry) => loadMttFullHand(entry.id))).then((hands) => {
      if (cancelled) return
      setSparseNodes(collectSparsePostflopRanges(hands))
      setSelectedBoard('')
      setSelectedPosition('')
      setSelectedPotType('')
      setSelectedLine('')
      setArchiveLoading(false)
    }).catch((reason: unknown) => {
      if (!cancelled) {
        setArchiveError(reason instanceof Error ? reason.message : 'Could not load sampled MTT strategies')
        setArchiveLoading(false)
      }
    })
    return () => { cancelled = true }
  }, [source, archiveIndex, archiveFlop])

  const range = useMemo(() => node ? aggregatePostflopRange(node) : new Map(), [node])
  const archiveFlops = archiveIndex ? [...new Set(archiveIndex.hands.filter((item) => !item.allInPreflop).map((item) => item.board.slice(0, 3).join(' ')))].sort() : []
  const sparseBoards = [...new Map(sparseNodes.map((item) => [item.board.join(' '), item.board])).entries()]
  const activeSparseBoard = sparseBoards.find(([key]) => key === selectedBoard)?.[0] ?? sparseBoards[0]?.[0] ?? ''
  const boardNodes = sparseNodes.filter((item) => item.board.join(' ') === activeSparseBoard)
  const sparsePositions = [...new Set(boardNodes.map((item) => item.position))].sort()
  const activeSparsePosition = sparsePositions.includes(selectedPosition) ? selectedPosition : sparsePositions[0] ?? ''
  const positionNodes = boardNodes.filter((item) => item.position === activeSparsePosition)
  const potTypes = [...new Set(positionNodes.map((item) => item.potType))].sort()
  const activePotType = potTypes.some((item) => item === selectedPotType) ? selectedPotType : potTypes[0] ?? ''
  const potTypeNodes = positionNodes.filter((item) => item.potType === activePotType)
  const potOptions = [...new Set(potTypeNodes.map((item) => item.pot))].sort((a, b) => a - b)
  const activePot = potOptions.includes(Number(selectedPot)) ? Number(selectedPot) : potOptions[0]
  const potNodes = potTypeNodes.filter((item) => item.pot === activePot)
  const lines = potNodes
  const activeSparseNode = lines.find((item) => item.id === selectedLine) ?? lines[0]
  const sparseRange = useMemo(() => aggregateSparsePostflopRange(activeSparseNode?.samples ?? []), [activeSparseNode])
  const lineTokens = line ? line.split(',') : []
  const board = [...MTT_SOLVER_SPOT.board, ...lineTokens.filter((token) => cardToken.test(token))]
  const displayedStreet = source === 'archive' ? activeSparseNode?.street ?? street : node?.street === 'turn' || node?.street === 'river' ? node.street : street
  const isChance = !node && cards.length > 0
  const texture = classifyPostflopTexture(board)

  function selectHand(hand: string) {
    setSelectedHand(current => current === hand ? '' : hand)
  }

  function handKeyDown(event: KeyboardEvent<HTMLDivElement>, hand: string) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      selectHand(hand)
    }
  }

  function chooseAction(index: number) {
    if (!node) return
    const action = node.actions[index]
    if (!action) return
    setLine((current) => [...current.split(',').filter(Boolean), solverActionToken(action)].join(','))
  }

  function chooseCard(card: string) {
    setLine((current) => [...current.split(',').filter(Boolean), card].join(','))
    onStreetChange(street === 'flop' ? 'turn' : 'river')
  }

  return <div className="mtt-postflop-viewer">
    <section className="card range-card">
      <div className="range-card__head">
        <div className="range-card__title"><h2>{t('MTT Range Viewer')}</h2><span>{t('Real solver strategy · one exported MTT spot')}</span></div>
      </div>
      <div className="field">
        <div className="field__label">{t('Street')}</div>
        <div className="actions" role="tablist" aria-label={t('Street')}>
          {(['preflop', 'flop', 'turn', 'river'] as ViewerStreet[]).map((item) => <button key={item} className={`btn ${item === street ? 'btn--primary' : ''}`} role="tab" aria-selected={item === street} onClick={() => onStreetChange(item)}>{t(item[0].toUpperCase() + item.slice(1))}</button>)}
        </div>
      </div>
      <div className="field">
        <div className="field__label">{t('Range data')}</div>
        <div className="actions">
          <button className={`btn ${source === 'dense' ? 'btn--primary' : ''}`} onClick={() => setSource('dense')}>{t('Complete saved Solver spot')}</button>
          <button className={`btn ${source === 'archive' ? 'btn--primary' : ''}`} onClick={() => setSource('archive')}>{t('Sampled MTT Full Hands')}</button>
        </div>
        <p className="notes" role="status" aria-live="polite"><strong>{t('Data confidence')}:</strong> {source === 'dense' ? t('Exact exported Solver node') : t('Sparse archived observations')} · {source === 'dense' ? t('Exact frequencies are available for the supported line.') : t('Frequencies describe saved observations and are not a complete range.')}</p>
      </div>
      {source === 'dense' && <>
      <div className="field">
        <div className="field__label">{t('Supported situation')}</div>
        <p>{t('BTN vs BB · heads-up single-raised pot · 17 BB effective · 5.5 BB flop pot · GTO')}</p>
        <p>{t('A complete postflop range is available only for Q♠ J♥ 2♥ in this exact spot. Use Sampled MTT Full Hands for recorded strategies on other boards; those ranges are sparse.')}</p>
      </div>
      <div className="field">
        <label className="field__label" htmlFor="postflop-position">{t('Position')}</label>
        <select id="postflop-position" className="input" value={viewPosition} onChange={(event) => setViewPosition(event.target.value as 'BTN' | 'BB')}>
          <option value="BTN">BTN / IP</option><option value="BB">BB / OOP</option>
        </select>
        <span className="muted">{t('The saved strategy is shown only when this position is the player to act in the selected line.')}</span>
      </div>
      </>}
      {source === 'archive' && <>
        <div className="field">
          <label className="field__label" htmlFor="archive-flop">{t('Flop board')}</label>
          <select id="archive-flop" className="input" value={archiveFlop} onChange={(event) => setArchiveFlop(event.target.value)}>
            {archiveFlops.map((flop) => <option key={flop} value={flop}>{flop}</option>)}
          </select>
          <span className="muted">{t('Only non-all-in hands with saved postflop Solver decisions are included.')}</span>
        </div>
        {archiveLoading && <div className="empty">{t('Loading saved MTT hand strategies…')}</div>}
        {archiveError && <div className="empty" role="alert">{t('Could not load saved MTT strategies.')}</div>}
        {!archiveLoading && !archiveError && archiveIndex && sparseNodes.length > 0 && <>
          <div className="field">
            <label className="field__label" htmlFor="archive-board">{t('Board and street')}</label>
            <select id="archive-board" className="input" value={activeSparseBoard} onChange={(event) => setSelectedBoard(event.target.value)}>
              {sparseBoards.map(([boardKey]) => <option key={boardKey} value={boardKey}>{boardKey} · {boardKey.split(' ').length === 3 ? t('Flop') : boardKey.split(' ').length === 4 ? t('Turn') : t('River')}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="field__label" htmlFor="archive-position">{t('Acting position')}</label>
            <select id="archive-position" className="input" value={activeSparsePosition} onChange={(event) => setSelectedPosition(event.target.value)}>
              {sparsePositions.map((position) => <option key={position} value={position}>{position}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="field__label" htmlFor="archive-pot-type">{t('Pot type')}</label>
            <select id="archive-pot-type" className="input" value={activePotType} onChange={(event) => setSelectedPotType(event.target.value)}>
              {potTypes.map((potType) => <option key={potType} value={potType}>{t(potType === '3-bet' ? '3-bet pot' : 'Single-raised')}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="field__label" htmlFor="archive-pot">{t('Pot size')}</label>
            <select id="archive-pot" className="input" value={activePot ?? ''} onChange={(event) => setSelectedPot(event.target.value)}>
              {potOptions.map((pot) => <option key={pot} value={pot}>{pot.toFixed(2)} BB</option>)}
            </select>
          </div>
          <div className="field">
            <label className="field__label" htmlFor="archive-line">{t('Previous action line')}</label>
            <select id="archive-line" className="input" value={activeSparseNode?.id ?? ''} onChange={(event) => setSelectedLine(event.target.value)}>
              {lines.map((item) => <option key={item.id} value={item.id}>{item.line.length ? item.line.join(' → ') : t('No postflop actions before this node')}</option>)}
            </select>
          </div>
          <p className="notes">{t('Sparse saved samples: only hands present in the archived deals are shown. This is not a complete range for the selected spot.')}</p>
        </>}
      </>}
      <div className="field">
        <div className="field__label">{t('Board')}</div>
        <div className="actions">{board.map((card) => <span className="card" key={card}>{card}</span>)}</div>
        {texture.length > 0 && <span className="muted" role="status" aria-live="polite">{t('Board texture')}: {texture.map((item) => t(item)).join(' · ')}</span>}
      </div>
      {line && <div className="field"><div className="field__label">{t('Action line')}</div><code>{line.split(',').join(' → ')}</code><button className="btn" onClick={() => { setLine(''); onStreetChange('flop') }}>{t('Restart from flop')}</button></div>}
      {source === 'dense' && loading && <div className="empty">{t('Loading Solver range…')}</div>}
      {source === 'dense' && error && <div className="empty" role="alert">{t('Could not load Solver data.')}</div>}
      {source === 'dense' && !loading && !error && node && (
        <>
          <div className="field"><strong>{t('{{street}} · {{position}} to act', { street: t(displayedStreet[0].toUpperCase() + displayedStreet.slice(1)), position: node.player === 0 ? 'BB / OOP' : 'BTN / IP' })}</strong><span> · {node.combos.length} {t('Solver combos')}</span></div>
          {viewPosition === (node.player === 0 ? 'BB' : 'BTN') ? <div className="grid" role="grid" aria-label={t('Postflop hand frequencies')}>
            {HAND_GRID.flat().map((hand) => {
              const data = range.get(hand.label)
              const actionColors = ['var(--fold)', 'var(--call)', 'var(--raise)', '#8f79bd', '#5596a6']
              let cursor = 0
              const background = data ? `conic-gradient(${node.actions.map((_, index) => {
                const start = cursor
                cursor += data.frequencies[index] * 100
                return `${actionColors[index % actionColors.length]} ${start}% ${cursor}%`
              }).join(', ')})` : 'var(--surface-2, #1c2935)'
              const description = data ? node.actions.map((_, index) => `${amountLabel(node, index, t)} ${(data.frequencies[index] * 100).toFixed(1)}%`).join(' · ') : t('No Solver combos in this hand class')
              return <div key={hand.label} role="gridcell" tabIndex={0} onClick={() => selectHand(hand.label)} onKeyDown={(event) => handKeyDown(event, hand.label)} className={`cell${hand.kind === 'pair' ? ' cell--pair' : ''}${selectedHand === hand.label ? ' cell--active' : ''}`} style={{ background, opacity: data ? 1 : 0.28 }} title={data ? `${hand.label} · ${data.combos} ${t('combos')} · ${description}` : `${hand.label} · ${description}`} aria-label={`${hand.label}: ${description}`}>
                {hand.label}
              </div>
            })}
          </div> : <div className="empty">{t('This position is not acting in the selected line. Follow the Solver actions to its next decision.')}</div>}
          {selectedHand && <div className="field" role="status"><strong>{t('Selected hand')}: {selectedHand}</strong>{range.get(selectedHand) ? <div className="actions">{node.actions.map((action, index) => <span className="btn" key={`${action.kind}-${index}`}>{amountLabel(node, index, t)} · {(range.get(selectedHand)!.frequencies[index] * 100).toFixed(1)}%</span>)}</div> : <p className="muted">{t('No Solver combos in this hand class')}</p>}</div>}
          <div className="notes"><strong>{t('Chart legend')}:</strong> <span className="badge" style={{ background: 'var(--fold)' }}>Fold</span> <span className="badge" style={{ background: 'var(--call)' }}>Call</span> <span className="badge" style={{ background: 'var(--raise)' }}>Bet / Raise</span> · {t('Available combinations')}<p>{t('Each cell averages the exported Solver frequencies across its actual suit combinations. Unlisted hands are shown as unavailable, not as a zero-frequency action.')}</p></div>
          <div className="field"><div className="field__label">{t('Solver actions')}</div><div className="actions">
            {node.actions.map((action, index) => {
              const frequency = node.combos.length ? node.combos.reduce((sum, _, slot) => sum + node.strategy[index * node.combos.length + slot] / 65535, 0) / node.combos.length : 0
              return <button key={`${action.kind}-${action.amount ?? ''}`} className="btn" onClick={() => chooseAction(index)}>{amountLabel(node, index, t)} · {(frequency * 100).toFixed(1)}%</button>
            })}
          </div></div>
        </>
      )}
      {source === 'dense' && !loading && !error && !node && isChance && <div className="field"><div className="field__label">{t('Choose the next board card')}</div><div className="actions">{cards.map((card) => <button className="btn" key={card} onClick={() => chooseCard(card)}>{card}</button>)}</div></div>}
      {source === 'dense' && !loading && !error && !node && !isChance && <div className="empty">{t('No saved Solver continuation exists for this action line.')}</div>}
      {source === 'archive' && !archiveLoading && !archiveError && activeSparseNode && <>
        <div className="field"><strong>{t('{{street}} · {{position}} · {{pot}} BB pot', { street: t(activeSparseNode.street[0].toUpperCase() + activeSparseNode.street.slice(1)), position: activeSparseNode.position, pot: activeSparseNode.pot.toFixed(2) })}</strong><span> · {activeSparseNode.samples.length} {t('observations')}</span></div>
        <div className="grid" role="grid" aria-label={t('Sparse postflop hand frequencies')}>
          {HAND_GRID.flat().map((hand) => {
            const data = sparseRange.get(hand.label)
            const actionColors = ['var(--fold)', 'var(--call)', 'var(--raise)', '#8f79bd', '#5596a6']
            let cursor = 0
            const background = data ? `conic-gradient(${activeSparseNode.actions.map((_, index) => {
              const start = cursor
              cursor += data.frequencies[index] * 100
              return `${actionColors[index % actionColors.length]} ${start}% ${cursor}%`
            }).join(', ')})` : 'var(--surface-2, #1c2935)'
            const description = data ? activeSparseNode.actions.map((action, index) => `${t(action.kind)}${action.amount_to ? ` ${action.amount_to.toFixed(2)} BB` : ''} ${(data.frequencies[index] * 100).toFixed(1)}%`).join(' · ') : t('Not observed in saved hands')
            return <div key={hand.label} role="gridcell" tabIndex={0} onClick={() => selectHand(hand.label)} onKeyDown={(event) => handKeyDown(event, hand.label)} className={`cell${hand.kind === 'pair' ? ' cell--pair' : ''}${selectedHand === hand.label ? ' cell--active' : ''}`} style={{ background, opacity: data ? 1 : 0.2 }} title={data ? `${hand.label} · ${data.combos} ${t('combos')} · ${data.observations} ${t('observations')} · ${description}` : `${hand.label} · ${description}`} aria-label={`${hand.label}: ${description}`}>{hand.label}</div>
          })}
        </div>
        {selectedHand && <div className="field" role="status"><strong>{t('Selected hand')}: {selectedHand}</strong>{sparseRange.get(selectedHand) ? <div className="actions">{activeSparseNode.actions.map((action, index) => <span className="btn" key={`${action.kind}-${index}`}>{t(action.kind)}{action.amount_to ? ` ${action.amount_to.toFixed(2)} BB` : ''} · {(sparseRange.get(selectedHand)!.frequencies[index] * 100).toFixed(1)}%</span>)}</div> : <p className="muted">{t('Not observed in saved hands')}</p>}</div>}
        <div className="notes"><strong>{t('Chart legend')}:</strong> <span className="badge" style={{ background: 'var(--fold)' }}>Fold</span> <span className="badge" style={{ background: 'var(--call)' }}>Call</span> <span className="badge" style={{ background: 'var(--raise)' }}>Bet / Raise</span> · {t('Available combinations')}</div>
        <div className="field"><div className="field__label">{t('Sampled strategy')}</div><div className="actions">{activeSparseNode.actions.map((action, index) => {
          const frequency = activeSparseNode.samples.reduce((sum, sample) => sum + (sample.frequencies[index] ?? 0), 0) / activeSparseNode.samples.length
          return <span className="btn" key={`${action.kind}-${index}`}>{t(action.kind)}{action.amount_to ? ` ${action.amount_to.toFixed(2)} BB` : ''} · ${(frequency * 100).toFixed(1)}%</span>
        })}</div></div>
      </>}
      {source === 'archive' && !archiveLoading && !archiveError && sparseNodes.length === 0 && archiveIndex && <div className="empty">{t('No postflop Solver decisions are saved for this flop.')}</div>}
    </section>
  </div>
}
