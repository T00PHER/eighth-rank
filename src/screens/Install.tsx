/** The first step: putting the app where its saved progress is safe. */
import { change, useApp } from '../lib/store'
import { isFramed, isInstalled, isIphone, isMac, isSafari } from '../lib/device'
import { go } from '../router'
import { Page } from './Page'

const Share = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-icon">
    <path d="M12 14V3M8 6.500L12 3l4 3.500M7 10H5.500v10.500h13V10H17" />
  </svg>
)

export function InstallScreen() {
  const { p } = useApp()
  const first = p.install === 'todo'
  const onward = () => {
    if (first)
      change((x) => {
        x.p.install = 'done'
      })
    go(p.placedAt ? { to: 'home' } : { to: 'placement' })
  }
  const close = first ? undefined : () => go({ to: 'home' })

  if (isFramed)
    return (
      <Page title="A preview of Eighth Rank" onClose={close} action={{ label: first ? 'Try the placement test' : 'Go to Home', press: onward }}>
        <p>Everything here works as it does in the real app, so try whatever you like.</p>
        <p>
          <b>Don’t start your climb here.</b> This page can lose your progress, can’t export it, and needs the internet. The real app goes on your Home Screen.
        </p>
      </Page>
    )

  if (isInstalled())
    return (
      <Page title="Your climb starts here" onClose={close} action={{ label: first ? 'Start the placement test' : 'Go to Home', press: onward }}>
        <p>The app is installed, so your progress is saved on this device and stays there. It works without the internet once it has loaded.</p>
        <p>First comes a placement test of 24 puzzles. It decides where your piece starts.</p>
      </Page>
    )

  if (isIphone)
    return (
      <Page
        title="Put Eighth Rank on your Home Screen"
        onClose={close}
        extra={
          <button className="link" onClick={onward}>
            Stay in the browser and risk losing progress
          </button>
        }
      >
        <p>
          <b>Do this before you start.</b> Safari can delete everything a website has saved after 7 days without a visit. Home Screen apps are exempt. The two don’t share
          data, so whatever you do here stays here.
        </p>
        <ol className="steps-list">
          <li>
            Tap <Share /> <b>Share</b>. If you don’t see it, tap <b>•••</b> first.
          </li>
          <li>
            Scroll down and tap <b>Add to Home Screen</b>. If it isn’t listed, tap <b>Edit Actions</b> at the bottom to add it.
          </li>
          <li>
            Keep <b>Open as Web App</b> on and tap <b>Add</b>.
          </li>
          <li>Open Eighth Rank from your Home Screen. The placement test starts there.</li>
        </ol>
      </Page>
    )

  return (
    <Page title="Keep your progress safe" onClose={close} action={{ label: first ? 'Continue to the placement test' : 'Go to Home', press: onward }}>
      {isMac && isSafari ? (
        <>
          <p>
            Safari can delete everything a website has saved after 7 days without a visit. As an app in your Dock, Eighth Rank keeps its own data.
          </p>
          <ol className="steps-list">
            <li>
              In the menu bar, choose <b>File</b>, then <b>Add to Dock</b>.
            </li>
            <li>
              Click <b>Add</b>, close this tab, and open Eighth Rank from the Dock.
            </li>
          </ol>
        </>
      ) : (
        <p>
          Your progress is saved in this browser, on this computer. Clearing the browser’s site data deletes it, so export a copy now and then from Settings. If the address
          bar shows an install button, use it: the app then opens in its own window.
        </p>
      )}
      <p>Your iPhone and Mac keep separate progress. To move it, export a file on one and import it on the other.</p>
    </Page>
  )
}
