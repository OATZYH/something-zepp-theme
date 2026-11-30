// Offline tests for the face's logic and layout. Usage: node --test scripts/
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { run, TARGETS, SHOW_LEVEL } from './harness.mjs'
import { COLS, ROWS, lit, GLYPH_SETS, glyphSrc } from '../watchface/dotfont.js'
import { palette as C, LOW_BATTERY } from '../watchface/theme.js'
import { existsSync, readdirSync } from 'node:fs'

const shown = (face) =>
  face.cells.map((grid) => grid.map((w) => w.radius === face.dot.on))
const expected = (digits) =>
  digits.map((d) => Array.from({ length: ROWS * COLS }, (_, k) => lit(d, Math.floor(k / COLS), k % COLS)))

test('every digit glyph is a 5×7 grid of # and .', async () => {
  for (let d = 0; d <= 9; d++)
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) assert.equal(typeof lit(d, r, c), 'boolean')
})

test('clock lights the dots of HH:MM, with a leading zero', () => {
  const { face } = run({ now: { h: 9, m: 5 } })
  assert.deepEqual(shown(face), expected([0, 9, 0, 5]))
})

// the face pauses when the wearer opens an app, a notification or a widget card: timers and callbacks stop
const delegate = (widgets) => widgets.find((w) => w.type === 'WIDGET_DELEGATE')

test('the same minute an hour later still redraws the hour', () => {
  const { face, set } = run({ now: { h: 10, m: 23 } })
  set({ h: 11, m: 23 })
  face.time.minute()
  assert.deepEqual(shown(face), expected([1, 1, 2, 3]))
})

test('the per-second tick catches a missed minute event', () => {
  const { face, set } = run({ now: { h: 10, m: 23, s: 10 } })
  set({ h: 10, m: 47, s: 11 })
  face.tick()
  assert.deepEqual(shown(face), expected([1, 0, 4, 7]))
})

test('coming back to the face redraws time, date, second dot and stats at once', () => {
  const { face, widgets, set, timers } = run({ now: { h: 10, m: 23, s: 5, date: 29, day: 7 }, sensors: { battery: 84 } })
  const d = delegate(widgets)
  assert.ok(d && d.resume_call && d.pause_call, 'no WIDGET_DELEGATE')
  d.pause_call()
  assert.ok(!timers.some((t) => t.live), 'the second timer still runs while paused')
  set({ h: 13, m: 5, s: 40, date: 30, day: 1 })
  d.resume_call()
  assert.deepEqual(shown(face), expected([1, 3, 0, 5]))
  assert.equal(face.date.text, 'MON 30 NOV')
  const [x, y] = face.rim[40]
  assert.deepEqual([face.sec.center_x, face.sec.center_y], [Math.round(x), Math.round(y)])
  assert.ok(timers[face.secTimer - 1].live, 'second timer restarted')
})

test('clock redraws when the minute ticks over', () => {
  const { face, set } = run({ now: { h: 23, m: 59 } })
  set({ h: 0, m: 0 })
  face.time.minute() // what onPerMinute would fire
  assert.deepEqual(shown(face), expected([0, 0, 0, 0]))
})

const litColors = (grid, face) => new Set(grid.filter((w) => w.radius === face.dot.on).map((w) => w.color))

test('hours are white, minutes red like the second dot', () => {
  const { face } = run({ now: { h: 17, m: 11 } })
  for (const i of [0, 1]) assert.deepEqual(litColors(face.cells[i], face), new Set([C.fg]))
  for (const i of [2, 3]) assert.deepEqual(litColors(face.cells[i], face), new Set([C.accent]))
})

test('12 h: 17:11 shows 05:11 with PM under the face; 24 h shows no AM/PM', () => {
  const pm = run({ now: { h: 17, m: 11, h12: true } }).face
  assert.deepEqual(shown(pm), expected([0, 5, 1, 1]))
  assert.equal(pm.ampm.text, 'PM')
  const am = run({ now: { h: 0, m: 30, h12: true } }).face
  assert.deepEqual(shown(am), expected([1, 2, 3, 0]))
  assert.equal(am.ampm.text, 'AM')
  assert.equal(run({ now: { h: 17, h12: false } }).face.ampm.text, '')
})

test('AM/PM sits at the bottom: below the bar, clear of the rim the second dot runs on', () => {
  for (const target of Object.keys(TARGETS)) {
    const { face } = run({ target, now: { h12: true } })
    const [l, r] = face.ampm.imgs
    const box = { x0: l.x, x1: r.x + r.w, y0: l.y, y1: l.y + l.h }
    assert.ok(box.y0 > face.slots[2].label.y + face.slots[2].label.h + 20, `${target}: AM/PM crowds the bottom bar`)
    // nearest rim point to the AM/PM glyphs, minus the second dot's radius (5)
    const gap = Math.min(...face.rim.map(([x, y]) => Math.hypot(Math.max(box.x0 - x, 0, x - box.x1), Math.max(box.y0 - y, 0, y - box.y1)))) - 5
    assert.ok(gap >= 10, `${target}: AM/PM is ${gap.toFixed(1)} px from the second dot`)
  }
})

test('the bottom bar sits clear of the battery bar', () => {
  for (const target of Object.keys(TARGETS)) {
    const { face } = run({ target })
    const barBottom = face.bar[0].center_y + face.bar[0].radius
    const valueTop = Math.min(...face.slots.flatMap((s) => s.text.imgs.map((w) => w.y)))
    assert.ok(valueTop - barBottom >= 16, `${target}: ${valueTop - barBottom} px between bar and values`)
  }
})

test('date reads DAY DD MON in small dots', () => {
  const { face } = run({ now: { date: 3, day: 1, month: 2 } })
  assert.equal(face.date.text, 'MON 03 FEB')
  assert.deepEqual(face.date.imgs.map((w) => w.src), [...'MON 03 FEB'].map((ch) => glyphSrc('g4', ch)))
})

// every character the dot text can show has an image, for every target
test('every glyph image exists for every target', () => {
  for (const target of readdirSync('assets'))
    for (const [set, { chars }] of Object.entries(GLYPH_SETS))
      for (const ch of chars) assert.ok(existsSync(`assets/${target}/${glyphSrc(set, ch)}`), `${target} ${set} '${ch}'`)
})

test('dot text: a character the set lacks shows as a space; glyphs sit one dot apart', () => {
  assert.equal(glyphSrc('f4', 'Q'), glyphSrc('f4', ' '))
  const { face } = run({ sensors: { steps: 8412 } })
  const [a, b] = face.slots[1].text.imgs
  assert.equal(b.x - a.x, 6 * GLYPH_SETS.f4.pitch)
})

test('red second dot sits on the rim point for the current second', () => {
  const { face, set } = run({ now: { s: 0 } })
  set({ s: 45 })
  face.tick()
  const [x, y] = face.rim[45]
  assert.deepEqual([face.sec.center_x, face.sec.center_y], [Math.round(x), Math.round(y)])
  assert.equal(face.sec.color, C.accent)
})

for (const target of Object.keys(TARGETS)) {
  test(`${target}: rim has 60 points, the first at 12 o'clock`, () => {
    const { face, W } = run({ target })
    assert.equal(face.rim.length, 60)
    assert.ok(Math.abs(face.rim[0][0] - W / 2) < 1)
  })

  test(`${target}: every widget fits on the screen`, () => {
    const { widgets, W, H } = run({ target })
    for (const w of widgets.filter((w) => w.type !== 'WIDGET_DELEGATE')) {
      const [x0, y0, x1, y1] =
        w.type === 'CIRCLE'
          ? [w.center_x - w.radius, w.center_y - w.radius, w.center_x + w.radius, w.center_y + w.radius]
          : [w.x, w.y, w.x + w.w, w.y + w.h]
      assert.ok(x0 >= 0 && y0 >= 0 && x1 <= W && y1 <= H, `${w.type} ${JSON.stringify([x0, y0, x1, y1])} off a ${W}×${H} screen`)
    }
  })
}

test('battery: 84% lights 17 of 20 dots in white', () => {
  const { face } = run({ sensors: { battery: 84 } })
  assert.equal(face.bar.filter((w) => w.color === C.fg).length, 17)
  assert.equal(face.slots[0].text.text, '84%')
  assert.equal(face.slots[0].text.set, 'f4')
})

test(`battery: ${LOW_BATTERY}% and below turns red`, () => {
  const { face } = run({ sensors: { battery: LOW_BATTERY } })
  assert.equal(face.slots[0].text.set, 'r4')
  assert.ok(face.bar.some((w) => w.color === C.red))
})

const labels = (widgets) => widgets.filter((w) => w.type === 'TEXT').map((w) => w.text)
const texts = (face) => face.slots.map((s) => s.text.text)
const groups = (widgets) => widgets.filter((w) => w.type === 'WATCHFACE_EDIT_GROUP')

test('bottom bar starts as BAT · STEPS · STAND', () => {
  const { face, widgets } = run({ sensors: { battery: 84, steps: 8412, stand: 7, standGoal: 12 } })
  assert.deepEqual(face.slots.map((s) => s.key), ['BAT', 'STEPS', 'STAND'])
  assert.deepEqual(texts(face), ['84%', '8412', '7/12'])
  for (const l of ['BAT', 'STEPS', 'STAND']) assert.ok(labels(widgets).includes(l))
})

test('firmware without edit mode shows the default picks', () => {
  const { face, widgets } = run({ edit: false, slots: ['KM', 'KM', 'KM'] })
  assert.deepEqual(face.slots.map((s) => s.key), ['BAT', 'STEPS', 'STAND'])
  assert.equal(groups(widgets).length, 0)
})

test('one edit group per slot, each offering every stat with a distinct type', () => {
  const { widgets } = run()
  const g = groups(widgets)
  assert.deepEqual(g.map((w) => w.edit_id), [101, 102, 103])
  for (const w of g) {
    const types = w.optional_types.map((o) => o.type)
    assert.ok(types.every((t) => typeof t === 'number'), `undefined edit type in ${JSON.stringify(types)}`)
    assert.equal(new Set(types).size, types.length, 'two options share an edit type')
    assert.equal(w.count, types.length)
    assert.ok(types.includes(w.default_type))
    // custom types (not a system edit_type) need a number ≥ 100000 and a title
    for (const o of w.optional_types.filter((o) => o.type >= 100000)) assert.ok(o.title_en, `custom type ${o.type} has no title`)
  }
})

test('in edit mode only the preview images show: slot text and AM/PM are hidden', () => {
  const { face } = run({ now: { h12: true } })
  for (const w of [...face.ampm.imgs, ...face.slots.flatMap((s) => [...s.text.imgs, s.label])])
    assert.equal(w.show_level & SHOW_LEVEL.ONLY_EDIT, 0, `${w.src || w.text} shows in edit mode`)
  assert.equal(face.slots[0].text.imgs[0].show_level & SHOW_LEVEL.ONLY_NORMAL, SHOW_LEVEL.ONLY_NORMAL)
})

for (const target of Object.keys(TARGETS))
  test(`${target}: the name tag sits under the slots, on screen and below the clock`, () => {
    const { widgets, face, H } = run({ target })
    const clockBottom = Math.max(...face.cells.flat().map((w) => w.center_y + w.radius))
    for (const g of groups(widgets)) {
      const top = g.y + g.tips_y
      assert.ok(top > clockBottom && top + 32 <= H, `${target}: tag at y ${top}–${top + 32}`)
    }
  })

test('every edit-mode image exists for every target', () => {
  const [w] = groups(run().widgets)
  const files = [w.select_image, w.un_select_image, w.tips_BG, ...w.optional_types.map((o) => o.preview)]
  for (const target of readdirSync('assets'))
    for (const f of files) assert.ok(existsSync(`assets/${target}/${f}`), `assets/${target}/${f} is missing`)
})

test('battery and steps can go in any slot; the same stat can show twice', () => {
  const { face } = run({ slots: ['STAND', 'BAT', 'BAT'], sensors: { battery: 12, stand: 7, standGoal: 12 } })
  assert.deepEqual(texts(face), ['7/12', '12%', '12%'])
  assert.equal(face.slots[1].text.set, 'r4')
  assert.deepEqual(texts(run({ slots: ['STEPS', 'PAI', 'STEPS'] }).face), ['8412', '86', '8412'])
})

test('NONE leaves a slot empty, so the bar can show fewer than 3 stats', () => {
  const { face } = run({ slots: ['NONE', 'STEPS', 'NONE'] })
  assert.deepEqual(texts(face), ['', '8412', ''])
  assert.deepEqual(face.slots.map((s) => s.label.text), ['', 'STEPS', ''])
})

test('STAND shows a bare count when there is no goal; BPM shows -- before the first reading', () => {
  assert.equal(run({ sensors: { stand: 3, standGoal: 0 } }).face.slots[2].text.text, '3')
  assert.equal(run({ slots: [, , 'BPM'], sensors: { hr: 64 } }).face.slots[2].text.text, '64')
  assert.equal(run({ slots: [, , 'BPM'], sensors: { hr: 0 } }).face.slots[2].text.text, '--')
})

// [stat, sensors, expected text]; the widest values each stat can reach, plus its empty state
const STAT_CASES = [
  ['BAT', { battery: 100 }, '100%'],
  ['STEPS', { steps: 12345 }, '12345'],
  ['STEPS', { steps: 123456 }, '99999'], // the spec caps steps at 5 digits; 6 would not fit
  ['KCAL', { kcal: 123456 }, '99999'],
  ['STAND', { stand: 12, standGoal: 12 }, '12/12'],
  ['PAI', { pai: 86.4 }, '86'],
  ['KCAL', { kcal: 412 }, '412'],
  ['KCAL', { kcal: 12345 }, '12345'],
  ['KM', { metres: 3240 }, '3.2'],
  ['KM', { metres: 99940 }, '99.9'],
  ['KM', { metres: 104200 }, '104'],
  ['SPO2', { spo2: 98 }, '98%'],
  ['SPO2', { spo2: 0 }, '--'],
  ['STRESS', { stress: 32 }, '32'],
  ['STRESS', { stress: 0 }, '--'],
  ['HILO', { forecast: [{ high: 24, low: 18 }] }, '24/18'],
  ['HILO', { forecast: [{ high: -3, low: -12 }] }, '-3°'],
  ['HILO', { forecast: [] }, '--'],
  ['HILO', { forecast: null }, '--'],
  ['WEEK', {}, 'W48'], // Sun 29 Nov 2026
]

for (const [stat, sensors, want] of STAT_CASES) {
  test(`${stat}: ${JSON.stringify(sensors)} → ${want}, and it fits the column`, () => {
    for (const target of Object.keys(TARGETS)) {
      const { face } = run({ target, slots: [stat, stat, stat], sensors })
      for (const { text, box } of face.slots) {
        assert.equal(text.text, want)
        assert.equal(text.set.slice(1), want.length > 4 ? '3' : '4', 'pitch')
        const shown = text.imgs.slice(0, want.length)
        const [x0, x1] = [shown[0].x, shown.at(-1).x + shown.at(-1).w]
        assert.ok(x0 >= box.x && x1 <= box.x + box.w, `${target}: ${want} spans ${x0}–${x1}, column ${box.x}–${box.x + box.w}`)
      }
    }
  })
}

test('ISO week edges: 1 Jan 2027 is week 53, 4 Jan 2027 is week 1', () => {
  const week = (now) => run({ slots: [, , 'WEEK'], now }).face.slots[2].text.text
  assert.equal(week({ year: 2027, month: 1, date: 1, day: 5 }), 'W53')
  assert.equal(week({ year: 2027, month: 1, date: 4, day: 1 }), 'W1')
})

test('stats without a change event refresh on the minute redraw', () => {
  const { face, set } = run({ slots: [, , 'WEEK'], now: { year: 2026, month: 11, date: 29, m: 59 } })
  set({ month: 11, date: 30, day: 1, h: 0, m: 0 })
  face.time.minute()
  assert.equal(face.slots[2].text.text, 'W49')
})

test('a lifecycle error is logged with its stack line by line, not swallowed silently', () => {
  const { logs } = run({ strict: false, sensors: { battery: new Error('battery sensor broke') } })
  const errors = logs.filter((l) => l.level === 'error').map((l) => l.msg)
  assert.ok(errors.some((m) => m.includes('build') && m.includes('battery sensor broke')), JSON.stringify(errors))
  assert.ok(errors.length > 1, 'the stack is not logged line by line')
})

test('AOD: only grey digits and the date — no red, no rim, no timers', () => {
  const { face, widgets, timers } = run({ aod: true })
  const visible = widgets.filter((w) => w.type === 'CIRCLE' && w.alpha !== 0)
  assert.ok(visible.every((w) => w.color === C.grey), 'a non-grey dot is drawn in AOD')
  assert.equal(widgets.filter((w) => w.type === 'TEXT' && w.text).length, 0, 'no text widgets')
  const shown = widgets.filter((w) => w.type === 'IMG' && !w.src.endsWith('/32.png'))
  assert.ok(shown.every((w) => w.src.startsWith('dot/m4/')), 'AOD dot text is mute, without unlit dots')
  assert.equal(shown.length, face.date.text.replace(/ /g, '').length, 'only the date shows')
  assert.equal(face.sec, undefined)
  assert.equal(groups(widgets).length, 0, 'no edit groups in AOD')
  assert.equal(timers.filter((t) => t.live).length, 0)
})
