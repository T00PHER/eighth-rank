# Eighth Rank

A personal chess trainer for one learner, a beginner aiming for master. It's an installable web app for iPhone and MacBook, with no accounts and no server. You're the learner's teacher as well as the developer. `SPEC.md` is the full brief, with later changes at the top. `DECISIONS.md` says why things are the way they are.

## Rules that never bend

1. **The gate.** Each lesson runs Reading → Questions → Guided lesson → Practice. One function, `isOpen` in `src/lib/gate.ts`, decides what's open, and every screen, link and typed address goes through it. No skip button, and no test shortcut in the finished app.
2. **No chess from memory.** Every position is a Lichess puzzle or a short legal game played out in chess.js. Every claim has a check line beside it. `npm run check:content` recomputes all of them with chess.js and Stockfish at depth 16. If it fails, fix the content, never the checker.
3. **All text is ours.** Never copy from chess.com, Lichess studies or books. No statistics without a named source. Our own name, logo, icons and sounds.
4. **Saved progress is sacred.** No update may lose any of it. Lesson and question ids never change and are never reused. Adding lessons resets nothing. Changing the save format means raising `SAVE_VERSION`, adding a step to `migrate` in `src/lib/progress.ts` and running `npm run saves`. `tests/saves` holds saves of every version, because phones still do: never touch the older files. Never publish an older app after a newer one changed the format. Old code refuses newer saves, so fix forward.
5. **The colors:** Sand `#CAB5A7`, Forest `#0F4454` and white. Everything else is a lighter or darker shade of those. They live in `src/config.ts` and `src/styles/tokens.css`, and a test keeps the two equal. A reading is a white page with Forest text. Everything else is Forest. A solid white badge means "this needs you", and nothing else uses it.
6. **Never call a rating in the app a chess.com rating.** Puzzle ratings and Otto's level are on Lichess's scales. Ranks never go down. King needs a real 2200 US Chess rating.
7. **No lives, ads, countdowns or guilt messages.** The coach is direct and names pieces and squares, without empty praise.
8. **Everything runs on the device.** No accounts, server, API keys or paid services.
9. **Ask first** if something costs money, makes anything public or could erase progress. Otherwise choose, and log it in `DECISIONS.md` with a line on why.
10. **Don't say something works until you've run it.**
11. **Nothing about the learner goes into this repository.** It's made to be public. No ratings, names, exported progress or games, not in commit messages either. Git ignores `eighth-rank-*.json`, the name of an export.

Every number that tunes the trainer is in `src/config.ts`.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev`, `npm run build`, `npm run preview` | the app |
| `npm test` | unit tests |
| `npm run test:e2e` | browser tests on the built app: the gate, saving, offline, fit at 402 × 874 and 1440 × 900 |
| `OLD=<address or folder> npm run test:update` | rehearses the update of an app with progress in it, and opens every old save. The Publish workflow runs it before every publish and stops if anything is lost |
| `npm run saves` | after a change of the save format: writes this version's saves for that test |
| `LIVE_URL=<address> npm run test:live` | uses the app where it's published. The Publish workflow runs it after every publish |
| `npm run check:content [-- p2] [--cached]` | the content checker. Finish with a run without `--cached` |
| `npm run fens`, `replies`, `coach -- <id>` | fill in positions, work out wrong moves, read what the coach says |
| `npm run find`, `pool`, `source`, `lab` | find and look into positions for a lesson |
| `npm run puzzles`, `npm run drills [-- loses]` | rebuild the puzzle set (a minute) and the drills (the trades alone take 16) from the Lichess file |
| `npm run opponent` | rebuild Otto from last month's Lichess games |
| `npm run simulate:placement` | 2,000 simulated placement tests |
| `npm run next -- <export>` | what an exported progress file says, and which lessons to write next |
| `npm run shots -- <name>` | screenshots of any screen, into `.cache/shots` |

Browser tests need a browser once: `npx playwright install chromium`.

## Where things are

- `src/content/catalog.ts`: every lesson by name. `src/content/lessons/`: the lessons. `src/content/replies/`: what each wrong move costs, made by `npm run replies`. `src/content/pictures.ts`: the picture of each lesson and theme, always a board from a lesson's reading.
- `src/lib/`: the rules, with no screens in them. `gate`, `questions`, `sets` (practice), `placement`, `rating`, `path` (ranks and what's next), `exam`, `refresher`, `today`, `streak`, `explain` (the coach's computed sentences), `store` (saving), `backup`.
- `src/lib/opponent/`: Otto. `features` describes a move the way a person sees it, `model` turns that into chances for a level, `otto` picks.
- `src/screens/`, `src/components/`: what's on the screen.
- `public/puzzles`, `public/drills`, `public/opponent`: data made by the scripts and cached for offline use. Never edit by hand.
- `scripts/`: the tools above. `tests/unit`, `tests/e2e`, `tests/update`, `tests/live`, and `tests/saves` with old saves.

## Traps

- In the Lichess file, the position is from before the opponent's move. Play the first move, then show the board.
- Two engines in one Node process crash. `withEngines` in `scripts/lib/engine.ts` starts each as its own process.
- chess.js counts pinned pieces as attackers. Confirm "this is free" with the engine.
- Engine numbers stop growing with the material, so never turn them into points.
- In React effects, never return the promise from `scrollTo` or `change()`.
- Rebuild before browser tests. They run the built app, not the source.
- iOS 26 and later blur the top 105 points of the learner's installed app, and no page can turn that off. `--safe-top` leaves the room, so put nothing above it. `iphone.spec.ts` checks every screen.
- iOS tells a page shorter than the screen that the screen is one status bar shorter. The `min-height` on `html` in `base.css` prevents it.
- The board hears a finger and a mouse in different ways. Browser tests tap with `hit` from `tests/e2e/driver.ts`, which sends real touches on the iPhone, so don't use `click()` there.
- Browser tests turn animations off, except in `board.spec.ts`. While a piece slides, react-chessboard still holds it on the square it left.
- A small `Picture` is its own layer (`isolation: isolate`). Without that its arrows paint over the big button and the tabs while the page scrolls.
- An unlocked exam stays unlocked when the rating dips. Ask `isOpen` before writing "opens at 1000".

## Finished so far

- Phase 1: the app shell, board, saving, the gate, the checker, the importer and Pawn lesson 2.
- Phase 2: all seven Pawn lessons, the placement test, column, exam, tabs, reviews, streak, install and offline use, the puzzles and drills from the Lichess file, `/next-lessons`, and Otto, fitted to real Lichess games.

The app is online at https://t00pher.github.io/eighth-rank/ through GitHub Pages. A push to `main` changes nothing there until someone runs the Publish workflow. The learner's progress belongs to that address, so never rename the repository or move the app without an export first.

A private preview to look around in is a Claude artifact called "Eighth Rank": the files in `dist` without `sw.js`, `workbox-*.js` and the manifest, with a `claude:search` description after the title. Update it when a change is worth seeing there. The learner's real progress lives in the installed app, never in the preview.

Not started, and only when the learner asks: Phase 3 (importing real chess.com games) and Phase 4 (the Knight rank, with `/next-lessons`). Both are described in `SPEC.md`.
