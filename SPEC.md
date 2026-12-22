# Eighth Rank: my chess trainer

> **Changes since this was written.** These win over anything below.
>
> - **21 December 2026, colors:** Sand `#CAB5A7`, Forest `#0F4454` and white. They replace royal blue, navy and red everywhere in this file. "Blue" below now means Forest, and "red means this needs you" is now a solid white badge with an ×, or with a word.
> - **22 December 2026, an opponent:** "I also want you to put an AI inside of this app that will play me as an opponent. and will play like a normal person at the same level that I am." This adds a fifth tab, Play. It replaces the sentence near the end that leaves out playing against the computer, and "the four tabs" now means five.
> - **22 December 2026, the placement test:** "I want a screen between the last move and the next lesson. I should do my last move then it should give me a check or something, then you can press a button that says next or something." Every puzzle now ends with a check or the answer, and a Next button. It replaces "no right or wrong until the end" below.
> - **22 December 2026, updates:** "make sure that when you update I don't lose my progress". Every update is now rehearsed with progress in the app before it's published.
> - **22 December 2026, Home:** "the home screen is not that easy to navigate I also want more visuals". Home is now one page from top to bottom: the next step with its picture, then a picture for each of the other tabs. It replaces the row that scrolls sideways and the number tiles under "Look and feel". Recent sessions moved to Progress.
> - **22 December 2026, public code:** my chess.com ratings and number of games are taken out of this file, because this repository can be read by anyone.

Build me a personal chess trainer that runs on my iPhone and my MacBook. The working title is **Eighth Rank**, after the row where a pawn promotes.

I'm a beginner on chess.com. *(My ratings and number of games were here.)* My goal is to become a master.

You're my teacher as well as the developer. You write every reading, question and piece of coaching, and the app delivers them as I go.

What I want:

- Every practice starts with a reading, then questions about it. If I can't answer them accurately, I can't move on to the lesson.
- A coach that teaches me move by move.
- A test at the start that finds my rank, and lessons that adjust from there.
- A climb from Pawn to King as I practice.
- My progress saved, always.
- The look and feel of the chess.com app, in royal blue with some white and a little red, that keeps me motivated to practice.

## How to work

1. Save this file in the project as `SPEC.md`. Write a `CLAUDE.md` with the rules later sessions must keep: the gate, no chess from memory, the colors, and what's finished so far.
2. Build Phases 1 and 2 (near the end of this file), then stop and hand it to me.
3. Make reasonable choices without asking. Log each one in `DECISIONS.md` with a line on why.
4. Ask me first only if something costs money, makes anything public, or could erase my progress.
5. Commit after each phase. If you run out of room partway, write what's left in `CLAUDE.md` so a new session can carry on.
6. Don't tell me something works until you've run it.

## The lesson loop

Each lesson has four stages, always in this order: **Reading → Questions → Guided lesson → Practice.**

One function decides when a stage opens, and every screen and link goes through it. A typed URL, a refresh, the back button or reopening the app must never get me past a stage. There's no skip button, and any shortcut you use for testing stays out of the finished app.

### Reading (2 to 4 minutes)

- 300 to 500 words at Pawn, up to 900 by Rook. One idea per lesson, two or three boards, plain words. Explain a chess term the first time it appears.
- End with one thing to do in my next real game.
- The questions open once every part of the reading has been on screen.

### Questions (the gate)

- Each lesson teaches five concepts. Write at least three different questions for each concept, and show me one per concept.
- At least two of the three use a position that isn't in the reading, so I have to understand it and can't just remember it.
- At least three of the five concepts are answered on the board, by tapping squares or playing a move. The rest are multiple choice, where each wrong option is a mistake a beginner really makes.
- The reading is closed while I answer. If I go back to it, I get a new set of questions.
- **I pass when I've answered all five concepts correctly.**
- When I miss one, tell me why my answer was wrong, show me the paragraph that covers it, then ask a different question on the same concept.
- If I miss three or more of the first five, send me back to the whole reading and start again with new questions.
- If I miss the same concept three times, explain it a second way with a simpler position before asking again. If a concept runs out of questions, bring back the one I saw longest ago with its options shuffled.
- No waiting period, no lost streak and no limit on tries. It should be strict without feeling like a punishment.

### Guided lesson (the coach)

- Six to eight positions, from easy to hard. I play the moves and the coach teaches me as I go.
- Right move: one sentence on why it works.
- Wrong move: play the opponent's best reply on the board so I see the cost, explain it in a sentence or two, take it back and let me try again. After two misses, highlight the piece to move. After three, show the answer and save the position for review.
- Some lessons end by playing a position out against the engine, such as checkmating with king and queen, where stalemate counts as a miss.
- The coach is direct and specific, and names the pieces and squares. No empty praise.

### Practice

- Ten puzzles or drills on the lesson's theme. Puzzles sit about 200 points below my rating in that skill, so I solve roughly three in four.
- The lesson is done when I've solved 7 of my last 10 on the first try. Until then, keep serving new ones.
- A missed puzzle comes back after 1, 3, 7 and 21 days. Missing it again restarts the count.

The Puzzles tab follows the same rule: a theme opens only after I've passed its questions.

## The placement test

- It's the first thing I do, right after the Home Screen step under "Saving my progress". Ask for my chess.com rapid rating (I can leave it blank), then give me 24 puzzles: 5 on hanging pieces and defense, 5 checkmates, 5 forks, pins and skewers, 4 harder tactics and 5 endgames, mixed together.
- No clock, no hints, and no right or wrong until the end. "I don't know" is a button and counts as a miss. I can pause and come back.
- Tell me up front that missing half or more is normal, because each puzzle is picked to match the level I've shown so far.
- Estimate my rating with a Bayesian update. Start at 1000 with a standard deviation of 400, use the standard Elo curve with 4% allowed for lucky guesses and 4% for slips, and pick each puzzle at the current estimate. My result is the final estimate minus half its standard deviation.
- Lichess ratings run higher than chess.com's at my level, so never place me more than one rank above what my chess.com rating suggests, and never above Rook.
- If I place above Pawn, ask me two questions from each lesson I'd be skipping. Any lesson where I miss one goes on my path first.
- Show me my rank, my rating with its likely range, a bar for each skill (marked as an early estimate), and which lesson comes first and why.
- If my rank's lessons aren't written yet, say so, tell me to run `/next-lessons` (see Phase 2), and give me the Pawn lessons and puzzles in the meantime.
- I can retake it once a month. A retake can raise my rank but never lower it.

### How the lessons adjust after that

- Keep a rating for each of the five skills and one overall. Only my first try at a Lichess puzzle changes a rating. Drills don't, because nobody has measured how hard they are.
- Start the Pawn rank with lessons 1 to 3 in order. After that, the next lesson is the one that covers my weakest skill.
- If I fall below 60% in a skill over my last 20 puzzles, add a refresher before the next lesson: a one-minute version of that reading, two questions I haven't seen and ten puzzles. Write the short versions along with the lessons.

## Ranks

| Rank | My rating in the app | Rough chess.com rapid | Lessons |
| --- | --- | --- | --- |
| Pawn | under 1000 | under 700 | 7 |
| Knight | 1000 to 1299 | 700 to 1099 | 14 |
| Bishop | 1300 to 1599 | 1100 to 1499 | 14 |
| Rook | 1600 to 1899 | 1500 to 1849 | 21 |
| Queen | 1900 to 2199 | 1850 to 2199 | 21 |
| King | 2200 and up | a real 2200 US Chess rating | open-ended |

These cut-offs are starting guesses. Keep every number in one settings file so we can tune them. My rating in the app uses Lichess's puzzle scale, so never call it a chess.com rating.

**The path.** Draw each rank as a column of the chessboard, bottom to top: seven lessons on the first seven squares and the promotion exam on the eighth. My piece moves up a square with each lesson I finish. This column is the centerpiece of the design, so put your effort here and keep everything around it quiet. Ranks with 14 or 21 lessons have two or three columns, and the earlier ones end in a ten-puzzle checkpoint.

**The promotion exam** opens when the rank's lessons are done and my rating has reached the bottom of the next rank. It's five questions from the rank's lessons and ten puzzles rated 100 to 250 points below that mark. I pass with 4 of 5 questions and 7 of 10 puzzles. If the lessons are done but my rating isn't there yet, fill my day with puzzles in my weakest skills and show how many points are left. If I fail, show me my two weakest skills, give me ten puzzles in each, and let me try again.

Ranks never go down. Ratings can.

**King needs a real 2200 US Chess rating**, the mark for National Master. I'll enter it myself when I get there. Puzzles alone can't earn it, and the app should say so.

## The lessons

The Learn tab shows the whole ladder from Pawn to King, with future lessons listed by name but locked.

**Pawn** (write all seven now)

1. See the whole board: what each piece attacks, and how to read squares and moves. *Practice:* "tap every square this piece attacks" drills.
2. Is it really free? Counting attackers and defenders. *Practice:* `hangingPiece` puzzles.
3. The blunder check: checks, captures and threats, theirs first, before every move. *Practice:* "which of these moves loses a piece?" drills, plus `defensiveMove` puzzles.
4. Good trades and bad trades: what pieces are worth, and trading when you're ahead. *Practice:* "good trade, bad trade or even?" drills.
5. Checkmate in one: back rank, queen with support, two rooks. *Practice:* `mateIn1` puzzles.
6. The first ten moves: center, develop, castle, and stopping the four-move checkmate. *Practice:* "which move follows the opening rules?" drills, plus `attackingF2F7` puzzles.
7. Finish the game: two-rook mate, king and queen mate, and avoiding stalemate. *Practice:* play-outs against the engine from random winning positions, plus "is this stalemate?" drills.

Build the drills from real positions, and work out every answer with chess.js and Stockfish.

**Knight** (names only for now)

- Column 1: forks; pins; skewers; discovered attacks and double check; removing the defender; back-rank and smothered mates; mate in two
- Column 2: king and pawn endgames; racing a passed pawn; king and rook mate; the Italian Game as White; answering 1.e4 with 1...e5; answering 1.d4 with 1...d5; reviewing a game you lost

**Bishop** (names only)

- Column 1: choosing candidate moves; seeing three moves ahead; deflection and decoys; overloaded pieces; in-between moves; attacking the castled king; finding the only defense
- Column 2: weak squares and outposts; good and bad bishops; open files and the seventh rank; isolated, doubled and backward pawns; creating a passed pawn; the Lucena and Philidor rook endgames; trading into a won endgame

**Rook, Queen and King** (topics only)

- Rook: rook endgames in depth; pawn structures and their plans; a full opening repertoire; using the clock
- Queen: deep calculation; stopping the opponent's plan; exchange sacrifices; complex endgames; converting small advantages
- King: studying master games by guessing the next move; analyzing my own tournament games; preparing for rated events

## No chess from memory

This rule matters more than any feature. You can write chess that sounds right and is wrong: illegal positions, missed captures, "winning" moves that lose.

- Nothing about a position comes from memory. Puzzles come from the Lichess puzzle database, which holds about 6 million rated puzzles and is free to use (CC0). Positions for readings and questions come from those puzzles or from short legal games played out in chess.js.
- Every claim about a position gets a machine-checkable line beside it: who attacks what, who defends it, whether it's mate, which moves keep material.
- `npm run check:content` recomputes all of them with chess.js and Stockfish at depth 16, and fails on any mismatch. If it fails, fix the content, never the checker.
- When I have to play a move, accept every move within 200 centipawns of the best. If any other move falls between 200 and 300, the position is unclear, so use a different one. If the task is checkmate, only checkmate counts.
- Write all lesson text yourself. Don't copy from chess.com lessons, Lichess studies or books, and don't put statistics in a lesson unless you can name the source.

### The standard to match

Here's part of Pawn lesson 2, already checked with chess.js and Stockfish 19. Write every lesson to this level.

**Reading**

> **Is it really free?**
>
> Before you move, pick a piece you're worried about and count. How many enemy pieces attack it, and how many of yours defend it? With more attackers than defenders, you're usually about to lose something. Then compare prices. A pawn attacking your knight wins material even when the knight is defended.
>
> *Board:* `r1bqk1nr/pppp1ppp/2n5/2b5/3NP3/8/PPP2PPP/RNBQKB1R w KQkq - 1 5`
>
> You're White, and Black just played the bishop to c5. Look at your knight on d4. Two Black pieces attack it: the knight on c6 and the bishop on c5. One White piece defends it: the queen on d1. Two against one, so Black is about to win a knight.
>
> You have 42 legal moves here. Eight of them save the knight or trade it evenly. The other 34 lose it, including natural developing moves like Nc3, Bc4 and Bd3.

**Concept: count attackers and defenders**

1. *Choice, on the board above.* How many pieces attack and defend the knight on d4? **Two attack, one defends.** Wrong options: one and one (misses the bishop on c5); three and one (counts the queen on d8, but the pawn on d7 is in her way); two and two (counts the king on e1, who can't reach d4).
2. *Tap, new position:* `rnbqkb1r/ppp1pppp/8/3n4/2B5/2N5/PPPP1PPP/R1BQK1NR b KQkq - 1 4`. You're Black. Tap every White piece attacking your knight on d5. **c3 and c4.**
3. *Play, same new position.* Save your knight. **Accept** Nb6, Nf6, Nb4, Nf4, Nxc3, c6, e6 and Be6.

**Coach, after the wrong move Nc6 in question 3**

The board plays Bxd5. "Nc6 develops a piece, but d5 was still attacked twice and defended once, so the bishop takes your knight. If your queen takes back, the knight on c3 takes her. Count first, then develop."

**Check line for question 3**

```json
{
  "fen": "rnbqkb1r/ppp1pppp/8/3n4/2B5/2N5/PPPP1PPP/R1BQK1NR b KQkq - 1 4",
  "attackers": { "d5": { "white": ["c3", "c4"], "black": ["d8"] } },
  "accept": ["d5b6", "d5f6", "d5b4", "d5f4", "d5c3", "c7c6", "e7e6", "c8e6"]
}
```

## Look and feel

If there's a screenshot in this folder, it's the chess.com home screen on my iPhone. Use it for layout only, and keep these habits:

- A dark page with big rounded cards
- My rank and streak at the top, with the app's name in the center
- A first row of large cards that scrolls sideways, each with a progress bar and a chunky button
- A row of small number tiles, then a list of recent sessions with accuracy
- One large button fixed at the bottom that always says what's next: "Start reading", "Answer the questions", "Review 6 puzzles"
- Tabs underneath: Home, Learn, Puzzles, Progress

Everything else is ours: name, logo, icons, sounds and wording. Don't copy chess.com's. Use react-chessboard's standard pieces on the board, and draw your own badge for each rank. On the Mac, the board goes on the left and the coach on the right.

| Use | Color |
| --- | --- |
| Page, card, raised card | `#0A1230`, `#13204A`, `#1C2E66` |
| Main color: buttons, progress, active tab | royal blue `#4169E1` |
| Text, and the background of every reading | white `#FFFFFF` |
| Secondary text on blue | `#B4C2EA` |
| Red accent | `#D92D33`, or `#FF8083` for red text on blue |
| Board squares | `#EDF2FF` and `#5B7FE8` |

- A reading is a white page with navy text. Everything else is blue, so the switch from reading to playing is obvious.
- Red means "this needs you": a mistake, a streak that ends tonight, an open promotion exam. Use it for nothing else.
- Red and the board's blue are almost the same brightness, so give red marks on the board a white outline and a ✕.
- Figtree for the interface and Literata for readings, both bundled with the app.
- Animate moves on the board, my piece climbing its column, and the promotion. Nothing else moves on its own. Respect Reduce Motion.

## Saving my progress

- Save to IndexedDB after every answer. When I come back, I land on the exact question I left.
- On iPhone, walk me through adding the app to my Home Screen before the placement test, and say why: Safari can delete a site's saved data after 7 days without a visit, Home Screen apps are exempt, and the two don't share data.
- Ask the browser for persistent storage.
- Let me export and import my progress as a file. Remind me if it's been two weeks since the last export.
- Version the save format. Lesson IDs never change, and adding lessons must never reset anything.
- Phone and Mac keep separate progress for now. Export and import moves it between them.

## Keeping me motivated

- A Today card with 15 to 20 minutes of work: puzzles due for review, the next stage of my lesson, and a link to play one real game of 10 minutes or longer on chess.com.
- A streak. One finished stage a day keeps it, every seventh day earns a freeze, and I can hold two.
- My column on Home, so I always see how far my piece is from promotion.
- A full-screen promotion when I pass an exam, where the old piece turns into the new one.
- A Progress tab with my rating over time, a bar for each skill, lessons finished, and the ladder from Pawn to King.
- When I improve, say what changed and give the number: "You solved 8 of 10 forks today. Last week it was 5."
- No lives, ads, countdowns or guilt messages.

## Tech

Use Vite, React, TypeScript, chess.js, react-chessboard, Stockfish (lite, single-threaded) in a Web Worker, Dexie, vite-plugin-pwa, Vitest and Playwright. Everything runs on my device: no accounts, server, API keys or paid services. The app installs to the Home Screen, works offline after the first load, and runs from a sub-path on a static host such as GitHub Pages.

Credit Lichess, Stockfish and the fonts on an About screen. Stockfish is GPL-3.0, so if this project ever goes public, it needs a compatible license.

`npm run puzzles` builds the puzzle set from `lichess_db_puzzle.csv.zst` at database.lichess.org. Keep puzzles with a rating deviation of 90 or less, a popularity of 85 or more and at least 500 plays. Take about 150 for each skill in each 100-point band from 400 to 2400, saved in small files the app caches for offline use. If a band runs short, relax the number of plays first. File each puzzle under the first skill that matches one of its themes:

| Skill | Lichess themes |
| --- | --- |
| Safety | `hangingPiece` `trappedPiece` `defensiveMove` |
| Checkmate | `mateIn1` `mateIn2` `mateIn3` `backRankMate` `smotheredMate` |
| Basic tactics | `fork` `pin` `skewer` |
| Harder tactics | `discoveredAttack` `discoveredCheck` `doubleCheck` `capturingDefender` `deflection` `attraction` `interference` `intermezzo` |
| Endgames | `pawnEndgame` `rookEndgame` `queenEndgame` `bishopEndgame` `knightEndgame` `promotion` `zugzwang` |

### Traps already found in testing (December 2026)

1. In the Lichess file, the position is from before the opponent's move. Play the first move in the list, then show me the board. My answer is the second move.
2. Each step of a puzzle has one right move, with one exception: any move that gives checkmate counts.
3. The `stockfish` npm package is over 200 MB because it includes every version. Copy only `stockfish-19-lite-single.js` and `stockfish-19-lite-single.wasm` into the app, under 2 MB together. That version needs no special server headers. The multi-threaded ones do.
4. In Node, starting a second engine through the `stockfish` wrapper in the same process crashes. Start each engine as its own process, using the path from `findEngine()`.
5. react-chessboard 5 takes everything through a single `options` prop. Older examples don't work.
6. chess.js throws on an illegal move, and its `attackers()` still counts pinned pieces. Confirm "this is free" with the engine too.
7. On iPhone, use `dvh` units and safe-area padding, or the main button can end up behind the Home bar.

## Phases

1. **One lesson, start to finish.** App shell, board, saving, the gate, the puzzle set, the content checker, and Pawn lesson 2 complete: reading, 15 questions, guided lesson and practice.
2. **The whole Pawn rank.** Placement test, the column, all seven lessons, the promotion exam, the four tabs, reviews, the streak, Home Screen install and offline use. Also add a project skill at `.claude/skills/next-lessons/SKILL.md`, so that `/next-lessons` reads a progress file I've exported, finds what I'm weakest at, writes the next seven lessons to the same standard and runs the checker. **Stop here.**
3. **My real games** (when I ask). Import my games by username from chess.com's public API, one request at a time and at most once a day. Find the move that cost me each game, label it (hung a piece, missed a tactic, missed a mate, opening, endgame), turn it into a puzzle in my reviews, and use the labels to choose my next lessons. Show my rapid rating beside my rank, and tell me plainly if my rank is ahead of my real results. If the browser can't reach the API directly, import with a small Node script. Say "Not affiliated with Chess.com" in the app.
4. **The Knight rank** and onwards, using `/next-lessons`.

Leave these out for now: syncing between phone and Mac, and playing against the computer. I already have a chess game for that, and Stockfish's lowest Elo setting is 1320, far above me.

## Done means

Run all of these before you say Phase 2 is finished:

1. `npm run check:content` passes for every lesson.
2. Browser tests prove that I can't reach a later stage by URL, refresh, back button or reopening the app, and that one missed concept blocks the lesson until I answer a new question on it.
3. Closing the app mid-question and reopening it loses nothing. Export, wipe and import brings back the same state.
4. Simulate 2,000 placement tests for players rated 400 to 2300, before the caps are applied. The typical error of the final result (RMSE) is 125 points or less, at least 98% land within one rank of the truth, and no more than 5% land too high. A trial of this design got 112 points, 99.8% and 3%.
5. Run the importer on Lichess puzzle `uviK0`, position `4r3/2p4p/5pp1/pk6/3B4/1N5P/1PP2KP1/8 w - - 6 31`, moves `d4f6 e8f8 f2e2 f8f6`. It must open with Black to move and White's bishop on f6, and the first right answer is Rf8, pinning the bishop to the king.
6. At iPhone size (402 × 874), the board, the coach's text and the main button fit without scrolling. Check Mac size (1440 × 900) too. Look at your own screenshots and fix what's off.
7. With the network off, the placement test and all seven lessons work.

Then show me the results, with screenshots of Home, a reading, a missed question, the guided lesson, the placement result and a promotion. Finish with plain steps for putting it on my iPhone's Home Screen.

## Sources

- Puzzle data and format: https://database.lichess.org/
- Engine: https://github.com/nmrugg/stockfish.js
- Safari storage rules: https://webkit.org/tracking-prevention/
- chess.com API rules: https://support.chess.com/en/articles/9650547-what-is-the-pubapi-and-how-do-i-use-it
- Project skills in Claude Code: https://code.claude.com/docs/en/skills
