// npm run icons: draws the app icon and renders it at every size a phone or browser asks for.
// Sand and Forest meet in the middle, and the pawn swaps colors where it crosses the line.
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const SAND = '#CAB5A7'
const FOREST = '#0F4454'
const PAWN = [
  'M24 9.2a6.9 6.9 0 1 1 0 13.8 6.9 6.9 0 0 1 0-13.8z',
  'M16.8 22.4h14.4c1 0 1.8.8 1.8 1.8s-.8 1.8-1.8 1.8H16.8c-1 0-1.8-.8-1.8-1.8s.8-1.8 1.8-1.8z',
  'M20.4 25.5h7.2c.2 4.6 1.6 8.6 4.2 12.6H16.2c2.6-4 4-8 4.2-12.6z',
  'M13 43.5v-2.2c0-2 1.6-3.6 3.6-3.6h14.8c2 0 3.6 1.6 3.6 3.6v2.2z',
]

/** `scale` is the pawn's size: smaller where the system may crop the edges to a circle. */
const icon = (scale, round = 0) => {
  const middle = 26.35 // the pawn's own middle, from its head to its foot
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
  <defs>
    <clipPath id="tile"><rect width="48" height="48" rx="${round}"/></clipPath>
    <clipPath id="pawn" transform="translate(24 24) scale(${scale}) translate(-24 -${middle})">${PAWN.map((d) => `<path d="${d}"/>`).join('')}</clipPath>
  </defs>
  <g clip-path="url(#tile)">
    <path fill="${SAND}" d="M0 0h24v48H0z"/>
    <path fill="${FOREST}" d="M24 0h24v48H24z"/>
    <g clip-path="url(#pawn)">
      <path fill="${FOREST}" d="M0 0h24v48H0z"/>
      <path fill="#FFFFFF" d="M24 0h24v48H24z"/>
    </g>
  </g>
</svg>
`
}

const out = new URL('../public/icons/', import.meta.url)
writeFileSync(new URL('icon.svg', out), icon(1.04, 10.5))
const browser = await chromium.launch()
for (const [file, size, scale] of [
  ['apple-touch-icon.png', 180, 0.96],
  ['icon-192.png', 192, 0.96],
  ['icon-512.png', 512, 0.96],
  ['maskable-512.png', 512, 0.8],
]) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 })
  await page.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${icon(scale)}`)
  writeFileSync(new URL(file, out), await page.screenshot())
  await page.close()
}
await browser.close()
