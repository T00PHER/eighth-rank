# Eighth Rank

A personal chess trainer for iPhone and MacBook. You start with a placement test, then climb a column of the chessboard from Pawn to King. Every lesson is a reading, questions you have to answer, a guided lesson with a coach, and practice. Otto, the opponent on the Play tab, plays like a person at your level.

Everything runs on your device. There's no account, no server and no tracking, and it works offline after the first load.

**Open it:** https://t00pher.github.io/eighth-rank/ (on an iPhone, add it to the Home Screen before you start, as below)

## Put it on your iPhone and Mac

On the iPhone, **before you start the placement test**:

1. Open https://t00pher.github.io/eighth-rank/ in Safari.
2. Tap **Share**. If you don't see it, tap **•••** first.
3. Scroll down and tap **Add to Home Screen**. If it isn't listed, tap **Edit Actions** at the bottom and add it.
4. Keep **Open as Web App** on and tap **Add**.
5. Open Eighth Rank from your Home Screen and start there.

On the Mac, open the same address in Safari and choose **File → Add to Dock**. Phone and Mac keep separate progress.

Why before the test: Safari can delete what a website has saved after 7 days without a visit. Home Screen apps are exempt, and the two don't share data.

Your progress stays on the device. **Settings → Export** saves it as a file, and **Import** brings it back or moves it to another device.

## Publish a change

Push to `main`, then open **Actions → Publish** and press **Run workflow**. It tests and builds the app, then rehearses the update: the app that's online now, with progress in it, becomes the new one. If any progress gets lost, nothing is published. Then it publishes the app, opens it in a browser and uses it. Open copies of the app offer the update with an Update button.

Keep the address. Saved progress belongs to it, so renaming the repository or the account means exporting first and importing at the new address.

To put your own copy online, push it to a public GitHub repository and set **Settings → Pages → Source** to **GitHub Actions** first. Any other host for plain files works too, from any folder. The build is the `dist` folder.

## Work on it

You need [Node.js](https://nodejs.org) 22 or newer. Run `npm install` once, then `npm run build` and `npm run preview` to try the finished app on this computer.

| Command | What it does |
| --- | --- |
| `npm run dev` | the app, reloading as you edit |
| `npm test` | unit tests |
| `npx playwright install chromium`, once, then `npm run build && npm run test:e2e` | browser tests: the gate, saving, offline, and that everything fits |
| `npm run check:content` | recomputes every claim in every lesson with chess.js and Stockfish |
| `npm run simulate:placement` | 2,000 simulated placement tests |

`CLAUDE.md` lists the other commands and the rules for anyone, or any Claude, that works on this later. `DECISIONS.md` explains the choices. `SPEC.md` is the original brief.

**More lessons.** Export your progress from Settings, put the file in this folder, and run `/next-lessons` in Claude Code. It finds your weakest skills and writes the next seven lessons.

## Credits and license

- Puzzles and games: the [Lichess open database](https://database.lichess.org/), CC0
- Engine: [Stockfish](https://github.com/nmrugg/stockfish.js) 19, lite and single-threaded, GPL-3.0
- Board and rules: react-chessboard and chess.js. The pieces were drawn by Colin M.L. Burnett, GPL-2.0 or later
- Type: Figtree and Literata, SIL Open Font License

The app is licensed under GPL-3.0 or later, because it includes Stockfish. See `LICENSE`. The build puts every other license into `licenses.txt`, and the app shows them under Settings. Not affiliated with Chess.com or Lichess.
