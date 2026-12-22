import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { openStore, getState } from './lib/store'
import { go, parse } from './router'
import './styles/tokens.css'
import './styles/fonts.css'
import './styles/base.css'
import './styles/app.css'

const root = createRoot(document.getElementById('root')!)

openStore()
  .then(() => {
    const { p } = getState()
    // Opening the app puts me back on the question I left. The gate still has the last word.
    if (!location.hash || location.hash === '#/' || location.hash === '#') {
      if (p.lastRoute) go(parse(p.lastRoute), true)
      else if (p.install === 'todo') go({ to: 'install' }, true)
    }
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    )
  })
  .catch((e: unknown) => {
    // Private windows and full disks can refuse storage. Nothing is thrown away here.
    root.render(
      <main className="sheet-body">
        <h1>Your progress couldn’t be opened</h1>
        <p>{e instanceof Error ? e.message : String(e)}</p>
        <p>Nothing was deleted. Close the app and open it again. If you’re in a private window, use a normal one: private windows can’t save.</p>
      </main>,
    )
  })
