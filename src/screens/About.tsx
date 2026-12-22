/** Settings, backups and credits. */
import { useRef, useState } from 'react'
import { OPPONENT, PLACEMENT } from '../config'
import { Shell } from '../components/Shell'
import { backupName, makeBackup, readBackup } from '../lib/backup'
import { dayOf, sayDay } from '../lib/dates'
import { isFramed, isInstalled } from '../lib/device'
import { isOpen } from '../lib/gate'
import { opponentSource } from '../lib/opponent/otto'
import { lessonsDone, rankInfo } from '../lib/path'
import type { State } from '../lib/progress'
import { puzzles } from '../lib/puzzles'
import { change, restore, useApp } from '../lib/store'
import { useAsync } from '../components/hooks'
import { go } from '../router'

/** The GitHub repository this copy was published from, or nothing. Filled in by vite.config.ts. */
declare const __REPOSITORY__: string

async function licenses() {
  const res = await fetch(new URL('licenses.txt', document.baseURI))
  if (!res.ok) throw new Error(`${res.status}`)
  return res.text()
}

export function AboutScreen() {
  const s = useApp()
  const { p } = s
  const index = useAsync('index', () => puzzles.index())
  const otto = useAsync('otto', opponentSource)
  const [reading, setReading] = useState(false)
  const texts = useAsync(reading ? 'licenses' : null, licenses)
  const retake = !!p.placedAt && !p.placement && isOpen(s, { to: 'placement' })
  return (
    <Shell at="about" title="Settings">
      <div className="stats">
        <Backup s={s} />
        <section className="card flat">
          <h2>Settings</h2>
          <label className="switch">
            <span>Sounds</span>
            <input type="checkbox" role="switch" checked={p.settings.sound} onChange={(e) => change((x) => void (x.p.settings.sound = e.target.checked))} />
          </label>
          {!isInstalled() && !isFramed && (
            <button className="row-link" onClick={() => go({ to: 'install' })}>
              Put the app on this device
            </button>
          )}
          {p.placedAt && (
            <button className="row-link" disabled={!retake} onClick={() => go({ to: 'placement' })}>
              Retake the placement test
              <small>{retake ? 'It can raise your rank, never lower it.' : `Opens ${PLACEMENT.retakeAfterDays} days after the last one.`}</small>
            </button>
          )}
        </section>
        <section className="card flat credits">
          <h2>About</h2>
          <p>
            <b>Puzzles:</b>{' '}
            <a className="link" href="https://database.lichess.org/" target="_blank" rel="noreferrer">
              the Lichess puzzle database
            </a>
            , free to use under CC0{index.value ? `. This app carries ${index.value.total.toLocaleString('en')} of them, from the file dated ${index.value.source}` : ''}.
          </p>
          <p>
            <b>{OPPONENT.name}:</b> plays the way people at each level play, learned from{' '}
            <a className="link" href="https://database.lichess.org/" target="_blank" rel="noreferrer">
              the Lichess game database
            </a>
            , also CC0{otto.value && ` (${otto.value})`}. A computer program made for this app, not a real person.
          </p>
          <p>
            <b>Engine:</b>{' '}
            <a className="link" href="https://github.com/nmrugg/stockfish.js" target="_blank" rel="noreferrer">
              Stockfish 19
            </a>{' '}
            (lite, single-threaded, by the Stockfish developers, Chess.com and Nathan Rugg), under GPL-3.0.
          </p>
          <p>
            <b>Board and rules:</b> react-chessboard and chess.js. The pieces were drawn by Colin M.L. Burnett.
          </p>
          <p>
            <b>Type:</b> Figtree by Erik Kennedy and Literata by TypeTogether, both under the SIL Open Font License.
          </p>
          <p>Everything runs on your device. No account, no server, no tracking. Not affiliated with Chess.com or Lichess.</p>
          <p>
            <b>License:</b> GPL-3.0 or later, because the app includes Stockfish.
            {__REPOSITORY__ && (
              <>
                {' '}
                <a className="link" href={`https://github.com/${__REPOSITORY__}`} target="_blank" rel="noreferrer">
                  The code is on GitHub
                </a>
                .
              </>
            )}
          </p>
          <details className="licenses" onToggle={(e) => setReading(e.currentTarget.open)}>
            <summary>Every license in this app</summary>
            <pre tabIndex={0}>{texts.value ?? (texts.error ? 'They couldn’t be loaded. Open the app once with the network on.' : 'Loading…')}</pre>
          </details>
        </section>
      </div>
    </Shell>
  )
}

function Backup({ s }: { s: State }) {
  const file = useRef<HTMLInputElement>(null)
  const [found, setFound] = useState<State | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const { p } = s

  const save = async () => {
    const now = new Date()
    const text = JSON.stringify(makeBackup(s, now))
    const name = backupName(now)
    const blob = new File([text], name, { type: 'application/json' })
    try {
      // On the iPhone the share sheet is the way to save a file from a Home Screen app.
      if (navigator.canShare?.({ files: [blob] }) && matchMedia('(pointer: coarse)').matches) await navigator.share({ files: [blob] })
      else {
        const url = URL.createObjectURL(blob)
        const a = Object.assign(document.createElement('a'), { href: url, download: name })
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 10_000)
      }
      change((x) => {
        x.p.lastExportAt = now.toISOString()
      })
      setMessage(`Saved as ${name}.`)
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setMessage(`The export didn’t work: ${(e as Error).message}`)
    }
  }

  const read = async (f: File | undefined) => {
    setMessage(null)
    if (!f) return
    try {
      setFound(readBackup(await f.text(), new Date()))
    } catch (e) {
      setMessage((e as Error).message)
    }
    if (file.current) file.current.value = ''
  }

  if (isFramed)
    return (
      <section className="card flat" aria-label="Backup">
        <h2>Backup</h2>
        <p className="card-text">This is a preview, so it can’t export or import. The app on your Home Screen can.</p>
      </section>
    )
  return (
    <section className="card flat" aria-label="Backup">
      <h2>Backup</h2>
      <p className="card-text">
        {p.lastExportAt ? `Last export: ${sayDay(dayOf(new Date(p.lastExportAt)), dayOf(new Date()))}.` : 'Never exported.'} The file holds everything: lessons, ratings, reviews and
        your streak. It’s also how you move between iPhone and Mac.
      </p>
      <div className="pair">
        <button className="btn small" onClick={save}>
          Export
        </button>
        <button className="btn small quiet" onClick={() => file.current?.click()}>
          Import
        </button>
      </div>
      <input ref={file} type="file" accept="application/json,.json" hidden data-import onChange={(e) => read(e.target.files?.[0])} />
      {found && (
        <div className="confirm" role="alertdialog" aria-label="Replace this progress?">
          <p>
            That file holds a {rankInfo(found.p.rank).name} rated {Math.round(found.p.ratings.overall.r)} with {lessonsDone(found.p)} lessons finished. Importing it{' '}
            <b>replaces everything on this device</b>: a {rankInfo(p.rank).name} with {lessonsDone(p)} finished.
          </p>
          <div className="pair">
            <button
              className="btn small"
              onClick={async () => {
                await restore(found)
                setFound(null)
                setMessage('Imported.')
              }}
            >
              Replace it
            </button>
            <button className="btn small quiet" onClick={() => setFound(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {message && (
        <p className="card-text" role="status">
          {message}
        </p>
      )}
    </section>
  )
}
