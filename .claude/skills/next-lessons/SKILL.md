---
name: next-lessons
description: Write the next seven lessons of the Eighth Rank chess trainer. Reads an exported progress file, finds the weakest skills, writes and machine-checks one full column of lessons. Use when the learner runs /next-lessons or asks for more lessons, the next rank or the next column.
argument-hint: "[exported progress file]"
---

# Write the next seven lessons

You're the learner's teacher. This writes one whole column: seven lessons, to the same standard as the Pawn lessons. Read `CLAUDE.md` first. Its rules win over anything here.

The rule above all others: **nothing about a position comes from memory.** Every position is a Lichess puzzle or a short legal game played out in chess.js, every claim has a check line, and `npm run check:content` decides. If it fails, fix the lesson, never the checker.

## 1. See where the learner stands

```bash
npm install
npm run next -- $ARGUMENTS
```

Without a file it takes the newest `eighth-rank-*.json` in this folder or in Downloads. If there is none, say how to make one (in the app: Settings, then Export) and stop.

It prints the rank, the skills from weakest to strongest, the themes that go wrong, and the seven lessons to write, weakest skill first. Read it closely and let it shape the lessons: aim the questions, wrong options and guided positions at what keeps going wrong. Pitch the puzzles in the lessons at the learner's rating or a little under.

If the rank has topics but no lesson names (Rook, Queen), choose seven lessons and add them to `src/content/catalog.ts` with new ids. Ids never change and are never reused.

## 2. Plan all seven before writing one

For each lesson, write down:

- one idea, in one sentence
- five concepts that build on each other, at least three of them answered on the board
- two or three boards for the reading, and where the other positions will come from
- the practice: a Lichess theme, a drill, or both
- the one thing to do in the next real game

Check that no two lessons teach the same thing, and that each term is explained the first time it appears in any lesson.

## 3. Get the positions

Practice themes that aren't in the app yet go into `PUZZLE_SET.lessonThemes` in `src/config.ts` and `THEME_NAMES` in `src/content/catalog.ts`. Then run `npm run puzzles` and `npm run drills` (both read the Lichess file, so they need `database.lichess.org`).

- `npm run find` plays legal games one move further and keeps the boards with a clear verdict. `npm run pool -- <kind>` lists them.
- `npm run source -- <theme> --from 700 --to 900 --men 16 --count 12` shows Lichess puzzles as boards to choose from. `npm run source -- add <id> <id>` copies the chosen ones into `src/content/sources/puzzles.csv`, where the checker replays them. Run `npm run puzzles` afterwards, so practice never shows a board from a lesson.
- `npm run lab -- <file>` shows everything true about a position: attackers, legal moves, what each move costs.

Look at the real numbers before you write a sentence about a position.

## 4. Write each lesson

The format, with an example of everything, is in [lesson-format.md](lesson-format.md). `src/content/lessons/p2.ts` is the model to match.

How it should sound: plain words, short sentences, one idea at a time. Direct and specific, naming pieces and squares. No empty praise, no filler, no statistics without a named source. All text is your own. Never copy from chess.com, Lichess studies or books.

For each lesson:

```bash
npm run fens -- <id>                       # fills in every empty fen from its moves
npm run replies -- <id>                    # works out what every wrong move costs
npm run check:content -- <id> --cached     # quick check while writing
npm run coach -- <id>                      # prints what the coach says after every wrong move
```

Read the coach's lines yourself. The computed ones are right about the board but can miss the point of the lesson. Write your own text for the mistakes a player at this level really makes.

Set `written: true` in the catalog when the file exists. Then give the lesson and each new practice theme a picture in `src/content/pictures.ts`: a board from the reading, cut to the part where it happens. `npm test` fails without one.

## 5. Prove it

```bash
npm run check:content                      # every lesson, nothing cached. Must pass
npm test
npm run build && npm run test:e2e          # the gate, saving, and every question fits on an iPhone and a Mac
npm run shots -- <id>                      # then look at the pictures
```

Then play one lesson from start to finish in a real browser, as the learner would. Don't say anything works until you've run it.

## 6. Finish

1. Update "Finished so far" in `CLAUDE.md`, and add your choices to `DECISIONS.md` with a line on why.
2. Commit.
3. Tell the learner which seven lessons are new, which one comes first for them and why, and how to get the update: publish it the same way as before, open the app, and tap Update. Progress stays.

Publishing makes the app public, so ask before you do it for the first time.
