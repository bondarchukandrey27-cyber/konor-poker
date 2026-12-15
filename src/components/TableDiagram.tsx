import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { POSITION_LABELS, positionsFor, type PlayerCount, type Position } from '@/lib/positions'
import type { SidePot } from '@/lib/postflopBetting'
import { cyberPortrait } from '@/lib/cyberPortraits'
import { avatarTraitsFor } from '@/lib/avatarTraits'

interface Props {
players: PlayerCount
hero: Position
villain?: Position
bets: Partial<Record<Position, number>>
stacks?: Partial<Record<Position, number>>
acting?: Position
folded?: ReadonlySet<Position>
labels?: Partial<Record<Position, string>>
seatNames?: Partial<Record<Position, string>>
fixedSeatLayout?: boolean
pot?: number
street?: string
board?: readonly string[]
animationKey?: number
winner?: Position | 'split'
allIn?: ReadonlySet<Position>
sidePots?: readonly SidePot[]
clickable?: ReadonlySet<Position>
selected?: Position
onSeatClick?: (position: Position) => void
language?: 'ua' | 'en'
}

const W = 480
const H = 388
const CX = W / 2
const CY = 185
const RX = 194
const RY = 121

export type AvatarReaction = 'proud' | 'folded' | 'allin' | 'aggressive' | 'focused' | 'calm'

export function avatarReactionForAction(input: { winner?: boolean; folded?: boolean; acting?: boolean; label?: string }): AvatarReaction {
  const label = (input.label ?? '').toLowerCase()
  if (input.winner) return 'proud'
  if (input.folded || label.includes('fold') || label.includes('пас')) return 'folded'
  if (label.includes('all-in') || label.includes('олл')) return 'allin'
  if (label.includes('raise') || label.includes('рейз')) return 'aggressive'
  if (input.acting) return 'focused'
  return 'calm'
}

function chipColor(position: Position, amount: number): string {
if (position === 'SB' && amount === 0.5) return '#e04b4b'
if (position === 'BB' && amount === 1) return '#3b6fd8'
return '#8e8e96'
}

function formatBet(amount: number): string {
return Number.isInteger(amount) ? String(amount) : amount.toFixed(1).replace(/.0$/, '')
}

export function TableDiagram({
players,
hero,
villain,
bets,
stacks,
acting,
folded,
labels,
seatNames,
fixedSeatLayout = false,
pot,
street = 'preflop',
board = [],
animationKey = 0,
winner,
allIn,
sidePots = [],
clickable,
selected,
onSeatClick,
language = 'en',
}: Props) {
const order = positionsFor(players)
const heroIdx = order.indexOf(hero)
const [flights, setFlights] = useState<Array<{ id: number; from: [number, number]; to: [number, number]; kind: string; moving: boolean }>>([])
const flightId = useRef(0)
const flightTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
const previous = useRef<{ bets: Partial<Record<Position, number>>; pot: number; street: string; animationKey: number; folded: string; winner?: Position | 'split' } | null>(null)

const seats = order.map((position, i) => {
// In tournament mode the visual seat is independent from poker position: hero is always bottom-center.
const k = fixedSeatLayout
  ? (i - heroIdx + order.length) % order.length
  : (i - heroIdx + order.length) % order.length
const angle = Math.PI / 2 + (k * 2 * Math.PI) / order.length

return {
  position,
  angle,
  x: CX + RX * Math.cos(angle),
  y: CY + RY * Math.sin(angle),
}

})

useEffect(() => {
  const prior = previous.current
  const foldedKey = [...(folded ?? [])].sort().join(',')
  previous.current = { bets: { ...bets }, pot: pot ?? 0, street, animationKey, folded: foldedKey, winner }
  if (!prior || prior.animationKey !== animationKey) {
    setFlights([])
    return
  }

  const nextFlights: typeof flights = []
  const seatPoint = (position: Position) => seats.find((seat) => seat.position === position)
  for (const position of order) {
    const seat = seatPoint(position)
    if (!seat) continue
    const oldBet = prior.bets[position] ?? 0
    const newBet = bets[position] ?? 0
    const bx = CX + RX * 0.86 * Math.cos(seat.angle)
    const by = CY + RY * 0.84 * Math.sin(seat.angle)
    if (newBet > oldBet) {
      nextFlights.push({ id: ++flightId.current, from: [seat.x, seat.y], to: [bx, by], kind: allIn?.has(position) ? 'all-in' : 'bet', moving: false })
    } else if (newBet < oldBet && street !== 'preflop' && prior.street !== street) {
      nextFlights.push({ id: ++flightId.current, from: [bx, by], to: [CX, CY], kind: 'collect', moving: false })
    }
  }
  if (winner && winner !== prior.winner && winner !== 'split') {
    const seat = seatPoint(winner)
    if (seat) nextFlights.push({ id: ++flightId.current, from: [CX, CY], to: [seat.x, seat.y], kind: 'payout', moving: false })
  }
  if (foldedKey !== prior.folded) {
    for (const position of order) {
      if ((folded?.has(position) ?? false) && !prior.folded.split(',').includes(position)) {
        const seat = seatPoint(position)
        if (seat) nextFlights.push({ id: ++flightId.current, from: [seat.x, seat.y], to: [seat.x + Math.cos(seat.angle) * 24, seat.y + Math.sin(seat.angle) * 24], kind: 'fold', moving: false })
      }
    }
  }
  if (nextFlights.length === 0) return

  if (flightTimer.current) clearTimeout(flightTimer.current)
  setFlights(nextFlights)
  const frame = window.requestAnimationFrame(() => {
    setFlights((current) => current.map((flight) => ({ ...flight, moving: true })))
  })
  flightTimer.current = setTimeout(() => setFlights([]), 850)
  return () => {
    window.cancelAnimationFrame(frame)
    if (flightTimer.current) clearTimeout(flightTimer.current)
  }
}, [bets, pot, street, animationKey, folded, winner, allIn, players, hero])

return (
<div className="table-wrap">
<svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={language === 'ua' ? `Стіл на ${players} гравців, герой ${hero}` : `Table with ${players} players, hero ${hero}`}>
    <defs>
      <radialGradient id="table-felt" cx="50%" cy="42%" r="70%">
        <stop offset="0%" stopColor="#124c65" />
        <stop offset="72%" stopColor="#092b43" />
        <stop offset="100%" stopColor="#06111f" />
      </radialGradient>
      <linearGradient id="table-rail" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0%" stopColor="#62dcff" />
        <stop offset="48%" stopColor="#155787" />
        <stop offset="100%" stopColor="#8a5cff" />
      </linearGradient>
    </defs>
    <ellipse cx={CX} cy={CY} rx={RX + 10} ry={RY + 10} fill="none" stroke="#7650ee" strokeOpacity=".35" strokeWidth="5" />
    <ellipse className="cyber-table-rail" cx={CX} cy={CY} rx={RX + 5} ry={RY + 5} fill="url(#table-rail)" stroke="#53d8ff" strokeWidth={1} />
    <ellipse cx={CX} cy={CY} rx={RX} ry={RY} fill="url(#table-felt)" stroke="var(--accent)" strokeWidth={1.5} />
    {winner && winner !== 'split' && <ellipse className="table-winner-ring" cx={CX} cy={CY} rx={RX - 5} ry={RY - 5} fill="none" stroke="var(--ok)" strokeWidth={2} />}

    {pot !== undefined && (
      <text
        key={pot}
        className="table-pot"
        x={CX}
        y={CY - 43}
        textAnchor="middle"
        fontSize={17}
        fontWeight={800}
        fill="var(--text)"
      >
        {language === 'ua' ? 'Банк' : 'Pot'} {formatBet(pot)}bb
      </text>
    )}

{board.length > 0 && (
      <g className="table-board" aria-label={language === 'ua' ? `Борд: ${board.join(' ')}` : `Board: ${board.join(' ')}`}>
        {board.slice(0, 5).map((card, index) => {
          // Five cards fit in the central lane; on a 365px table each is about 42px.
          const cardWidth = 55
          const gap = 5
          const start = CX - ((Math.min(board.length, 5) * cardWidth + (Math.min(board.length, 5) - 1) * gap) / 2)
          const x = start + index * (cardWidth + gap)
          return <g key={`${card}-${index}`} className="table-board-card" style={{ '--board-delay': `${index * 45}ms` } as CSSProperties}>
            <rect x={x} y={CY - 29} width={cardWidth} height={72} rx={7} fill="#f2f8ff" stroke="#5ddcff" strokeWidth={1.2} />
            <text x={x + cardWidth / 2} y={CY - 1} textAnchor="middle" fontSize={23} fontWeight={850} fill={/[♥♦hd]$/i.test(card) ? '#c9284f' : '#101c2b'}>{card.slice(0, -1)}</text>
            <text x={x + cardWidth / 2} y={CY + 28} textAnchor="middle" fontSize={27} fontWeight={700} fill={/[♥♦hd]$/i.test(card) ? '#c9284f' : '#101c2b'}>{({ h: '♥', d: '♦', s: '♠', c: '♣' } as Record<string,string>)[card.slice(-1).toLowerCase()] ?? card.slice(-1)}</text>
          </g>
        })}
      </g>
    )}

    {seats.map(({ position, angle, x, y }, i) => {
      const isHero = position === hero
      const isVillain = position === villain
      const isFolded = folded?.has(position) ?? false
      const isClickable = (clickable?.has(position) ?? false) && !!onSeatClick
      const isSelected = position === selected
      const label = labels?.[position]
      const seatName = seatNames?.[position]
      const portrait = cyberPortrait(seatName)
      const bet = bets[position]
      const stack = stacks?.[position]
      const labelBelow = Math.sin(angle) >= 0

      const bx = CX + RX * 0.86 * Math.cos(angle)
    const by = CY + RY * 0.84 * Math.sin(angle)

      const dx = CX + RX * 0.86 * Math.cos(angle - 0.55)
      const dy = CY + RY * 0.84 * Math.sin(angle - 0.55)

      return (
        <g
          key={position}
          opacity={isFolded && !isSelected ? 0.35 : 1}
          className={`seat${isClickable ? ' seat--clickable' : ''}${isFolded ? ' seat--folded' : ''}${position === acting ? ' seat--acting' : ''}${winner === position ? ' seat--winner' : ''}${allIn?.has(position) ? ' seat--all-in' : ''}`}
          role={isClickable ? 'button' : undefined}
          tabIndex={isClickable ? 0 : undefined}
          aria-label={isClickable ? (language === 'ua' ? `Показати нотси й діапазон ${POSITION_LABELS[position]}` : `Show notes and range for ${POSITION_LABELS[position]}`) : undefined}
          aria-pressed={isClickable ? isSelected : undefined}
          onClick={isClickable ? () => onSeatClick(position) : undefined}
          onKeyDown={
            isClickable
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onSeatClick(position)
                  }
                }
              : undefined
          }
        >
          {position === acting && (
            <circle
              cx={x}
              cy={y}
              r={22}
              fill="none"
              stroke="var(--accent)"
              strokeWidth={2}
              className="seat-pulse"
            />
          )}

          {!isFolded && (
            <g key={`${animationKey}-${position}`} className="dealt-card-backs" aria-hidden="true" style={{ '--deal-delay': `${i * 32}ms` } as CSSProperties}>
              <rect x={x - 30 * Math.cos(angle) - 5} y={y - 30 * Math.sin(angle) - 6} width={8} height={12} rx={1.5} fill="#233c59" stroke="#91a7c4" strokeWidth={0.7} transform={`rotate(-12 ${x - 26 * Math.cos(angle)} ${y - 24 * Math.sin(angle)})`} />
              <rect x={x - 23 * Math.cos(angle) - 5} y={y - 23 * Math.sin(angle) - 6} width={8} height={12} rx={1.5} fill="#304d6e" stroke="#c1d0df" strokeWidth={0.7} transform={`rotate(8 ${x - 19 * Math.cos(angle)} ${y - 18 * Math.sin(angle)})`} />
            </g>
          )}

          {isSelected && (
            <circle
              cx={x}
              cy={y}
              r={22}
              fill="none"
              stroke="var(--text)"
              strokeWidth={1.5}
              strokeDasharray="3 3"
            />
          )}

          <circle
            cx={x}
            cy={y}
            r={17}
            fill={seatName ? `hsl(${(seatName.charCodeAt(0) * 37) % 360} 32% 22%)` : '#141519'}
            stroke={isVillain ? 'var(--villain)' : isHero ? 'var(--accent)' : '#3a3b41'}
            strokeWidth={isHero || isVillain ? 2.5 : 1.5}
          />

          {portrait ? <image href={portrait} x={x - 22} y={y - 22} width={44} height={44} className="cyber-seat-portrait" preserveAspectRatio="xMidYMid slice" /> : seatName && (() => {
            const traits = avatarTraitsFor(seatName)
            const reaction = avatarReactionForAction({ winner: winner === position, folded: isFolded, acting: position === acting, label: labels?.[position] })
            return <g aria-hidden="true" opacity=".98" className={reaction === 'allin' || reaction === 'aggressive' || reaction === 'folded' || reaction === 'proud' ? 'avatar-reaction' : undefined}>
              <path d={`M ${x - 10} ${y + 13} Q ${x} ${y + 1} ${x + 10} ${y + 13} Z`} fill={traits.shirt} />
              <path d={`M ${x - 3.2} ${y + 6} v 5 h 6 v -5`} fill={traits.skin} />
              {traits.face === 'angular'
                ? <path d={`M ${x - 7.4} ${y - 7} Q ${x - 8} ${y + 3} ${x} ${y + 7} Q ${x + 8} ${y + 3} ${x + 7.4} ${y - 7} Q ${x} ${y - 11} ${x - 7.4} ${y - 7} Z`} fill={traits.skin} />
                : <ellipse cx={x} cy={y - 2} rx={traits.face === 'round' ? 8 : 7.4} ry={traits.age === 'mature' ? 8.8 : 8.2} fill={traits.skin} />}
              {traits.hairStyle === 0 && <path d={`M ${x - 7.5} ${y - 4} Q ${x - 5} ${y - 12} ${x + 4} ${y - 10} Q ${x + 8} ${y - 8} ${x + 7} ${y - 2} Q ${x + 3} ${y - 7} ${x - 7.5} ${y - 4} Z`} fill={traits.hair} />}
              {traits.hairStyle === 1 && <path d={`M ${x - 8} ${y - 5} Q ${x - 6} ${y - 13} ${x} ${y - 12} Q ${x + 7} ${y - 13} ${x + 8} ${y - 4} L ${x + 5} ${y - 6} Q ${x} ${y - 9} ${x - 6} ${y - 5} Z`} fill={traits.hair} />}
              {traits.hairStyle === 2 && <path d={`M ${x - 8} ${y - 5} Q ${x - 11} ${y - 12} ${x - 3} ${y - 13} Q ${x + 7} ${y - 14} ${x + 8} ${y - 3} L ${x + 5} ${y - 7} Q ${x} ${y - 4} ${x - 8} ${y - 5} Z`} fill={traits.hair} />}
              {traits.hairStyle === 3 && <path d={`M ${x - 8} ${y - 5} Q ${x - 7} ${y - 14} ${x + 1} ${y - 13} Q ${x + 9} ${y - 11} ${x + 7} ${y - 3} Q ${x + 2} ${y - 8} ${x - 8} ${y - 5} Z`} fill={traits.hair} />}
              <ellipse cx={x - 2.8} cy={y - 2.5} rx="1.9" ry="1.25" fill="#f7f1e7" />
              <ellipse cx={x + 2.8} cy={y - 2.5} rx="1.9" ry="1.25" fill="#f7f1e7" />
              <circle cx={x - 2.8} cy={y - 2.5} r=".75" fill={traits.eye} />
              <circle cx={x + 2.8} cy={y - 2.5} r=".75" fill={traits.eye} />
              <path d={`M ${x - 5} ${y - 5} Q ${x - 2.8} ${y - 6.2} ${x - .8} ${y - 5}`} fill="none" stroke={traits.hair} strokeWidth=".8" strokeLinecap="round" />
              <path d={`M ${x + .8} ${y - 5} Q ${x + 2.8} ${y - 6.2} ${x + 5} ${y - 5}`} fill="none" stroke={traits.hair} strokeWidth=".8" strokeLinecap="round" />
              <path d={`M ${x} ${y - 1.5} l -1 3 h 2`} fill="none" stroke="#8f5f48" strokeWidth=".55" strokeLinecap="round" />
              <path d={reaction === 'proud'
                ? `M ${x - 3} ${y + 1} Q ${x} ${y + 4.5} ${x + 3} ${y + 1}`
                : reaction === 'folded'
                  ? `M ${x - 3} ${y + 3} Q ${x} ${y + 1} ${x + 3} ${y + 3}`
                  : reaction === 'aggressive' || reaction === 'allin'
                    ? `M ${x - 3} ${y + 3} Q ${x} ${y + 1} ${x + 3} ${y + 3}`
                    : reaction === 'focused'
                    ? `M ${x - 3} ${y + 2.5} H ${x + 3}`
                    : `M ${x - 3} ${y + 1.5} Q ${x} ${y + 3.5} ${x + 3} ${y + 1.5}`}
                fill="none" stroke="#18202b" strokeWidth=".8" strokeLinecap="round" />
              {traits.accessory === 'glasses' && <path d={`M ${x - 6} ${y - 3} h 5 m 2 0 h 5`} stroke="#202b3b" strokeWidth="1.3" />}
              {traits.accessory === 'earring' && <circle cx={x + 7} cy={y + 2} r="1.3" fill="#f2c94c" />}
              {traits.accessory === 'cap' && <path d={`M ${x - 8} ${y - 9} Q ${x} ${y - 14} ${x + 8} ${y - 8} L ${x + 4} ${y - 7} Q ${x - 1} ${y - 10} ${x - 8} ${y - 9} Z`} fill="#263c69" />}
              {traits.accessory === 'scarf' && <path d={`M ${x - 7} ${y + 7} Q ${x} ${y + 10} ${x + 7} ${y + 7}`} fill="none" stroke="#e0ae4e" strokeWidth="1.8" />}
              {traits.beard && <path d={`M ${x - 4} ${y + 3} Q ${x} ${y + 7} ${x + 4} ${y + 3}`} fill="none" stroke={traits.hair} strokeWidth="2.2" />}
            </g>
          })()}

          <text
            x={x}
            y={y + 4}
            textAnchor="middle"
            fontSize={11}
            fontWeight={700}
            fill="var(--text)"
          >
            {!seatName && POSITION_LABELS[position]}
          </text>

          {seatName && <text x={x} y={y + 14} textAnchor="middle" fontSize={6.5} fontWeight={700} fill="var(--muted)">{POSITION_LABELS[position]}</text>}

          {seatName && <text x={x} y={labelBelow ? y - 25 : y + 28} textAnchor="middle" fontSize={11} fontWeight={750} fill="var(--text)">{seatName}</text>}

          {label && (
            <text
              x={x}
              y={labelBelow ? y + 32 : y - 24}
              textAnchor="middle"
              fontSize={9}
              fontWeight={600}
              fill={isFolded ? 'var(--muted)' : 'var(--text)'}
            >
              {label}
            </text>
          )}

          {stack !== undefined && (
            <text
              x={x}
              y={labelBelow ? y + 49 : y - 38}
              textAnchor="middle"
              fontSize={12}
              fontWeight={750}
              fill="var(--accent)"
            >
              {formatBet(Math.max(0, stack))}bb
            </text>
          )}

          {position === 'BTN' && (
            <g>
              <circle cx={dx} cy={dy} r={6} fill="#f2c94c" />
              <text
                x={dx}
                y={dy + 3}
                textAnchor="middle"
                fontSize={7}
                fontWeight={700}
                fill="#1b1b1b"
              >
                D
              </text>
            </g>
          )}

          {bet !== undefined && (
            <g>
              <text
                className="seat-wager"
                x={bx - 7}
                y={by + 4}
                textAnchor="end"
                fontSize={11}
                fontWeight={600}
                fill="var(--text)"
              >
                {formatBet(bet)}
              </text>
              <circle
                cx={bx + 2}
                cy={by}
                r={6}
                fill={chipColor(position, bet)}
                stroke="#fff"
                strokeWidth={1}
                strokeDasharray="2 2"
              />
            </g>
          )}
        </g>
      )
    })}
  </svg>
  <div className="table-chip-flights" aria-hidden="true">
    {flights.map((flight) => (
      <span
        key={flight.id}
        className={`table-chip-flight table-chip-flight--${flight.kind}${flight.moving ? ' table-chip-flight--moving' : ''}`}
        style={{ left: `${(flight.moving ? flight.to[0] : flight.from[0]) / W * 100}%`, top: `${(flight.moving ? flight.to[1] : flight.from[1]) / H * 100}%` }}
      ><i /><i /><i /></span>
    ))}
  </div>
  {sidePots.length > 1 && <details className="cyber-sidepots">
    <summary>{language === 'ua' ? 'Побічні банки' : 'Side pots'} · {sidePots.length}</summary>
    {sidePots.map((sidePot, index) => <div key={`${sidePot.cap}-${index}`}>{index === 0 ? (language === 'ua' ? 'Основний' : 'Main') : `${language === 'ua' ? 'Побічний' : 'Side'} ${index}`} · {formatBet(sidePot.amount)} BB · {sidePot.eligible.join('/')}</div>)}
  </details>}
</div>

)
}
