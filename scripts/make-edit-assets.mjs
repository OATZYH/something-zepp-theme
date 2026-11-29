// Renders the edit-mode images into assets/<target>/edit/: the slot frames, the name-tag background, and one
// preview per stat showing a sample value in the face's own style (values come from the harness, so they
// always match the face's formatting). macOS only: SVG → PNG through Quick Look, then cropped with sips.
// Usage: npm run edit-assets   (re-run after adding a stat to STATS)
import { deflateSync } from 'node:zlib'
import { mkdirSync, mkdtempSync, writeFileSync, readdirSync, copyFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { run } from './harness.mjs'
import { palette as C } from '../watchface/theme.js'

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
function encodePNG(w, h, raw) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
  const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]) }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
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
      : text(17, 24, C.fg, s.text.text) + text(44, 12, C.grey, s.label.text))
  png(`${out}/${key.toLowerCase()}.png`, W, H, body)
}

// same images for every target
for (const target of readdirSync(`${root}assets`)) {
  mkdirSync(`${root}assets/${target}/edit`, { recursive: true })
  for (const f of readdirSync(out)) copyFileSync(`${out}/${f}`, `${root}assets/${target}/edit/${f}`)
}
console.log('edit images:', readdirSync(out).join(' '))
