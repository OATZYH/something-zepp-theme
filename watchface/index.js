import { createWidget, widget, prop, align, text_style, edit_type, show_level } from '@zos/ui'
import { getScene, SCENE_AOD } from '@zos/app'
import { log } from '@zos/utils'
import { getDeviceInfo, SCREEN_SHAPE_ROUND } from '@zos/device'
import { Time, Battery, Step, HeartRate, Stand, Pai, Calorie, Distance, BloodOxygen, Stress, Weather, TIME_HOUR_FORMAT_12 } from '@zos/sensor'
import { palette as C, fonts, LOW_BATTERY } from './theme'
import { COLS, ROWS, lit, SMALL_COLS, SMALL_ROWS, GLYPH_SETS, glyphSrc, valueSet } from './dotfont'

const logger = log.getLogger('something')

// The framework swallows errors thrown in a watchface's hooks and truncates long log lines, so a bug on the watch
// fails silently. Wrap every method: log the error, then its stack one line per log call.
function guarded(face) {
  for (const k of Object.keys(face)) {
    const fn = face[k]
    if (typeof fn !== 'function') continue
    face[k] = function (...args) {
      try {
        return fn.apply(this, args)
      } catch (e) {
        logger.error(`${k}: ${e}`)
        if (e && e.stack) e.stack.split(/\n/).forEach((line) => logger.error(line))
      }
    }
  }
  return face
}

const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
const BAR_DOTS = 20
// matrix column where each of the four digits starts: HH (0, 6) · colon (12) · MM (14, 20)
const DIGIT_COL = [0, 6, 14, 20]
const COLON_COL = 12
const SPAN = 24 // first to last dot column

// ---- bottom bar: three slots, each one picked by the user on the watch ----
// Long-press the face → pencil → tap a slot to choose what it shows (any STATS key below). These are the
// picks before the user changes anything. Only the picked stats create a sensor, so the rest cost nothing;
// app.json lists every option's permission because the user can pick any of them.
const SLOTS = [
  { id: 101, dx: -112, pick: 'BAT' },
  { id: 102, dx: 0, pick: 'STEPS' },
  { id: 103, dx: 112, pick: 'STAND' },
]

// sensors with a change event; stats without watch/unwatch redraw each minute and on battery change instead
const onChange = { watch: (s, cb) => s.onChange(cb), unwatch: (s, cb) => s.offChange(cb) }
const dash = (v) => (v > 0 ? String(v) : '--')
// edit: the system edit_type for the option, or a custom type number (≥ 100000) with its own title
// values must stay within 5 characters: 4 fit the 104 px column at pitch 4, a 5th drops it to pitch 3
const STATS = {
  // battery %, red at LOW_BATTERY and below; shares the battery bar's sensor
  BAT: {
    label: 'BAT',
    edit: 'BATTERY',
    sensor: (face) => face.battery,
    text: (s) => `${s.getCurrent()}%`,
    alarm: (s) => s.getCurrent() <= LOW_BATTERY, // drawn red
  },
  // steps today, e.g. 8412; capped at 5 digits (the spec's maximum) so it always fits
  STEPS: { label: 'STEPS', edit: 'STEP', sensor: () => new Step(), text: (s) => String(Math.min(s.getCurrent(), 99999)), ...onChange },
  // hours stood today out of the goal, e.g. 7/12
  STAND: {
    label: 'STAND',
    edit: 'STAND',
    sensor: () => new Stand(),
    text: (s) => (s.getTarget() > 0 ? `${s.getCurrent()}/${s.getTarget()}` : String(s.getCurrent())),
    ...onChange,
  },
  // last heart-rate reading; -- until there is one
  BPM: {
    label: 'BPM',
    edit: 'HEART',
    sensor: () => new HeartRate(),
    text: (s) => dash(s.getLast()),
    watch: (s, cb) => s.onLastChange(cb),
    unwatch: (s, cb) => s.offLastChange(cb),
  },
  // PAI over the last 7 days, e.g. 86 (no change event)
  PAI: { label: 'PAI', edit: 'PAI', sensor: () => new Pai(), text: (s) => String(Math.round(s.getTotal())) },
  // calories burned today, e.g. 412
  KCAL: { label: 'KCAL', edit: 'CAL', sensor: () => new Calorie(), text: (s) => String(Math.min(s.getCurrent(), 99999)), ...onChange },
  // distance today; the sensor reports metres → 3.2, 12.4, 104
  KM: {
    label: 'KM',
    edit: 'DISTANCE',
    sensor: () => new Distance(),
    text: (s) => {
      const km = s.getCurrent() / 1000
      return km < 100 ? km.toFixed(1) : String(Math.round(km))
    },
    ...onChange,
  },
  // last blood-oxygen reading, e.g. 98%; -- until there is one
  SPO2: {
    label: 'SPO2',
    edit: 'SPO2',
    sensor: () => new BloodOxygen(),
    text: (s) => {
      const v = (s.getCurrent() || {}).value
      return v > 0 ? `${v}%` : '--'
    },
    ...onChange,
  },
  // last stress reading, 1–100; -- until there is one
  STRESS: { label: 'STRESS', edit: 'STRESS', sensor: () => new Stress(), text: (s) => dash((s.getCurrent() || {}).value), ...onChange },
  // today's forecast high/low from the phone, e.g. 24/18; just the high (-12°) when both won't fit; no change event
  HILO: {
    label: 'HI/LO',
    edit: 'WEATHER',
    sensor: () => new Weather(),
    text: (s) => {
      try {
        const f = s.getForecastWeather().forecastData
        if (!f || !f.count) return '--'
        const { high, low } = f.data[0]
        const both = `${high}/${low}`
        return both.length <= 5 ? both : `${high}°`
      } catch (e) {
        return '--' // no forecast synced from the phone yet
      }
    },
  },
  // ISO week number, e.g. W48; no sensor, no permission — reads the face's clock
  WEEK: {
    label: 'WEEK',
    edit: 100001,
    title: 'Week number',
    sensor: (face) => face.time,
    text: (t) => `W${isoWeek(t.getFullYear(), t.getMonth(), t.getDate())}`,
  },
  // an empty slot, for a bar with fewer than three stats
  NONE: { label: '', edit: 100002, title: 'Empty', sensor: () => null, text: () => '' },
}

// edit mode lives in @zos/ui on newer firmware; older 2.x firmware only has the legacy hmUI global.
// null → no edit mode: every slot shows its SLOTS pick
const ui = edit_type && widget.WATCHFACE_EDIT_GROUP ? { widget, prop, edit_type, show_level, createWidget } : typeof hmUI !== 'undefined' && hmUI.edit_type ? hmUI : null
const typeOf = (key) => (typeof STATS[key].edit === 'number' ? STATS[key].edit : ui.edit_type[STATS[key].edit])

// ISO 8601 week (weeks start Monday; week 1 holds the year's first Thursday). month is 1–12
function isoWeek(year, month, date) {
  const DAY = 86400000
  const t = Date.UTC(year, month - 1, date)
  const thursday = t + (3 - ((new Date(t).getUTCDay() + 6) % 7)) * DAY
  const jan1 = Date.UTC(new Date(thursday).getUTCFullYear(), 0, 1)
  return 1 + Math.floor((thursday - jan1) / DAY / 7)
}

// 60 points evenly spaced along the screen edge, clockwise from 12 o'clock
function rim(W, H, round) {
  const inset = 10
  if (round) {
    const R = W / 2 - inset
    return Array.from({ length: 60 }, (_, i) => {
      const a = (i / 60) * 2 * Math.PI
      return [W / 2 + R * Math.sin(a), H / 2 - R * Math.cos(a)]
    })
  }
  // rounded rectangle: walk its perimeter by arc length
  const x0 = inset, y0 = inset, x1 = W - inset, y1 = H - inset
  const r = Math.min(80, (x1 - x0) / 2, (y1 - y0) / 2)
  const sw = x1 - x0 - 2 * r, sh = y1 - y0 - 2 * r, arc = (Math.PI * r) / 2
  // segments starting at top centre, clockwise
  const segs = [
    { len: sw / 2, at: (t) => [W / 2 + t, y0] },
    { len: arc, at: (t) => corner(x1 - r, y0 + r, -Math.PI / 2 + t / r) },
    { len: sh, at: (t) => [x1, y0 + r + t] },
    { len: arc, at: (t) => corner(x1 - r, y1 - r, t / r) },
    { len: sw, at: (t) => [x1 - r - t, y1] },
    { len: arc, at: (t) => corner(x0 + r, y1 - r, Math.PI / 2 + t / r) },
    { len: sh, at: (t) => [x0, y1 - r - t] },
    { len: arc, at: (t) => corner(x0 + r, y0 + r, Math.PI + t / r) },
    { len: sw / 2, at: (t) => [x0 + r + t, y0] },
  ]
  function corner(cx, cy, a) {
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)]
  }
  const total = segs.reduce((s, g) => s + g.len, 0)
  return Array.from({ length: 60 }, (_, i) => {
    let d = (i / 60) * total
    for (const g of segs) {
      if (d <= g.len) return g.at(d)
      d -= g.len
    }
    return segs[0].at(0)
  })
}

// CIRCLE ignores a partial prop.MORE (the dot never changes on device), so every dot keeps its full options
// and an update re-sends all of them
function dot(opts) {
  const w = createWidget(widget.CIRCLE, opts)
  w.opts = opts
  return w
}
function setDot(w, patch) {
  w.opts = Object.assign({}, w.opts, patch)
  w.setProperty(prop.MORE, w.opts)
}

// awake face and AOD only: in edit mode the system draws each slot's preview image instead, so live text would
// sit on top of it (and the AM/PM would sit under the slot's name tag)
const notInEdit = () => (ui ? { show_level: ui.show_level.ONLY_NORMAL | ui.show_level.ONAL_AOD } : {})

// A line of small dot text: n IMG widgets, one per character, centred on (cx, cy). show(str, set) lays the string
// out in a GLYPH_SETS set; unused positions show a blank glyph. Like setDot, every update re-sends all options.
function dotText(cx, cy, n, set, more) {
  const t = { set, text: '' }
  t.imgs = Array.from({ length: n }, () => {
    const opts = Object.assign({ x: 0, y: 0, w: 1, h: 1, src: glyphSrc(set, ' ') }, more)
    const w = createWidget(widget.IMG, opts)
    w.opts = opts
    return w
  })
  t.show = (str, s = set) => {
    const p = GLYPH_SETS[s].pitch
    const adv = (SMALL_COLS + 1) * p // a glyph plus a one-dot gap
    const x0 = Math.round(cx - (str.length * adv - p) / 2)
    t.imgs.forEach((w, i) => {
      w.opts = Object.assign({}, w.opts, {
        x: x0 + i * adv,
        y: Math.round(cy - (SMALL_ROWS * p) / 2),
        w: SMALL_COLS * p,
        h: SMALL_ROWS * p,
        src: glyphSrc(s, str[i] || ' '),
      })
      w.setProperty(prop.MORE, w.opts)
    })
    t.set = s
    t.text = str
  }
  return t
}

function label(x, y, w, h, size, color, text, more) {
  return createWidget(widget.TEXT, {
    x, y, w, h,
    color,
    text_size: size,
    char_space: Math.round(size / 6),
    align_h: align.CENTER_H,
    align_v: align.CENTER_V,
    text_style: text_style.NONE,
    font: fonts.mono,
    text,
    ...more,
  })
}

WatchFace(guarded({
  onInit() {
    this.aod = getScene() === SCENE_AOD
    this.time = new Time()
    this.shownTime = '' // the date and HH:MM on screen, so a redraw is skipped only when nothing changed
  },

  build() {
    const { width: W, height: H, screenShape } = getDeviceInfo()
    const round = screenShape === SCREEN_SHAPE_ROUND
    const cx = W / 2
    const cy = H / 2
    const p = Math.floor((W * 0.8) / (SPAN + 1)) // dot pitch
    const left = cx - (SPAN * p) / 2
    const top = cy - 4 * p // first dot row; the block sits a pitch above centre
    this.dot = { on: Math.round(p * 0.42), off: Math.round(p * 0.2) }

    // ---- date: SAT 29 NOV in small dots ----
    this.date = dotText(cx, top - p - 26, 10, this.aod ? 'm4' : 'g4')

    // ---- clock: 4 digits × 5×7 dots, plus a two-dot colon ----
    this.cells = DIGIT_COL.map((col0) => {
      const grid = []
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          grid.push(
            dot({
              center_x: left + (col0 + c) * p,
              center_y: top + r * p,
              radius: this.dot.off,
              // AOD: unlit dots vanish (alpha 0) so only the digits draw
              color: C.s2,
              alpha: this.aod ? 0 : 255,
            })
          )
        }
      }
      return grid
    })
    for (const r of [2, 4]) {
      dot({
        center_x: left + COLON_COL * p,
        center_y: top + r * p,
        radius: this.dot.on,
        color: this.aod ? C.grey : C.fg,
      })
    }

    // ---- AM / PM: at the bottom of the screen, only when the watch is set to 12 h ----
    // centre 44 px up from the bottom edge: the glyphs end ~16 px above the rim, so the red second dot passes clear.
    // Zepp's spec keeps the bottom free for system status dots; AM/PM is secondary, so it stays here by choice
    this.ampm = dotText(cx, H - 44, 2, this.aod ? 'm4' : 'g4', notInEdit())

    if (!this.aod) this.buildLive(W, H, round, cx, top, p)

    this.drawTime(true)
    // The face pauses while the wearer is in an app, a notification or a widget card, and timers and callbacks stop
    // with it. resume_call redraws everything the moment the face is back, so it never shows a stale time.
    const DELEGATE = widget.WIDGET_DELEGATE || (typeof hmUI !== 'undefined' && hmUI.widget.WIDGET_DELEGATE)
    if (DELEGATE) createWidget(DELEGATE, { resume_call: () => this.resume(), pause_call: () => this.pause() })
    // minute redraw: onPerMinute (API 2.1+) wakes us even in AOD; otherwise poll
    if (this.time.onPerMinute) this.time.onPerMinute(() => this.drawTime())
    else this.minutePoll = setInterval(() => this.drawTime(), this.aod ? 20000 : 1000)
    if (this.time.onPerDay) this.time.onPerDay(() => this.drawTime(true))
  },

  // everything that only lives on the awake face: rim, red seconds, complications
  buildLive(W, H, round, cx, top, p) {
    // ---- rim: 60 dead dots, hour marks a step brighter; one red dot is the second ----
    this.rim = rim(W, H, round)
    this.rim.forEach(([x, y], i) => {
      const hour = i % 5 === 0
      dot({
        center_x: Math.round(x),
        center_y: Math.round(y),
        radius: hour ? 3 : 2,
        color: hour ? C.mute : C.s3,
      })
    })
    this.sec = dot({
      center_x: Math.round(this.rim[0][0]),
      center_y: Math.round(this.rim[0][1]),
      radius: 5,
      color: C.accent,
    })
    this.tick()
    this.startSeconds()

    // ---- battery: dotted progress, like the rice's media bar ----
    const barY = top + 8 * p
    const bp = Math.round(p * 0.85)
    const barLeft = cx - ((BAR_DOTS - 1) * bp) / 2
    this.bar = Array.from({ length: BAR_DOTS }, (_, i) =>
      dot({
        center_x: Math.round(barLeft + i * bp),
        center_y: barY,
        radius: 3,
        color: C.s3,
      })
    )

    // ---- bottom bar: three user-picked slots, value over caps label ----
    this.battery = new Battery()
    this.onBattery = () => this.drawBattery()
    this.battery.onChange(this.onBattery)
    const colW = 104
    const valY = barY + 22 // a little air under the battery bar
    this.slots = SLOTS.map((slot) => this.buildSlot(slot, cx + slot.dx - colW / 2, valY, colW))
    this.onBattery()
  },

  buildSlot(slot, x, y, w) {
    let key = slot.pick
    if (ui) {
      const keys = Object.keys(STATS)
      const group = ui.createWidget(ui.widget.WATCHFACE_EDIT_GROUP, {
        edit_id: slot.id,
        x, y, w, h: 54,
        select_image: 'edit/select.png',
        un_select_image: 'edit/unselect.png',
        default_type: typeOf(slot.pick),
        optional_types: keys.map((k) => {
          const o = { type: typeOf(k), preview: `edit/${k.toLowerCase()}.png` }
          const t = STATS[k].title
          return t ? Object.assign(o, { title_en: t, title_sc: t, title_tc: t }) : o
        }),
        count: keys.length,
        tips_BG: 'edit/tips.png',
        // the name tag goes under the slot, over the AM/PM (hidden in edit mode), clear of the clock
        tips_x: (w - 100) / 2,
        tips_y: 58,
        tips_width: 100,
      })
      const current = group.getProperty(ui.prop.CURRENT_TYPE)
      key = keys.find((k) => typeOf(k) === current) || slot.pick
    }
    const stat = STATS[key]
    const s = { key, stat, sensor: stat.sensor(this) }
    s.box = { x, w }
    s.text = dotText(x + w / 2, y + 15, 5, 'f4', notInEdit())
    s.label = label(x, y + 32, w, 20, 13, C.grey, stat.label, notInEdit())
    s.draw = () => {
      const v = stat.text(s.sensor)
      s.text.show(v, valueSet(v, stat.alarm && stat.alarm(s.sensor)))
    }
    if (stat.watch) stat.watch(s.sensor, s.draw)
    s.draw()
    return s
  },

  // stats without a change event (BAT, PAI, HI/LO, WEEK) redraw here
  drawPassive() {
    if (this.slots) this.slots.forEach((s) => s.stat.watch || s.draw())
  },

  tick() {
    const [x, y] = this.rim[this.time.getSeconds() % 60]
    setDot(this.sec, { center_x: Math.round(x), center_y: Math.round(y) })
    // backstop for a missed minute event: a no-op unless the date or HH:MM changed
    this.drawTime()
  },

  startSeconds() {
    if (!this.secTimer) this.secTimer = setInterval(() => this.tick(), 1000)
  },

  // back on the face: redraw from the clock now instead of waiting for the next minute event
  resume() {
    this.drawTime(true)
    if (this.aod) return
    this.tick()
    this.startSeconds()
    this.drawBattery() // also redraws the stats without a change event
    this.slots.forEach((s) => s.stat.watch && s.draw()) // and the ones whose events were missed while paused
  },

  // off the face: stop the one-second timer, the face's main battery cost
  pause() {
    if (this.secTimer) clearInterval(this.secTimer)
    this.secTimer = null
  },

  drawTime(force) {
    const t = this.time
    const m = t.getMinutes()
    // compare the whole date and time, not just the minute: after a pause, 10:23 and 11:23 share a minute
    const shown = `${t.getDate()} ${t.getHours()}:${m}`
    if (!force && shown === this.shownTime) return
    this.shownTime = shown
    // 12 h needs API 2.1 (getHourFormat); older firmware stays on 24 h
    const h12 = !!t.getHourFormat && t.getHourFormat() === TIME_HOUR_FORMAT_12
    const h = h12 ? t.getFormatHour() : t.getHours()
    const digits = [Math.floor(h / 10), h % 10, Math.floor(m / 10), m % 10]
    // hours white, minutes red like the second dot; AOD stays grey (no red when dimmed)
    digits.forEach((d, i) => {
      const on = this.aod ? C.grey : i < 2 ? C.fg : C.accent
      this.cells[i].forEach((w, k) => {
        const isOn = lit(d, Math.floor(k / COLS), k % COLS)
        setDot(w, {
          radius: isOn ? this.dot.on : this.dot.off,
          color: isOn ? on : C.s2,
          alpha: isOn || !this.aod ? 255 : 0,
        })
      })
    })
    this.ampm.show(h12 ? (t.getHours() < 12 ? 'AM' : 'PM') : '')
    const dd = String(t.getDate()).padStart(2, '0')
    this.date.show(`${DAYS[t.getDay() - 1]} ${dd} ${MONTHS[t.getMonth() - 1]}`)
    this.drawPassive()
  },

  drawBattery() {
    const v = this.battery.getCurrent()
    const low = v <= LOW_BATTERY
    const n = Math.round((v / 100) * BAR_DOTS)
    this.bar.forEach((w, i) => setDot(w, { color: i < n ? (low ? C.red : C.fg) : C.s3 }))
    this.drawPassive()
  },

  onDestroy() {
    if (this.secTimer) clearInterval(this.secTimer)
    if (this.minutePoll) clearInterval(this.minutePoll)
    if (this.battery) this.battery.offChange(this.onBattery)
    if (this.slots) this.slots.forEach((s) => s.stat.unwatch && s.stat.unwatch(s.sensor, s.draw))
  },
}))
