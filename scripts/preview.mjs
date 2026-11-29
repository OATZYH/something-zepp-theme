// Renders the face to preview/<watch>/{normal,aod}.svg, plus .png on macOS (Quick Look renders the SVG, then the
// screen shape is cut out with real transparency), without a simulator. The README shows the normal.png files.
// Usage: node scripts/preview.mjs [HH:MM] [battery%]     e.g. node scripts/preview.mjs 09:05 15
import { mkdirSync, writeFileSync, readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { run, svg, TARGETS } from './harness.mjs'
import { decodePNG, maskedPNG } from './png.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const font = `${root}assets/416x416-amazfit-gtr-mini/fonts/SpaceMono-Regular.ttf`
const [hm = '17:11', bat = '84'] = process.argv.slice(2)
const [h, m] = hm.split(':').map(Number)

// Quick Look renders an SVG into a square thumbnail and stretches a non-square one, so centre the face in a square
// viewBox, render, crop back to W×H, then make everything outside the screen shape transparent
function toPNG(face, file) {
  const { W, H, round } = face
  const S = Math.max(W, H)
  const tmp = mkdtempSync(`${tmpdir()}/preview-`)
  const square = svg(face, { font, square: true }).replace(
    `width="${W}" height="${H}">`,
    `width="${S}" height="${S}" viewBox="${(W - S) / 2} ${(H - S) / 2} ${S} ${S}">`
  )
  writeFileSync(`${tmp}/f.svg`, square)
  execFileSync('qlmanage', ['-t', '-s', String(S), '-o', tmp, `${tmp}/f.svg`], { stdio: 'ignore' })
  execFileSync('sips', ['-c', String(H), String(W), `${tmp}/f.svg.png`, '--out', `${tmp}/c.png`], { stdio: 'ignore' })
  const img = decodePNG(readFileSync(`${tmp}/c.png`))
  rmSync(tmp, { recursive: true })
  // screen shape: a circle, or the 80 px rounded rectangle svg() draws; 1 px soft edge
  const r = round ? W / 2 : 80
  const inside = (x, y) => {
    const qx = Math.abs(x - W / 2) - (W / 2 - r), qy = Math.abs(y - H / 2) - (H / 2 - r)
    const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r
    return Math.min(1, Math.max(0, 0.5 - d))
  }
  writeFileSync(file, maskedPNG(img, inside))
}

for (const target of Object.keys(TARGETS)) {
  const dir = `${root}preview/${target}`
  mkdirSync(dir, { recursive: true })
  for (const aod of [false, true]) {
    const face = run({ target, aod, now: { h, m }, sensors: { battery: Number(bat) } })
    const base = `${dir}/${aod ? 'aod' : 'normal'}`
    writeFileSync(`${base}.svg`, svg(face))
    try {
      toPNG(face, `${base}.png`)
    } catch {} // not macOS: open the .svg in a browser instead
    console.log(`preview/${target}/${aod ? 'aod' : 'normal'}.svg`)
  }
}
