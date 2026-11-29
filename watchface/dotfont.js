// 5×7 dot-matrix digits in the spirit of the rice's Doto clock. '#' = lit dot.
export const COLS = 5
export const ROWS = 7

const GLYPHS = {
  0: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  1: ['..#..', '.##..', '#.#..', '..#..', '..#..', '..#..', '#####'],
  2: ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  3: ['.###.', '#...#', '....#', '..##.', '....#', '#...#', '.###.'],
  4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  6: ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
  7: ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  9: ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
}

// lit(d, row, col) → whether that dot is on for digit d
export function lit(d, row, col) {
  return GLYPHS[d][row][col] === '#'
}

// ---- small dot text: the date, the bottom-bar values and AM/PM ----
// 5×7 like the clock, but at a smaller pitch (see GLYPH_SETS). Drawn from pre-rendered glyph images (one IMG per
// character, see scripts/make-glyphs.mjs) rather than CIRCLE widgets: a CIRCLE per dot would add hundreds of
// widgets to the face. Rows top to bottom, '#' = lit dot; the digits are the clock's own.
export const SMALL_COLS = 5
export const SMALL_ROWS = 7
const SMALL = {
  A: '.###.|#...#|#...#|#####|#...#|#...#|#...#', B: '####.|#...#|#...#|####.|#...#|#...#|####.',
  C: '.###.|#...#|#....|#....|#....|#...#|.###.', D: '####.|#...#|#...#|#...#|#...#|#...#|####.',
  E: '#####|#....|#....|####.|#....|#....|#####', F: '#####|#....|#....|####.|#....|#....|#....',
  G: '.###.|#...#|#....|#.###|#...#|#...#|.####', H: '#...#|#...#|#...#|#####|#...#|#...#|#...#',
  I: '.###.|..#..|..#..|..#..|..#..|..#..|.###.', J: '..###|...#.|...#.|...#.|...#.|#..#.|.##..',
  K: '#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#', L: '#....|#....|#....|#....|#....|#....|#####',
  M: '#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#', N: '#...#|#...#|##..#|#.#.#|#..##|#...#|#...#',
  O: '.###.|#...#|#...#|#...#|#...#|#...#|.###.', P: '####.|#...#|#...#|####.|#....|#....|#....',
  Q: '.###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#', R: '####.|#...#|#...#|####.|#.#..|#..#.|#...#',
  S: '.####|#....|#....|.###.|....#|....#|####.', T: '#####|..#..|..#..|..#..|..#..|..#..|..#..',
  U: '#...#|#...#|#...#|#...#|#...#|#...#|.###.', V: '#...#|#...#|#...#|#...#|#...#|.#.#.|..#..',
  W: '#...#|#...#|#...#|#.#.#|#.#.#|#.#.#|.#.#.', X: '#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#',
  Y: '#...#|#...#|.#.#.|..#..|..#..|..#..|..#..', Z: '#####|....#|...#.|..#..|.#...|#....|#####',
  '%': '##..#|##..#|...#.|..#..|.#...|#..##|#..##', '/': '....#|....#|...#.|..#..|.#...|#....|#....',
  '.': '.....|.....|.....|.....|.....|.....|..#..', '-': '.....|.....|.....|.###.|.....|.....|.....',
  '°': '.##..|#..#.|#..#.|.##..|.....|.....|.....', ' ': '.....|.....|.....|.....|.....|.....|.....',
}
for (let d = 0; d <= 9; d++) SMALL[d] = GLYPHS[d].join('|')
export const smallLit = (ch, row, col) => (SMALL[ch] || SMALL[' ']).split('|')[row][col] === '#'

// Glyph image sets: <set>/<char code>.png under assets/<target>/dot/. color is a palette key; off would also draw
// the unlit dots (in C.s2, like the clock), but at this size they make the text noisy, so every set leaves them
// out. A character a set lacks shows as a space.
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 '
const VALUES = '0123456789%/.-°W '
export const GLYPH_SETS = {
  g4: { pitch: 4, color: 'grey', off: false, chars: LETTERS }, // date, AM/PM
  m4: { pitch: 4, color: 'mute', off: false, chars: LETTERS }, // date, AM/PM in AOD
  f4: { pitch: 4, color: 'fg', off: false, chars: VALUES }, // values up to 4 characters
  f3: { pitch: 3, color: 'fg', off: false, chars: VALUES }, // 5-character values (12/12, 12345)
  r4: { pitch: 4, color: 'red', off: false, chars: VALUES }, // low battery
  r3: { pitch: 3, color: 'red', off: false, chars: VALUES },
}
// the set for a bottom-bar value: red for an alarm, and the smaller pitch for 5 characters so they fit 104 px
export const valueSet = (str, alarm) => (alarm ? 'r' : 'f') + (str.length > 4 ? 3 : 4)
export const glyphSrc = (set, ch) =>
  `dot/${set}/${(GLYPH_SETS[set].chars.includes(ch) ? ch : ' ').charCodeAt(0)}.png`
