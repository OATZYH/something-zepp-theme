// Renders the small dot text glyphs into assets/<target>/dot/<set>/<char code>.png (see GLYPH_SETS in
// watchface/dotfont.js). Each image is SMALL_COLS × SMALL_ROWS dots at the set's pitch; lit and unlit dots keep the clock's size ratio.
// Usage: npm run glyphs   (re-run after changing SMALL or GLYPH_SETS)
import { mkdirSync, rmSync, writeFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { rasterPNG } from './png.mjs'
import { SMALL_COLS, SMALL_ROWS, smallLit, GLYPH_SETS } from '../watchface/dotfont.js'
import { palette as C } from '../watchface/theme.js'

const root = fileURLToPath(new URL('..', import.meta.url))
// same ratios as the clock: lit radius 0.42 p, unlit 0.2 p
export const glyphDots = (ch, { pitch: p, color, off }) => {
  const dots = []
  for (let r = 0; r < SMALL_ROWS; r++)
    for (let c = 0; c < SMALL_COLS; c++) {
      const on = smallLit(ch, r, c)
      if (on || (off && ch !== ' ')) dots.push([(c + 0.5) * p, (r + 0.5) * p, on ? 0.42 * p : 0.2 * p, on ? C[color] : C.s2])
    }
  return dots
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let n = 0
  for (const target of readdirSync(`${root}assets`)) {
    rmSync(`${root}assets/${target}/dot`, { recursive: true, force: true })
    for (const [name, set] of Object.entries(GLYPH_SETS)) {
      const dir = `${root}assets/${target}/dot/${name}`
      mkdirSync(dir, { recursive: true })
      for (const ch of set.chars) {
        const dots = glyphDots(ch, set)
        const png = rasterPNG(SMALL_COLS * set.pitch, SMALL_ROWS * set.pitch, (x, y) => {
          for (const [cx, cy, r, col] of dots) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) return col
          return null
        })
        writeFileSync(`${dir}/${ch.charCodeAt(0)}.png`, png)
        n++
      }
    }
  }
  console.log(`${n} glyph images in assets/<target>/dot/`)
}
