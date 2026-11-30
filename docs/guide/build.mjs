// Builds docs/guide/index.html: injects verbatim source slices from the repo into page.tpl.html.
// Re-run after changing watchface code: node docs/guide/build.mjs
//
// Nothing here is a hard-coded line number. Snippets and knob locations are found by text anchors, so edits that
// shift lines are picked up on rebuild, and an anchor that no longer matches fails the build instead of going stale.
//   snippet:  [file, startText, endText]  — endText is searched from the start line on
//   anchor:   "text"   line containing text      "=text"  line exactly equal to text
//             "...~N"  then move N lines (N may be negative)
//   template: 'index.js:@text~N'  → 'index.js:a-b' (a knob location, a = line of text, b = a + N)
//             {{harness.mjs:@text}} → harness.mjs:a     (a location inside prose)
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const here = fileURLToPath(new URL('.', import.meta.url))
const repo = process.argv[2] ?? fileURLToPath(new URL('../..', import.meta.url))

const PATHS = {
  'index.js': 'watchface/index.js',
  'theme.js': 'watchface/theme.js',
  'dotfont.js': 'watchface/dotfont.js',
  'app.json': 'app.json',
  'harness.mjs': 'scripts/harness.mjs',
}
const files = {}
for (const p of Object.values(PATHS)) files[p] = readFileSync(`${repo}/${p}`, 'utf8').split('\n')

// 1-based line of an anchor in file, searching from line `from`
function find(file, spec, from = 1) {
  const [, text, off] = /^(.*?)(?:~(-?\d+))?$/.exec(spec)
  const exact = text.startsWith('=')
  const needle = exact ? text.slice(1) : text
  const lines = files[file]
  for (let i = from - 1; i < lines.length; i++)
    if (exact ? lines[i] === needle : lines[i].includes(needle)) return i + 1 + Number(off ?? 0)
  throw new Error(`anchor not found in ${file} (from line ${from}): ${spec}`)
}

const R = {
  imports: ['index.js', "from '@zos/ui'", "from './dotfont'"],
  consts: ['index.js', 'const DAYS', 'const SPAN'],
  slots: ['index.js', '// ---- bottom bar: three slots', 'const typeOf'],
  rim: ['index.js', '// 60 points evenly', '=}'],
  dot: ['index.js', '// CIRCLE ignores a partial', 'w.setProperty(prop.MORE, w.opts)~1'],
  label: ['index.js', 'function label(', '=}'],
  init: ['index.js', 'WatchFace(guarded({', 'this.dot = { on'],
  guarded: ['index.js', '// The framework swallows errors', '=}'],
  buildDate: ['index.js', '// ---- date:', 'this.date = dotText('],
  dotText: ['index.js', '// A line of small dot text', '=}'],
  small: ['dotfont.js', '// ---- small dot text', 'export const glyphSrc~1'],
  buildClock: ['index.js', '// ---- clock:', '// ---- AM / PM~-2'],
  buildAmpm: ['index.js', '// ---- AM / PM', 'this.ampm = dotText('],
  buildTail: ['index.js', 'if (!this.aod) this.buildLive', '=  },'],
  rimLive: ['index.js', '// everything that only lives', 'this.secTimer = setInterval'],
  bar: ['index.js', '// ---- battery: dotted', '=    )'],
  stats: ['index.js', '// ---- bottom bar: three user-picked', '=  },'],
  slot: ['index.js', '=  buildSlot(slot, x, y, w) {', '=  },'],
  passive: ['index.js', '// stats without a change event (BAT', '=  },'],
  tick: ['index.js', '=  tick() {', '=  },'],
  drawTime: ['index.js', '=  drawTime(force) {', '=  },'],
  drawBattery: ['index.js', '=  drawBattery() {', '=  },'],
  destroy: ['index.js', '=  onDestroy() {', '=}))'],
  theme: ['theme.js', '// Something theme', 'export const LOW_BATTERY'],
  dotfont: ['dotfont.js', '// 5×7', 'return GLYPHS[d]~1'],
  appjson: ['app.json', '"permissions"', '"designWidth"~1'],
  harnessPerm: ['harness.mjs', '// APIs that throw PERMISSION', '=}'],
  harnessFakes: ['harness.mjs', 'Battery: class', 'Stand: class'],
  harnessEdit: ['harness.mjs', "if (type === 'WATCHFACE_EDIT_GROUP')", '=    }'],
}
const snippets = {}
for (const [k, [short, a, b]] of Object.entries(R)) {
  const file = PATHS[short]
  const start = find(file, a)
  const end = find(file, b, start)
  snippets[k] = { file, start, end, code: files[file].slice(start - 1, end).join('\n') }
}

const glyphs = {}
for (const m of files['watchface/dotfont.js'].join('\n').matchAll(/(\d): \[([^\]]+)\]/g))
  glyphs[m[1]] = m[2].split(',').map((s) => s.trim().replace(/'/g, ''))
// the small dot font and glyph sets, read by importing dotfont.js itself
const dotfont = await import(`${repo}watchface/dotfont.js`)
const small = {}
for (const ch of new Set(Object.values(dotfont.GLYPH_SETS).flatMap((g) => [...g.chars])))
  small[ch] = Array.from({ length: dotfont.SMALL_ROWS }, (_, r) => Array.from({ length: dotfont.SMALL_COLS }, (_, c) => (dotfont.smallLit(ch, r, c) ? '#' : '.')).join(''))
const sets = Object.fromEntries(Object.entries(dotfont.GLYPH_SETS).map(([k, g]) => [k, { pitch: g.pitch, color: g.color }]))
const palette = {}
for (const m of files['watchface/theme.js'].join('\n').matchAll(/(\w+): 0x([0-9a-fA-F]{6}),\s*\/\/ (.*)/g))
  palette[m[1]] = { hex: '#' + m[2].toUpperCase(), note: m[3] }

const loc = (short, spec) => {
  const [, text, n] = /^(.*?)(?:~(\d+))?$/.exec(spec)
  const a = find(PATHS[short], text)
  return n ? `${short}:${a}-${a + Number(n)}` : `${short}:${a}`
}

const json = (o) => JSON.stringify(o).replace(/<\//g, '<\\/')
let html = readFileSync(`${here}page.tpl.html`, 'utf8')
html = html.replace(/'([\w.]+):@([^']+)'/g, (_, f, spec) => `'${loc(f, spec)}'`)
html = html.replace(/\{\{([\w.]+):@([^}]+)\}\}/g, (_, f, spec) => loc(f, spec))
html = html.replace('/*__DATA__*/', `const SNIP = ${json(snippets)};\nconst GLYPHS0 = ${json(glyphs)};\nconst PAL0 = ${json(palette)};\nconst SMALL0 = ${json(small)};\nconst SETS0 = ${json(sets)};`)

// template = <title>/<link>/<style> head part, then the body starting at the wrapper div
const cut = html.indexOf('<div class="wrap">')
html = `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n${html.slice(0, cut)}</head>\n<body>\n${html.slice(cut)}\n</body>\n</html>\n`
writeFileSync(`${here}index.html`, html)
console.log('ok', Object.keys(snippets).length, 'snippets', Object.keys(glyphs).length, 'glyphs', Object.keys(palette).length, 'colours')
