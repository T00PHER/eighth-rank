# How a lesson is written

One file, `src/content/lessons/<id>.ts`. The types and their comments are in `src/content/types.ts`.

```ts
import type { Lesson } from '../types'

const lesson: Lesson = { id: 'n1', about: '…', reading: [], short: [], concepts: [], guided: [] }
export default lesson
```

## Positions

Leave `fen` empty and say where the position comes from. `npm run fens` plays it out and fills it in.

```ts
fen: '',
from: 'e4 e5 Nf3',              // moves from the start
from: 'puzzle uviK0',           // a Lichess puzzle after the opponent's first move
from: 'puzzle uviK0 +2',        // two moves further into its solution
from: 'puzzle uviK0 -',         // before the opponent's first move
from: 'puzzle uviK0 then Kf8 Qh7',
```

Beside it: `side` (whose side the learner is on), and if wanted `arrows: ['c6d4']` and `marks: ['d4']`. An arrow starts on a piece.

## The parts

| Part | What the checker wants |
| --- | --- |
| `reading` | 300 to 500 words at Pawn, up to 650 at Knight, 780 at Bishop, 900 from Rook. Two or three boards. The last block is `do`: one thing for the next real game |
| `short` | the one-minute version, 60 to 200 words |
| `concepts` | five, each with at least three questions and a second explanation. Two thirds of the questions use a board that isn't in the reading. At least three concepts have no multiple choice |
| `guided` | six to eight positions, easy to hard |
| `playouts` | optional: won positions to finish against the engine |

```ts
// A board in the reading
{ id: 'pin', kind: 'board', fen: '', from: '…', side: 'w', arrows: ['f3e5'], caption: '…',
  check: [{ attackers: { e5: { white: ['f3'], black: ['c6'] } }, pinned: ['c6'], trade: { Nxe5: 1 } }] }

// Tap the squares. Rules: attackers, attacks, targets, hit, undefended, steps (his king), stalemates (my piece), list
{ id: 'n1-spot-1', kind: 'tap', fen: '', from: '…', side: 'b', marks: ['d5'], ask: '…', answer: ['c3', 'c4'],
  rule: { type: 'attackers', of: 'd5', color: 'w' }, why: '…' }

// Play a move. `accept` holds every move within 200 centipawns of the best
{ id: 'n1-play-1', kind: 'play', fen: '', from: '…', side: 'b', ask: '…', accept: ['c6d4'], why: '…',
  wrong: { Bg4: '…' }, check: [{ reply: { Bg4: 'Qd3' } }] }

// Only checkmate counts
{ …, mate: true, accept: ['d1h5'] }

// Multiple choice. The right option comes first, and each wrong one is a mistake people really make
{ id: 'n1-count-1', kind: 'choice', …, options: ['Two', { text: 'One', wrong: 'That misses …' }, { text: 'Three', wrong: '…' }], why: '…', check: […] }

// The same idea a second way, on a simpler board
secondWay: { fen: '', from: '…', side: 'w', arrows: [], text: '…', check: […] }

// A guided position
{ id: 'n1-g1', fen: '', from: '…', side: 'w', say: '…',
  steps: [{ accept: ['h3g4'], right: { hxg4: '…' }, wrong: { Nd4: '…' }, then: 'Qxg4', check: [{ reply: { Nd4: 'Bxf3' } }] }] }
```

A guided position can have several steps. Every step but the last needs exactly one accepted move and `then`, a reply within 50 centipawns of the engine's best. Later steps need their own `say`.

## Check lines

Each claim in the text gets one. They are about the board beside the text, unless you add `from` (another position) or `after` (moves played from it).

`attackers` `pinned` `attacks` `canMove` `on` `legalMoves` `accept` `counts {keep, lose}` `keeps` `loses` `mates` `state` (checkmate, stalemate, check, quiet) `reply` `material` `trade` `verdict` (white, black, level)

- A pinned piece that can't really capture is listed under `pinned` too.
- Every wrong move with its own text needs its `reply`.
- A move in the text has to be legal in a position the text is about. If it isn't on the board shown, add a check line that reaches it with `from` or `after`.
- "The knight on d4" is compared with the board shown. If the piece is already gone, say what happened: "just took a pawn and landed on e4".

## When a position is refused

A move that falls 200 to 300 centipawns behind makes the position unclear: find another one. The same goes for a question where the accepted moves don't all fit the point you're making.

## Lengths

The texts have limits, so the board, the coach and the button fit on an iPhone without scrolling. They're in `FIT` in `scripts/check-content.ts`. Use curly apostrophes (’).

## Colors and pieces

A lesson never says "the blue squares". Say light and dark squares.
