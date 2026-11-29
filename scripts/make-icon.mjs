// Draws the icons. Usage: npm run icon   (macOS: the face render goes SVG → PNG through Quick Look)
//  - assets/<target>/icon.png: the face itself at 10:08. A watchface has no separate preview image: the watch's
//    face list (and the store) show icon.png, which zeus scales to the list size (e.g. 266 px on Bip 6).
//  - docs/logo.png: a 64×64 Something mark for the README: black disc, ring of dead dots, one red dot.
import { deflateSync } from 'node:zlib'
import { writeFileSync, readdirSync, mkdtempSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { run, svg, TARGETS } from './harness.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))

// ---- the face, per target ----
for (const dir of readdirSync(`${root}assets`)) {
  const target = Object.keys(TARGETS).find((t) => dir.endsWith(t))
  if (!target) continue
  const face = run({ target, now: { h: 10, m: 8, s: 0, h12: false } })
  const font = `${root}assets/${dir}/fonts/SpaceMono-Regular.ttf`
  const { W, H } = face
  const tmp = mkdtempSync(`${tmpdir()}/icon-`)
  // Quick Look renders into a square thumbnail and stretches a non-square SVG to fill it, so centre the face in a
  // square viewBox, then crop back to the screen size
  const S = Math.max(W, H)
  const square = svg(face, { font, square: true }).replace(
    `width="${W}" height="${H}">`,
    `width="${S}" height="${S}" viewBox="${(W - S) / 2} ${(H - S) / 2} ${S} ${S}">`
  )
  writeFileSync(`${tmp}/face.svg`, square)
  execFileSync('qlmanage', ['-t', '-s', String(S), '-o', tmp, `${tmp}/face.svg`], { stdio: 'ignore' })
  execFileSync('sips', ['-c', String(H), String(W), `${tmp}/face.svg.png`, '--out', `${root}assets/${dir}/icon.png`], { stdio: 'ignore' })
  rmSync(tmp, { recursive: true })
  console.log(`assets/${dir}/icon.png  ${W}×${H}`)
}

// ---- the 64×64 mark ----
const S = 64, SS = 4 // supersample for anti-aliasing
const px = new Float32Array(S * S * 4)
const dots = []
const ring = (n, R, r, col) => { for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI; dots.push([32 + R * Math.sin(a), 32 - R * Math.cos(a), r, col]) } }
const BG = [0, 0, 0], DEAD = [0x4a, 0x4a, 0x4a], FG = [0xf2, 0xf2, 0xf2], RED = [0xd7, 0x19, 0x21]
ring(24, 24, 1.6, DEAD)
// a dotted "G"-free mark: 3×3 lit matrix in the centre, like the glyph rice's home tile
for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [-1, 1], [0, 1], [1, 1], [1, 0]]) dots.push([32 + dx * 9, 32 + dy * 9, 3.2, FG])
dots.push([32, 8, 3.4, RED]) // the one live thing, at 12 o'clock
for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
  let acc = [0, 0, 0, 0]
  for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
    const fx = x + (sx + 0.5) / SS, fy = y + (sy + 0.5) / SS
    if ((fx - 32) ** 2 + (fy - 32) ** 2 > 32 ** 2) continue
    let c = BG
    for (const [cx, cy, r, col] of dots) if ((fx - cx) ** 2 + (fy - cy) ** 2 <= r * r) c = col
    acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]; acc[3] += 255
  }
  const n = SS * SS, i = (y * S + x) * 4
  const a = acc[3] / n
  px[i] = a ? acc[0] / (acc[3] / 255) : 0; px[i + 1] = a ? acc[1] / (acc[3] / 255) : 0; px[i + 2] = a ? acc[2] / (acc[3] / 255) : 0; px[i + 3] = a
}
const raw = Buffer.alloc(S * (S * 4 + 1))
for (let y = 0; y < S; y++) { raw[y * (S * 4 + 1)] = 0; for (let k = 0; k < S * 4; k++) raw[y * (S * 4 + 1) + 1 + k] = Math.round(px[y * S * 4 + k]) }
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]) }
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4); ihdr[8] = 8; ihdr[9] = 6
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
writeFileSync(`${root}docs/logo.png`, png)
console.log('docs/logo.png  64×64')
