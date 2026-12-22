# Decisions

Choices made without asking, each with the reason. Where one differs from `SPEC.md`, it says so.

## Look

- **Sand, Forest and white instead of blue and red.** You sent the two colors on 21 December 2026. Every blue in the spec now means Forest.
- **Red is gone too.** Your message named three colors, so a mistake is now a solid white badge with an ×. To bring a red accent back, change `alert` in `src/config.ts` and `src/styles/tokens.css`.
- **The board's dark squares are a lighter tint of Forest.** Black pieces on pure Forest have a contrast of only 1.98 to 1, so they nearly vanish.
- **The icon is your two-tone picture with a pawn on it.** It's ours, and it matches the app.
- **The board shrinks after a miss on the iPhone.** That makes room for the paragraph from the reading without scrolling.
- **Home is one page from top to bottom, with nothing to swipe sideways.** You found it hard to get around, and the sideways row hid Today, the puzzles and Otto. Every card is now one big thing to tap, and starts with the name of the tab it opens.
- **There's one big button on Home.** The cards had their own, which did the same as the one at the bottom.
- **Locked tabs and cards say when they open.** Before the placement test, four of the five tabs did nothing when you tapped them.
- **Every lesson and theme has a picture, and it's always a board from a lesson.** Decoration made up from memory would break the rule for positions. A test compares each picture with its lesson.
- **Recent sessions moved to Progress.** Home is for what's next.
- **An open exam has one white badge on Home.** It stands on the exam when that's next, and on your path while a review comes first.
- **On the Mac your path stands on top of Home.** It's the widest thing there, and everything still fits on one screen.
- **Our own straight arrows on the board.** The built-in ones bend for knight moves, which hides the line a beginner needs to see.
- **My piece is white on dark squares and Forest on light ones.** A white pawn on a light square all but disappears.
- **In practice, the top bar shows my last ten tries instead of the stage.** They decide when the lesson is done.
- **Fonts are Latin only.** It keeps the download small.
- **On your iPhone everything starts 36 points below the status bar.** iOS 26 and later blur a strip there in an app installed the way yours is, and nothing in the app can turn that off. New installs start right below the status bar, and by other developers' tests they have no blur.
- **Every page is at least as tall as the screen.** iOS cuts a shorter one off one status bar early, which left the button floating and the board too small.

## The gate and the lessons

- **Addresses use a hash (`#/lesson/p2/reading`).** The app then runs from any sub-path on a static host, with no server rules.
- **Going back to the reading gives new questions without making me scroll again.** Three misses do require the whole reading again.
- **Three misses in a row on one concept bring the second explanation.** "Three times" had to mean something exact, and a right answer in between shows the idea landed.
- **Practice needs at least ten items, then 7 of the last 10.** Otherwise seven quick ones would finish a lesson.
- **Lessons skipped after the placement test open their puzzle themes too.** Those two questions are the proof the gate asks for.
- **Weakest-skill sets use opened themes only.** The Puzzles tab follows the same gate.
- **The column stands in the order I finish lessons, then the next one, then the rest.** My piece always climbs one square at a time, even when lesson 6 comes before lesson 4.
- **Guided positions with several moves use forcing moves only.** The board has to know the opponent's answer.
- **The coach never shows the engine's numbers as points.** They stop growing with the material: a lost knight and a lost queen look too close. It names the next piece lost instead.
- **After a question, the coach also names a capture I missed. In the guided lesson it doesn't.** There I get another try, and the name would give it away.
- **Lesson 4's "behind, keep the pieces on" is taught as practical advice.** It isn't something an engine can confirm for one position, so the text doesn't claim that.

## No chess from memory

- **`src/content/sources/openings.txt` holds 112 short legal games.** Lesson positions come from them or from Lichess puzzles, and the checker replays every one.
- **`npm run find` searches for boards with a clear verdict.** Every move is within 200 centipawns of the best or more than 300 behind, which is the rule from the spec.
- **The answer to each wrong move is worked out in advance at depth 12, and at depth 16 for moves a lesson writes about.** The coach then answers at once and offline.
- **The checker also reads the words.** Piece names, squares and moves in the text are compared with the board.
- **Lesson 7's boards are real puzzle endings, or reached from one by legal moves.** Two rooks against a bare king is rare in the puzzle file, so some boards are walked there, move by move, and the checker replays the walk.
- **Lesson 7 asks some things by tapping, not by playing.** The spec accepts any move within 200 centipawns, and in a won ending nearly every move is. So "where can the king still go?" and "which squares give stalemate?" became tap questions, with answers worked out by chess.js.
- **A board from a lesson never comes back in practice.** Its puzzle and any drill that shows the same board are left out, because the lesson gave the answer. A test checks it.

## Placement, ratings and ranks

- **Every placement puzzle ends with a check or the answer, and a Next button.** You asked for it on 22 December 2026. The spec said "no right or wrong until the end", so this replaces that. The questions about lessons you'd skip work the same way.
- **A wrong move ends a placement puzzle at once.** Playing on only made sense while the miss stayed a secret. "I don't know" shows the answer too.
- **Placement puzzles don't count toward the refresher's 60%.** The test aims at half right, so it would trigger one at once.
- **Ratings move with a Glicko-style update that never gets smaller than about 20 points a puzzle.** They settle quickly and can still follow real progress.
- **Review gaps count from the last review.** Missed drills and guided positions come back too, placement misses don't.
- **An unlocked exam stays unlocked.** Losing it over one bad day would feel like a punishment.
- **Queen has no exam to King.** Only a real 2200 US Chess rating does that.

## Streak, days and saving

- **A stage of a lesson, a review set, a refresher, a checkpoint or an exam keeps the streak.** A freeze is used by itself when a day is missed.
- **The real game on chess.com is ticked by hand.** The app can't see it yet. A finished game against Otto ticks it too.
- **One saved document plus a table of attempts.** Every answer is one write, so nothing can be half saved.
- **No update can lose your progress.** You asked for that on 22 December 2026. Before an update writes in a new format, the app keeps a copy of the old progress on the phone. An old copy of the app that's still open can't write over a newer save. And the Publish workflow first rehearses the update in a browser, from the app that's online with progress in it, and publishes nothing if any of it is missing afterwards.
- **A new version waits for a tap on Update, and never appears in the middle of a question.**
- **"Stay in the browser" is allowed on the iPhone's Home Screen step, with a plain warning.** It's your data and your choice.
- **Shown inside another page, the app says it's a preview.** A private link lets you try it before anything is public, but that page can lose your progress. So it says so first and offers no export.

## Puzzles and drills

- **Real hanging pieces come before mates in one.** Under 700, most Lichess puzzles tagged `hangingPiece` are mates that happen to take a loose piece. They'd teach the wrong thing in lesson 2, so they only fill the Safety files when a band runs short, and no hanging-piece set serves them.
- **Drills are built from puzzles set aside for them.** A drill gives the answer away, so those boards never come up as puzzles.
- **"Which move loses a piece?" uses the mistakes people made in those games.** They're the ones a real opponent makes.
- **Trades that differ by a single point are left out.** They're too fine to call good or bad.
- **Stalemate drills are walked by legal moves from real endings.**
- **There are 137 to 222 drills of each kind, not exactly 200.** Some boards are rare, and a wrong or unclear one is worse than one fewer.
- **After an answer, only the right option and mine stay on the screen.** The explanation needs the room on an iPhone.

## Otto, the opponent

- **Built because you asked for it on 22 December 2026.** It replaces the line in the spec that left out playing the computer.
- **His own model of how people play, not a weakened Stockfish.** Stockfish's lowest level is 1320, and it plays perfect moves with random blunders. Otto weighs each legal move the way players at that level were seen to.
- **Not Maia, the research project that does the same.** Its code is AGPL, the license of its weights is an open question, and this session wasn't allowed to run it.
- **His level is on Lichess's rapid scale and starts from your chess.com rating.** 815 there is about 1290 on Lichess, by published comparisons. It then moves after each result, by 90 points at first and 25 later.
- **He learned from 72,000 rated rapid games, 9,000 from every 200-point band from 600 up.** Two moves were taken from each game he studied, with every band getting a turn. Otherwise the levels a beginner meets would have the fewest examples.
- **One game in seven is kept out of his training, to compare him with people.** On 1,171 of those moves, by players rated 900 to 1099, the players blundered 7.9% of the time and he does 7.6%. They left a piece to be taken for nothing 3.5% of the time, he does 3.6%. `npm run opponent -- report` prints every level.
- **A higher level does win more.** Over 60 games each, level 1000 scored 76% against 800, 1200 scored 53% against 1000, 1400 scored 73% against 1200 and 78% against 1000. That's a smaller gap than between people 200 points apart, and since his level follows your results, it evens out.
- **He says he's a computer program.** The app never pretends he's a person.
- **No clock, hints, takebacks or draw offers. Draws are called automatically, and he never resigns.** You have to finish the game, which is lesson 7.
- **His reply is fixed for each game and move.** Closing the app and opening it again can't get you a different move.
- **A short pause before he answers.** An instant answer pushes you to play fast.
- **A finished game counts for the Today card, not for the streak.** The streak is for lessons.

## Tools

- **The fit test looks at every question, answer and coach text on both screen sizes.** Hundreds of screens can't be checked by eye each time.
- **License: GPL-3.0-or-later.** Stockfish is GPL-3.0, so the app can go public without a change.
- **Every license travels with the app.** Most of them ask for that as soon as others can open it. Settings shows them, also offline.
- **Your chess.com ratings and number of games are left out of the public code.** Its history starts fresh, because older versions of the brief had them.
- **Public on GitHub Pages since 22 December 2026, because you asked for it.** Publishing stays a button, never automatic, so a half-finished change can't reach your phone.
