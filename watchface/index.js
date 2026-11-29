import { createWidget, widget, prop, align, text_style } from '@zos/ui'
import { getScene, SCENE_AOD } from '@zos/app'
import { getDeviceInfo, SCREEN_SHAPE_ROUND } from '@zos/device'
import { Time, Battery, Step, HeartRate, Stand, Pai, Calorie, Distance, BloodOxygen, Stress, Weather, TIME_HOUR_FORMAT_12 } from '@zos/sensor'
import { palette as C, fonts, LOW_BATTERY } from './theme'
import { COLS, ROWS, lit } from './dotfont'

const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
const BAR_DOTS = 20
// matrix column where each of the four digits starts: HH (0, 6) · colon (12) · MM (14, 20)
const DIGIT_COL = [0, 6, 14, 20]
const COLON_COL = 12
const SPAN = 24 // first to last dot column

// ---- third stat column (bottom right): pick one ----
// Only the chosen option's sensor is created, so the others cost nothing on the watch. app.json lists every
// option's permission, so swapping is just this line (the watch asks for all of them on install).
const THIRD = 'STAND' // 'STAND' | 'BPM' | 'PAI' | 'KCAL' | 'KM' | 'SPO2' | 'STRESS' | 'HILO' | 'WEEK'

// sensors with a change event; options without watch/unwatch are refreshed on the minute redraw instead
const onChange = { watch: (s, cb) => s.onChange(cb), unwatch: (s, cb) => s.offChange(cb) }
const dash = (v) => (v > 0 ? String(v) : '--')
// values must stay within ~5 characters to fit the 104 px column at size 24
const THIRD_STATS = {
  // hours stood today out of the goal, e.g. 7/12
  STAND: {
    label: 'STAND',
    sensor: () => new Stand(),
    text: (s) => (s.getTarget() > 0 ? `${s.getCurrent()}/${s.getTarget()}` : String(s.getCurrent())),
    ...onChange,
  },
  // last heart-rate reading; -- until there is one
  BPM: {
    label: 'BPM',
    sensor: () => new HeartRate(),
    text: (s) => dash(s.getLast()),
    watch: (s, cb) => s.onLastChange(cb),
    unwatch: (s, cb) => s.offLastChange(cb),
  },
  // PAI over the last 7 days, e.g. 86 (no change event)
  PAI: { label: 'PAI', sensor: () => new Pai(), text: (s) => String(Math.round(s.getTotal())) },
  // calories burned today, e.g. 412
  KCAL: { label: 'KCAL', sensor: () => new Calorie(), text: (s) => String(s.getCurrent()), ...onChange },
  // distance today; the sensor reports metres → 3.2, 12.4, 104
  KM: {
    label: 'KM',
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
    sensor: () => new BloodOxygen(),
    text: (s) => {
      const v = (s.getCurrent() || {}).value
      return v > 0 ? `${v}%` : '--'
    },
    ...onChange,
  },
  // last stress reading, 1–100; -- until there is one
  STRESS: { label: 'STRESS', sensor: () => new Stress(), text: (s) => dash((s.getCurrent() || {}).value), ...onChange },
  // today's forecast high/low from the phone, e.g. 24/18; just the high (-12°) when both won't fit; no change event
  HILO: {
    label: 'HI/LO',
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
    sensor: (time) => time,
    text: (t) => `W${isoWeek(t.getFullYear(), t.getMonth(), t.getDate())}`,
  },
}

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

function label(x, y, w, h, size, color, text) {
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
  })
}

WatchFace({
  onInit() {
    this.aod = getScene() === SCENE_AOD
    this.time = new Time()
    this.lastMinute = -1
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

    // ---- date: SAT · 29 NOV ----
    this.date = label(0, top - p - 40, W, 28, 18, this.aod ? C.mute : C.grey, '')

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

    // ---- AM / PM: under everything, only when the watch is set to 12 h ----
    this.ampm = label(0, top + 8 * p + 78, W, 24, 16, this.aod ? C.mute : C.grey, '')

    if (!this.aod) this.buildLive(W, H, round, cx, top, p)

    this.drawTime(true)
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
    this.secTimer = setInterval(() => this.tick(), 1000)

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

    // ---- complications: value over caps label ----
    const colW = 104
    const valY = barY + 14
    const col = (dx, name) => {
      const x = cx + dx - colW / 2
      const v = label(x, valY, colW, 34, 24, C.fg, '--')
      label(x, valY + 34, colW, 20, 12, C.grey, name)
      return v
    }
    this.batText = col(-112, 'BAT')
    this.stepText = col(0, 'STEPS')
    this.third = THIRD_STATS[THIRD]
    this.thirdText = col(112, this.third.label)

    this.battery = new Battery()
    this.step = new Step()
    this.thirdSensor = this.third.sensor(this.time)
    this.onBattery = () => this.drawBattery()
    this.onStep = () => this.stepText.setProperty(prop.TEXT, String(this.step.getCurrent()))
    this.onThird = () => this.thirdText.setProperty(prop.TEXT, this.third.text(this.thirdSensor))
    this.battery.onChange(this.onBattery)
    this.step.onChange(this.onStep)
    if (this.third.watch) this.third.watch(this.thirdSensor, this.onThird)
    this.onBattery()
    this.onStep()
    this.onThird()
  },

  tick() {
    const [x, y] = this.rim[this.time.getSeconds() % 60]
    setDot(this.sec, { center_x: Math.round(x), center_y: Math.round(y) })
  },

  drawTime(force) {
    const t = this.time
    const m = t.getMinutes()
    if (!force && m === this.lastMinute) return
    this.lastMinute = m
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
    this.ampm.setProperty(prop.TEXT, h12 ? (t.getHours() < 12 ? 'AM' : 'PM') : '')
    const dd = String(t.getDate()).padStart(2, '0')
    this.date.setProperty(prop.TEXT, `${DAYS[t.getDay() - 1]} · ${dd} ${MONTHS[t.getMonth() - 1]}`)
    // third stats without a change event (PAI, HI/LO, WEEK) refresh here, once a minute
    if (this.onThird && !this.third.watch) this.onThird()
  },

  drawBattery() {
    const v = this.battery.getCurrent()
    const low = v <= LOW_BATTERY
    const n = Math.round((v / 100) * BAR_DOTS)
    this.bar.forEach((w, i) => setDot(w, { color: i < n ? (low ? C.red : C.fg) : C.s3 }))
    this.batText.setProperty(prop.MORE, { text: `${v}%`, color: low ? C.red : C.fg })
  },

  onDestroy() {
    if (this.secTimer) clearInterval(this.secTimer)
    if (this.minutePoll) clearInterval(this.minutePoll)
    if (this.battery) this.battery.offChange(this.onBattery)
    if (this.step) this.step.offChange(this.onStep)
    if (this.thirdSensor && this.third.unwatch) this.third.unwatch(this.thirdSensor, this.onThird)
  },
})
