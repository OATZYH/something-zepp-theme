// Renders the edit-mode images into assets/<target>/edit/: the slot frames, the name-tag background, and one
// preview per stat showing a sample value in the face's own style (values come from the harness, so they
// always match the face's formatting). macOS only: SVG → PNG through Quick Look, then cropped with sips.
// Usage: npm run edit-assets   (re-run after adding a stat to STATS)
import { mkdirSync, mkdtempSync, writeFileSync, readdirSync, copyFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { run } from './harness.mjs'
import { palette as C } from '../watchface/theme.js'
import { SMALL_COLS, SMALL_ROWS, GLYPH_SETS, valueSet } from '../watchface/dotfont.js'
import { encodePNG } from './png.mjs'
import { glyphDots } from './make-glyphs.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const FONT = `${root}assets/416x416-amazfit-gtr-mini/fonts/SpaceMono-Regular.ttf`
const hex = (c) => '#' + c.toString(16).padStart(6, '0')
const W = 104, H = 54 // the slot's edit group (see buildSlot)

// Quick Look renders an SVG into a square thumbnail, and draws small SVGs at a fraction of the thumbnail. So:
// draw centred in a square, render it at 416 px, scale down to S and crop back to w×h
const BIG = 416
function png(file, w, h, body) {
  const S = Math.max(w, h)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${BIG}" height="${BIG}" viewBox="0 0 ${S} ${S}">` +
    `<style>@font-face{font-family:SM;src:url("file://${FONT}")}text{font-family:SM}</style>` +
    `<g transform="translate(${(S - w) / 2} ${(S - h) / 2})">${body}</g></svg>`
  const dir = mkdtempSync(`${tmpdir()}/edit-`)
  writeFileSync(`${dir}/a.svg`, svg)
  execFileSync('qlmanage', ['-t', '-s', String(BIG), '-o', dir, `${dir}/a.svg`], { stdio: 'ignore' })
  execFileSync('sips', ['-z', String(S), String(S), `${dir}/a.svg.png`, '--out', `${dir}/b.png`], { stdio: 'ignore' })
  execFileSync('sips', ['-c', String(h), String(w), `${dir}/b.png`, '--out', file], { stdio: 'ignore' })
  rmSync(dir, { recursive: true })
}

const text = (y, size, color, s) =>
  `<text x="${W / 2}" y="${y}" font-size="${size}" letter-spacing="${Math.round(size / 6)}" fill="${hex(color)}" text-anchor="middle" dominant-baseline="central">${s}</text>`
// the slot's value in small dots, laid out like dotText() in the face (centred, middle at y 15)
function dotValue(str, alarm) {
  const set = valueSet(str, alarm)
  const p = GLYPH_SETS[set].pitch, adv = (SMALL_COLS + 1) * p
  const x0 = W / 2 - (str.length * adv - p) / 2, y0 = 15 - (SMALL_ROWS * p) / 2
  return [...str].flatMap((ch, i) =>
    glyphDots(ch, GLYPH_SETS[set]).map(([x, y, r, col]) => `<circle cx="${x0 + i * adv + x}" cy="${y0 + y}" r="${r}" fill="${hex(col)}"/>`)
  ).join('')
}

// Quick Look loses transparency, so the frames and the tag (drawn over the face) are rasterised here instead:
// a rounded rectangle, filled or stroked, anti-aliased by 4×4 supersampling
function roundRect(file, w, h, r, color, stroke) {
  const rgb = [color >> 16, (color >> 8) & 255, color & 255], N = 4
  // signed distance to the rounded rectangle's edge (negative inside)
  const sd = (x, y) => {
    const qx = Math.abs(x - w / 2) - (w / 2 - r), qy = Math.abs(y - h / 2) - (h / 2 - r)
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r
  }
  const raw = Buffer.alloc(h * (w * 4 + 1))
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let hit = 0
      for (let i = 0; i < N * N; i++) {
        const d = sd(x + ((i % N) + 0.5) / N, y + (Math.floor(i / N) + 0.5) / N)
        if (stroke ? d <= 0 && d > -stroke : d <= 0) hit++
      }
      const o = y * (w * 4 + 1) + 1 + x * 4
      raw[o] = rgb[0], raw[o + 1] = rgb[1], raw[o + 2] = rgb[2], raw[o + 3] = Math.round((hit / (N * N)) * 255)
    }
  writeFileSync(file, encodePNG(w, h, raw))
}

const out = `${root}preview/edit`
mkdirSync(out, { recursive: true })
roundRect(`${out}/select.png`, W, H, 10, C.accent, 2)
roundRect(`${out}/unselect.png`, W, H, 10, C.mute, 2)
roundRect(`${out}/tips.png`, 100, 32, 16, C.fg) // the system writes the name in dark text

// one preview per option the edit group offers, with the value the face would show for the harness's sample data
const { widgets } = run()
const group = widgets.find((w) => w.type === 'WATCHFACE_EDIT_GROUP')
for (const { preview } of group.optional_types) {
  const key = preview.match(/edit\/(\w+)\.png/)[1].toUpperCase()
  const s = run({ slots: [key] }).face.slots[0]
  const body = `<rect width="${W}" height="${H}" fill="#000"/>` +
    (key === 'NONE'
      ? text(H / 2, 12, C.mute, 'EMPTY')
      : dotValue(s.text.text, s.text.set[0] === 'r') + text(42, 13, C.grey, s.label.text))
  png(`${out}/${key.toLowerCase()}.png`, W, H, body)
}

// same images for every target
for (const target of readdirSync(`${root}assets`)) {
  mkdirSync(`${root}assets/${target}/edit`, { recursive: true })
  for (const f of readdirSync(out)) copyFileSync(`${out}/${f}`, `${root}assets/${target}/edit/${f}`)
}
console.log('edit images:', readdirSync(out).join(' '))
