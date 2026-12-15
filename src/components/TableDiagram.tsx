import { useEffect, useId, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { POSITION_LABELS, positionsFor, type PlayerCount, type Position } from '@/lib/positions'
import type { SidePot } from '@/lib/postflopBetting'
import { clubPortraitUri } from '@/lib/clubPortrait'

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
const H = 416
const CX = W / 2
const CY = 195
const RX = 194
const RY = 126

// Keep chips outside the five-card lane and the central pot label.
function wagerPoint(angle: number): [number, number] {
  let x = CX + RX * .88 * Math.cos(angle)
  let y = CY + RY * .77 * Math.sin(angle)
  if (y >= CY-72 && y <= CY+52 && Math.abs(x-CX)<170) {
    if (Math.abs(x-CX)>95) x = CX + Math.sign(x-CX)*174
    else y = CY + (Math.sin(angle)<0 ? -82 : 65)
  }
  return [x,y]
}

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
const artId = useId().replace(/[^a-zA-Z0-9_-]/g, '')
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
    const [bx, by] = wagerPoint(seat.angle)
    if (newBet > oldBet) {
      nextFlights.push({ id: ++flightId.current, from: [seat.x, seat.y], to: [bx, by], kind: allIn?.has(position) ? 'all-in' : 'bet', moving: false })
    } else if (newBet < oldBet && street !== 'preflop' && prior.street !== street) {
      nextFlights.push({ id: ++flightId.current, from: [bx, by], to: [CX, CY-50], kind: 'collect', moving: false })
    }
  }
  if (winner && winner !== prior.winner && winner !== 'split') {
    const seat = seatPoint(winner)
    if (seat) nextFlights.push({ id: ++flightId.current, from: [CX, CY-50], to: [seat.x, seat.y], kind: 'payout', moving: false })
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
      <radialGradient id={`${artId}-felt`} cx="50%" cy="42%" r="70%">
        <stop offset="0%" stopColor="#287e79" />
        <stop offset="72%" stopColor="#1c5c65" />
        <stop offset="100%" stopColor="#15394c" />
      </radialGradient>
      <linearGradient id={`${artId}-rail`} x1="0" x2="0" y1="0" y2="1">
        <stop offset="0%" stopColor="#cfb77b" />
        <stop offset="48%" stopColor="#8e7956" />
        <stop offset="100%" stopColor="#514a43" />
      </linearGradient>
      <pattern id={`${artId}-texture`} width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 8L8 0" stroke="#d8f6e9" strokeOpacity=".055" strokeWidth=".7"/></pattern>
    </defs>
    <ellipse cx={CX} cy={CY} rx={RX + 10} ry={RY + 10} fill="none" stroke="#516582" strokeOpacity=".45" strokeWidth="5" />
    <ellipse className="cyber-table-rail" cx={CX} cy={CY} rx={RX + 5} ry={RY + 5} fill={`url(#${artId}-rail)`} stroke="#d6c18e" strokeWidth={1} />
    <ellipse cx={CX} cy={CY} rx={RX} ry={RY} fill={`url(#${artId}-felt)`} stroke="#6ab7b0" strokeWidth={1.5} />
    <ellipse cx={CX} cy={CY} rx={RX-4} ry={RY-4} fill={`url(#${artId}-texture)`} pointerEvents="none"/>
    <ellipse cx={CX} cy={CY} rx={RX-13} ry={RY-13} fill="none" stroke="#a8d2bd" strokeOpacity=".23"/>
    {winner && winner !== 'split' && <ellipse className="table-winner-ring" cx={CX} cy={CY} rx={RX - 5} ry={RY - 5} fill="none" stroke="var(--ok)" strokeWidth={2} />}

    {pot !== undefined && (
      <g className="club-pot"><rect x={CX-79} y={CY-66} width={158} height={29} rx={10} fill="#15384b" stroke="#76aca8" strokeOpacity=".75"/><text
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
      </text></g>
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
            <rect x={x} y={CY - 29} width={cardWidth} height={72} rx={7} fill="#f2f8ff" stroke="#becddd" strokeWidth={1.2} />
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
      const bet = bets[position]
      const stack = stacks?.[position]
      const labelBelow = Math.sin(angle) >= 0
      const compactSeat = players >= 8
      const nameFont = compactSeat ? 10 : 11
      const labelHalf = compactSeat ? 32 : 38

      const [bx, by] = wagerPoint(angle)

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
              r={24}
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
            r={21}
            fill={seatName ? `hsl(${(seatName.charCodeAt(0) * 37) % 360} 32% 22%)` : '#141519'}
            stroke={isVillain ? 'var(--villain)' : isHero ? 'var(--accent)' : '#3a3b41'}
            strokeWidth={isHero || isVillain ? 2.5 : 1.5}
          />

          {(seatName || isHero) && (() => {
            const reaction = avatarReactionForAction({ winner: winner === position, folded: isFolded, acting: position === acting, label })
            const name = isHero ? 'Hero' : seatName!
            return <g className="club-avatar-frame">
              <image href={clubPortraitUri(name, reaction)} x={x-22} y={y-22} width={44} height={44} className="club-avatar-art" aria-hidden="true"/>
              <rect x={x-22} y={y-22} width={44} height={44} rx={9} fill="none" stroke={winner === position ? '#e3c37c' : position === acting ? '#85d7c4' : isHero ? '#91bbed' : '#7693ad'} strokeWidth={position === acting || winner === position ? 2.7 : 1.5}/>
            </g>
          })()}

          {!seatName && !isHero && <text x={x} y={y+4} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--text)">{POSITION_LABELS[position]}</text>}
          {(seatName || isHero || stack !== undefined) && <g className="club-seat-label">
            <rect x={x-labelHalf} y={labelBelow ? y+25 : y-62} width={2*labelHalf} height={35} rx={7} fill="#152c45" stroke={isHero ? '#80addb' : '#4d7188'} strokeOpacity=".9"/>
            <text x={x} y={labelBelow ? y+38 : y-49} textAnchor="middle" fontSize={nameFont} fontWeight={750} fill="#edf4fb">{isHero ? (language === 'ua' ? 'Ти' : 'You') : seatName ?? POSITION_LABELS[position]}</text>
            <text x={x} y={labelBelow ? y+53 : y-34} textAnchor="middle" fontSize={compactSeat ? 9 : 10} fontWeight={650} fill={isHero ? '#a8d0f0' : '#c4d1df'}>{stack === undefined ? POSITION_LABELS[position] : `${POSITION_LABELS[position]} · ${formatBet(Math.max(0,stack))}`}</text>
          </g>}
          {label && <text x={x} y={labelBelow ? y+73 : y+34} textAnchor="middle" fontSize={10} fontWeight={700} fill={isFolded ? '#a7b7cd' : '#f0d7a2'}>{label}</text>}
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
                x={bx}
                y={by + 19}
                textAnchor="middle"
                fontSize={11}
                fontWeight={600}
                fill="var(--text)"
              >
                {formatBet(bet)}
              </text>
              <circle
                cx={bx}
                cy={by}
                r={7}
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
