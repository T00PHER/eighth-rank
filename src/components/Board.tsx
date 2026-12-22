import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Chessboard, defaultPieces, type ChessboardOptions } from 'react-chessboard'
import { COLORS } from '../config'
import type { Side } from '../content/types'
import { Chess, COLOR_NAMES, PIECE_NAMES, type PieceSymbol, type Square } from '../lib/chess'
import { useReducedMotion } from './hooks'

/**
 * picked: a square I've tapped. right, wrong, missed: after the answer. hint: the piece to move.
 * ring: something the text talks about.
 */
export type Mark = 'picked' | 'right' | 'wrong' | 'missed' | 'hint' | 'ring'

type Props = {
  fen: string
  side: Side
  /** The move that led here, shaded. */
  last?: string
  marks?: Record<string, Mark>
  /** Arrows such as "d1d4". */
  arrows?: string[]
  /** Given when I'm meant to move. */
  onMove?: (uci: string) => void
  /** Given when I'm meant to tap squares. */
  onTap?: (square: string) => void
}

const GLYPHS: Partial<Record<Mark, string>> = {
  right: 'M6 12.500l4 4 8-9',
  missed: 'M12 6v7.500M12 17.500v.1',
  wrong: 'M7 7l10 10M17 7L7 17',
}

/** A mark in the corner of a square. Wrong is the only solid white one. */
function Glyph({ mark }: { mark: Mark }) {
  const d = GLYPHS[mark]
  if (!d) return null
  return (
    <span className={`glyph ${mark}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={d} fill="none" stroke="currentColor" strokeWidth="3.400" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  )
}

/**
 * Straight arrows, on a board eight units wide. The library bends a knight's arrow into an L, and
 * the L often runs straight through a piece that has nothing to do with it.
 */
export function Arrows({ list, side }: { list: string[]; side: Side }) {
  const middle = (sq: string) => {
    const x = sq.charCodeAt(0) - 97
    const y = 8 - Number(sq[1])
    return side === 'w' ? [x + 0.5, y + 0.5] : [7.5 - x, 7.5 - y]
  }
  return (
    <svg className="board-arrows" viewBox="0 0 8 8" aria-hidden="true">
      {list.map((a) => {
        const [x, y] = middle(a.slice(0, 2))
        const [tx, ty] = middle(a.slice(2, 4))
        const long = Math.hypot(tx - x, ty - y) - 0.24
        const turn = (Math.atan2(ty - y, tx - x) * 180) / Math.PI
        return (
          <path
            key={a}
            transform={`translate(${x} ${y}) rotate(${turn})`}
            d={`M.26-.07H${long - 0.36}V-.22L${long} 0 ${long - 0.36}.22V.07H.26z`}
            fill={COLORS.card}
            stroke={COLORS.white}
            strokeWidth=".035"
            strokeLinejoin="round"
          />
        )
      })}
    </svg>
  )
}

/** Where everything stands, for screen readers. */
function describe(chess: Chess) {
  const list = (color: Side) =>
    chess
      .board()
      .flat()
      .filter((p) => p?.color === color)
      .map((p) => `${PIECE_NAMES[p!.type]} ${p!.square}`)
      .join(', ')
  return `Chess board. ${COLOR_NAMES[chess.turn()]} to move. White: ${list('w')}. Black: ${list('b')}.`
}

export function Board({ fen, side, last, marks = {}, arrows = [], onMove, onTap }: Props) {
  const still = useReducedMotion()
  const [from, setFrom] = useState<string | null>(null)
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null)
  const [cursor, setCursor] = useState<string | null>(null)
  const id = useRef(`board-${Math.random().toString(36).slice(2, 8)}`).current
  const chess = useMemo(() => new Chess(fen), [fen])
  const active = !!onMove || !!onTap

  const letGo = () => {
    setFrom(null)
    setPromo(null)
  }
  useEffect(letGo, [fen, onMove === undefined])

  const targets = useMemo(
    () => (from && onMove ? chess.moves({ square: from as Square, verbose: true }).map((m) => m.to as string) : []),
    [from, chess, !!onMove],
  )
  const mine = (sq: string | null) => !!sq && chess.get(sq as Square)?.color === side && chess.turn() === side

  /** Plays a move if it's legal. Promotions ask for a piece first. */
  function attempt(a: string, b: string): boolean {
    const legal = chess.moves({ square: a as Square, verbose: true }).filter((m) => m.to === b)
    if (!onMove || !legal.length) return false
    if (legal.some((m) => m.promotion)) {
      setPromo({ from: a, to: b })
      return false
    }
    setFrom(null)
    onMove(a + b)
    return true
  }

  function press(square: string) {
    if (promo) return letGo()
    if (onTap) return onTap(square)
    if (!onMove) return
    if (from && attempt(from, square)) return
    setFrom(from !== square && mine(square) ? square : null)
  }

  /** Arrow keys walk the board and Enter presses a square. */
  function onKeyDown(e: KeyboardEvent) {
    const step = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]
    if (step) {
      e.preventDefault()
      const now = cursor ?? (side === 'w' ? 'e2' : 'e7')
      const way = side === 'w' ? 1 : -1
      const file = Math.min(7, Math.max(0, now.charCodeAt(0) - 97 + step[0] * way))
      const row = Math.min(8, Math.max(1, Number(now[1]) + step[1] * way))
      setCursor(String.fromCharCode(97 + file) + row)
    } else if ((e.key === 'Enter' || e.key === ' ') && cursor) {
      e.preventDefault()
      e.stopPropagation()
      press(cursor)
    } else if (e.key === 'Escape') letGo()
  }

  const lastSquares = last ? [last.slice(0, 2), last.slice(2, 4)] : []
  const options: ChessboardOptions = {
    id,
    position: fen,
    boardOrientation: side === 'w' ? 'white' : 'black',
    // A mark in the corner of an edge square pokes out a little, and must not be cut off. The color
    // is for Safari, which can leave a hairline between two squares when they aren't whole pixels.
    boardStyle: { overflow: 'visible', backgroundColor: COLORS.boardDark },
    lightSquareStyle: { backgroundColor: COLORS.boardLight },
    darkSquareStyle: { backgroundColor: COLORS.boardDark },
    lightSquareNotationStyle: NOTE_ON_LIGHT,
    darkSquareNotationStyle: NOTE_ON_DARK,
    alphaNotationStyle: { ...NOTE, bottom: '3%', right: '6%' },
    numericNotationStyle: { ...NOTE, top: '3%', left: '6%' },
    animationDurationInMs: 220,
    showAnimations: !still,
    allowDragging: !!onMove,
    allowDrawingArrows: false,
    dragActivationDistance: 6,
    canDragPiece: ({ square }) => mine(square),
    onPieceDrag: ({ square }) => setFrom(square),
    onPieceDrop: ({ sourceSquare, targetSquare }) => !!targetSquare && attempt(sourceSquare, targetSquare),
    onSquareClick: ({ square }) => press(square),
    squareRenderer: ({ square, children }) => {
      const mark = marks[square]
      const classes = [
        'sq',
        lastSquares.includes(square) && 'last',
        from === square && 'from',
        cursor === square && 'cursor',
        mark && `m-${mark}`,
        targets.includes(square) && (chess.get(square as Square) ? 'take' : 'to'),
      ]
      return (
        <div className={classes.filter(Boolean).join(' ')}>
          {children}
          {mark && <Glyph mark={mark} />}
        </div>
      )
    },
  }

  return (
    <div
      className={active ? 'board active' : 'board'}
      data-fen={fen}
      data-side={side}
      role={active ? 'application' : 'img'}
      aria-label={describe(chess)}
      tabIndex={active ? 0 : undefined}
      onKeyDown={active ? onKeyDown : undefined}
      onBlur={() => setCursor(null)}
    >
      <Chessboard options={options} />
      {arrows.length > 0 && <Arrows list={arrows} side={side} />}
      {promo && (
        // Tapping beside the four pieces takes the move back.
        <div className="promo" role="dialog" aria-label="Promote to" onClick={(e) => e.target === e.currentTarget && letGo()}>
          {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((p) => {
            const Art = defaultPieces[`${side}${p.toUpperCase()}`]
            return (
              <button
                key={p}
                aria-label={PIECE_NAMES[p]}
                onClick={() => {
                  letGo()
                  onMove?.(promo.from + promo.to + p)
                }}
              >
                <Art />
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

const NOTE: CSSProperties = {
  position: 'absolute',
  fontSize: 'clamp(9px, 2.600cqw, 13px)',
  fontWeight: 700,
  lineHeight: 1,
  userSelect: 'none',
}
const NOTE_ON_LIGHT: CSSProperties = { color: '#3f6f7e' }
const NOTE_ON_DARK: CSSProperties = { color: COLORS.white }
