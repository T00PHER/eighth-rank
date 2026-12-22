/** Which device this is, only so the Home Screen steps match it. */
const nav = typeof navigator === 'undefined' ? null : navigator

/** iPads report themselves as Macs, but Macs have no touch screen. */
export const isIphone = !!nav && (/iPhone|iPad|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1))
export const isMac = !!nav && !isIphone && /Mac/.test(nav.platform)
export const isSafari = !!nav && /Safari/.test(nav.userAgent) && !/Chrome|CriOS|FxiOS|EdgiOS|Edg\//.test(nav.userAgent)

/**
 * Shown inside another page, the way a preview link shows it. There the app can't be installed,
 * can't save a file, needs the internet, and may be forgotten between visits.
 */
export const isFramed = typeof window !== 'undefined' && window.self !== window.top

/** Running from the Home Screen or the Dock instead of inside a browser tab. */
export const isInstalled = () =>
  matchMedia('(display-mode: standalone)').matches || (nav as { standalone?: boolean } | null)?.standalone === true
