import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { DoneScreen, useDone } from './components/Done'
import { isFramed } from './lib/device'
import { allowed, currentStage, type Door } from './lib/gate'
import { setSound } from './lib/sound'
import { change, useApp, useSaveError } from './lib/store'
import { go, href, isActivity, parse, useHash } from './router'
import { AboutScreen } from './screens/About'
import { ExamScreen } from './screens/Exam'
import { GameScreen } from './screens/Game'
import { Home } from './screens/Home'
import { InstallScreen } from './screens/Install'
import { Learn } from './screens/Learn'
import { LessonScreen } from './screens/Lesson'
import { PlacementScreen } from './screens/Placement'
import { PlayTab } from './screens/PlayTab'
import { ProgressTab } from './screens/ProgressTab'
import { PromotionScreen } from './screens/Promotion'
import { PuzzlesTab } from './screens/PuzzlesTab'
import { RefresherScreen } from './screens/Refresher'
import { CheckpointScreen, RetryScreen, ReviewScreen, ThemeScreen, WeakScreen } from './screens/Sets'

export function App() {
  const s = useApp()
  const hash = useHash()
  const done = useDone()
  // Every address goes through the gate before anything is drawn.
  const door = allowed(s, parse(hash))
  const at = href(door)
  useEffect(() => {
    if (at !== (hash || '#/')) go(door, true)
  }, [at, hash])
  // Remembered so that opening the app again lands me where I was.
  const here = isActivity(door) && !done ? at : null
  useEffect(() => {
    if (s.p.lastRoute !== here)
      change((x) => {
        x.p.lastRoute = here
      })
  }, [here])
  useEffect(() => {
    setSound(s.p.settings.sound)
  }, [s.p.settings.sound])
  useEffect(() => {
    // Learn opens where my piece stands. Every other screen opens at the top.
    // Braces on purpose: newer browsers return a promise here, and React would try to call it.
    if (door.to !== 'learn') scrollTo(0, 0)
  }, [at])
  return (
    <>
      {done ? <DoneScreen {...done} /> : <Screen door={door} />}
      <Bars quiet={isActivity(door)} />
    </>
  )
}

function Screen({ door }: { door: Door }) {
  const s = useApp()
  switch (door.to) {
    case 'home':
      return <Home />
    case 'learn':
      return <Learn />
    case 'puzzles':
      return <PuzzlesTab />
    case 'play':
      return <PlayTab />
    case 'game':
      return <GameScreen />
    case 'progress':
      return <ProgressTab />
    case 'about':
      return <AboutScreen />
    case 'install':
      return <InstallScreen />
    case 'placement':
      return <PlacementScreen />
    case 'lesson':
      return <LessonScreen key={door.id} id={door.id} stage={door.stage ?? currentStage(s, door.id)} />
    case 'theme':
      return <ThemeScreen key={door.id} id={door.id} />
    case 'weak':
      return <WeakScreen />
    case 'review':
      return <ReviewScreen />
    case 'refresher':
      return <RefresherScreen />
    case 'checkpoint':
      return <CheckpointScreen rank={door.rank} column={door.column} />
    case 'exam':
      return <ExamScreen rank={door.rank} />
    case 'retry':
      return <RetryScreen key={door.skill} skill={door.skill} />
    case 'promotion':
      return <PromotionScreen />
  }
}

/** Two rare bars: a save that failed, and a new version of the app. */
function Bars({ quiet }: { quiet: boolean }) {
  const error = useSaveError()
  return (
    <>
      {error && (
        <p className="toast" role="alert">
          <span className="needs">Not saved</span> {error}. Free up some storage, then answer again.
        </p>
      )}
      {!isFramed && <NewVersion quiet={quiet || !!error} />}
    </>
  )
}

/** Keeps the app's files for offline use, and says when newer ones are ready. */
function NewVersion({ quiet }: { quiet: boolean }) {
  const {
    needRefresh: [ready, setReady],
    updateServiceWorker,
  } = useRegisterSW()
  // Never in the middle of a question.
  if (ready && !quiet)
    return (
      <p className="toast" role="status">
        A new version is ready.
        <button className="link" onClick={() => updateServiceWorker(true)}>
          Update now
        </button>
        <button className="link" onClick={() => setReady(false)}>
          Later
        </button>
      </p>
    )
  return null
}
