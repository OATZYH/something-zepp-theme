// Offline harness: runs watchface/*.js in plain Node with fake @zos modules, records every widget it
// creates, and can render the result to SVG. No simulator, no watch. Used by test.mjs and preview.mjs.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { SMALL_COLS, SMALL_ROWS, smallLit, GLYPH_SETS } from '../watchface/dotfont.js'
import { palette } from '../watchface/theme.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const read = (f) => readFileSync(`${root}watchface/${f}`, 'utf8').replace(/^import .*$/gm, '').replace(/^export /gm, '')
// theme → dotfont → face, as one script; the face imports the palette as C
const SOURCE = read('theme.js') + '\nconst C = palette;\n' + read('dotfont.js') + read('index.js')

// APIs that throw PERMISSION DENIED on the watch unless app.json lists the permission
const PERMISSION = {
  getDeviceInfo: 'data:os.device.info',
  Step: 'data:user.hd.step',
  HeartRate: 'data:user.hd.heart_rate',
  Stand: 'data:user.hd.stand',
  Pai: 'data:user.hd.pai',
  Calorie: 'data:user.hd.calorie',
  Distance: 'data:user.hd.distance',
  BloodOxygen: 'data:user.hd.spo2',
  Stress: 'data:user.hd.stress',
}
const granted = JSON.parse(readFileSync(`${root}app.json`, 'utf8')).permissions ?? []
const need = (api) => {
  const p = PERMISSION[api]
  if (p && !granted.includes(p)) throw new Error(`PERMISSION DENIED ${p} (add it to app.json "permissions")`)
}

// the system edit types the face uses (real values differ; only distinctness matters here)
const EDIT_TYPE = { BATTERY: 1, STEP: 2, STAND: 3, HEART: 4, PAI: 5, CAL: 6, DISTANCE: 7, SPO2: 8, STRESS: 9, WEATHER: 10 }

export const SHOW_LEVEL = { ONLY_NORMAL: 1, ONAL_AOD: 2, ONLY_EDIT: 4 }

export const TARGETS = {
  'gtr-mini': { W: 416, H: 416, round: true },
  'bip-6': { W: 390, H: 450, round: false },
}

// now: { h, m, s, h12 (12-hour setting), date, day (1 = Mon), month (1 = Jan) };
// sensors: { battery, steps, hr, stand, standGoal, pai, kcal, metres, spo2, stress, forecast: [{ high, low }] | null };
// slots: what the user picked in edit mode, e.g. ['KM', null, 'WEEK'] (null/missing = the face's default pick);
// edit: false runs on firmware without edit mode, where every slot shows its SLOTS default
// strict (default): an error the face logs fails the run, so the face's try/catch can't hide a bug from the tests;
// strict: false keeps going and returns the logged lines in logs
export function run({ target = 'gtr-mini', aod = false, now = {}, sensors = {}, slots = [], edit = true, strict = true } = {}) {
  const { W, H, round } = TARGETS[target]
  const t = { h: 17, m: 11, s: 23, year: 2026, date: 29, day: 7, month: 11, ...now }
  const s = {
    battery: 84, steps: 8412, hr: 72, stand: 7, standGoal: 12, pai: 86, kcal: 412, metres: 3240, spo2: 98, stress: 32,
    forecast: [{ high: 24, low: 18 }], ...sensors,
  }
  const widgets = []
  const timers = []
  const logs = []
  let face
  const createWidget = (type, p) => {
    const w = { type, ...p }
    if (type === 'WATCHFACE_EDIT_GROUP') {
      // the user's pick for this slot, matched by its preview image (edit/<key>.png)
      const pick = slots[p.edit_id - 101]
      const chosen = pick && p.optional_types.find((o) => o.preview === `edit/${pick.toLowerCase()}.png`)
      if (pick && !chosen) throw new Error(`${pick} is not an option of edit group ${p.edit_id}`)
      w.getProperty = (k) => (k === 'CURRENT_TYPE' ? (chosen ? chosen.type : p.default_type) : undefined)
    }
    w.setProperty = (k, v) => {
      if (k === 'TEXT') return (w.text = v)
      // on the device a CIRCLE silently ignores prop.MORE unless it carries the full option set
      if (type === 'CIRCLE' && !['center_x', 'center_y', 'radius', 'color'].every((p) => p in v))
        throw new Error(`partial prop.MORE on CIRCLE is ignored on device: ${JSON.stringify(v)}`)
      // assume IMG behaves the same; the face always re-sends the full set
      if (type === 'IMG' && !['x', 'y', 'w', 'h', 'src'].every((p) => p in v))
        throw new Error(`partial prop.MORE on IMG: ${JSON.stringify(v)}`)
      Object.assign(w, v)
    }
    widgets.push(w)
    return w
  }
  const env = {
    createWidget,
    widget: { TEXT: 'TEXT', CIRCLE: 'CIRCLE', IMG: 'IMG', WIDGET_DELEGATE: 'WIDGET_DELEGATE', ...(edit && { WATCHFACE_EDIT_GROUP: 'WATCHFACE_EDIT_GROUP' }) },
    prop: { MORE: 'MORE', TEXT: 'TEXT', CURRENT_TYPE: 'CURRENT_TYPE' },
    edit_type: edit ? EDIT_TYPE : undefined,
    show_level: SHOW_LEVEL,
    align: { CENTER_H: 'CENTER_H', CENTER_V: 'CENTER_V' },
    text_style: { NONE: 'NONE' },
    getScene: () => (aod ? 'AOD' : 'NORMAL'),
    SCENE_AOD: 'AOD',
    SCREEN_SHAPE_ROUND: 'ROUND',
    getDeviceInfo: () => need('getDeviceInfo') || ({ width: W, height: H, screenShape: round ? 'ROUND' : 'SQUARE' }),
    Time: class {
      getFullYear() { return t.year }
      getHours() { return t.h }
      getHourFormat() { return t.h12 ? 12 : 24 }
      getFormatHour() { return t.h12 ? t.h % 12 || 12 : t.h }
      getMinutes() { return t.m }
      getSeconds() { return t.s }
      getDate() { return t.date }
      getDay() { return t.day }
      getMonth() { return t.month }
      onPerMinute(cb) { this.minute = cb }
      onPerDay() {}
    },
    TIME_HOUR_FORMAT_12: 12,
    // battery: an Error makes the sensor throw, to exercise the face's error logging
    Battery: class { getCurrent() { if (s.battery instanceof Error) throw s.battery; return s.battery } onChange() {} offChange() {} },
    Step: class { constructor() { need('Step') } getCurrent() { return s.steps } onChange() {} offChange() {} },
    HeartRate: class { constructor() { need('HeartRate') } getLast() { return s.hr } onLastChange() {} offLastChange() {} },
    Stand: class { constructor() { need('Stand') } getCurrent() { return s.stand } getTarget() { return s.standGoal } onChange() {} offChange() {} },
    Pai: class { constructor() { need('Pai') } getTotal() { return s.pai } },
    Calorie: class { constructor() { need('Calorie') } getCurrent() { return s.kcal } onChange() {} offChange() {} },
    Distance: class { constructor() { need('Distance') } getCurrent() { return s.metres } onChange() {} offChange() {} },
    BloodOxygen: class { constructor() { need('BloodOxygen') } getCurrent() { return { value: s.spo2, retCode: 2 } } onChange() {} offChange() {} },
    Stress: class { constructor() { need('Stress') } getCurrent() { return { value: s.stress } } onChange() {} offChange() {} },
    // the real getForecastWeather throws or returns no data until the phone has synced a forecast
    Weather: class {
      getForecastWeather() {
        if (!s.forecast) throw new Error('no forecast')
        return { cityName: 'Test', forecastData: { data: s.forecast, count: s.forecast.length } }
      }
    },
    WatchFace: (o) => (face = o),
    log: {
      getLogger: () => {
        const at = (level) => (msg) => {
          logs.push({ level, msg })
          if (strict && level === 'error') throw new Error(`face logged an error: ${msg}`)
        }
        return { log: at('log'), info: at('info'), debug: at('debug'), warn: at('warn'), error: at('error') }
      },
    },
    // ids are 1-based so they stay truthy; clearInterval marks the timer stopped
    setInterval: (fn, ms) => timers.push({ fn, ms, live: true }),
    clearInterval: (id) => { if (timers[id - 1]) timers[id - 1].live = false },
  }
  new Function(...Object.keys(env), SOURCE)(...Object.values(env))
  face.onInit()
  face.build()
  // advance the fake clock and fire the face's per-minute / per-second callbacks
  const set = (patch) => Object.assign(t, patch)
  return { face, widgets, timers, logs, W, H, round, set }
}

const hex = (c) => '#' + c.toString(16).padStart(6, '0')

// font: a .ttf path to embed as Space Mono (otherwise the viewer's installed fonts are used);
// square: fill the whole canvas black instead of the screen's shape (Quick Look turns transparency white)
export function svg({ widgets, W, H, round }, { font, square } = {}) {
  let out = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">` +
    (font ? `<style>@font-face{font-family:"Space Mono";src:url("file://${font}")}</style>` : '') +
    `<rect width="${W}" height="${H}" rx="${square ? 0 : round ? W / 2 : 80}" fill="#000"/>`
  for (const w of widgets) {
    if (w.type === 'CIRCLE' && w.alpha !== 0)
      out += `<circle cx="${w.center_x}" cy="${w.center_y}" r="${w.radius}" fill="${hex(w.color)}"/>`
    // dot text glyphs: redraw the glyph's dots from the font instead of embedding the PNG
    const g = w.type === 'IMG' && w.src.match(/^dot\/(\w+)\/(\d+)\.png$/)
    if (g) {
      const { pitch: p, color, off } = GLYPH_SETS[g[1]]
      const ch = String.fromCharCode(Number(g[2]))
      for (let r = 0; r < SMALL_ROWS; r++)
        for (let c = 0; c < SMALL_COLS; c++) {
          const on = smallLit(ch, r, c)
          if (on || (off && ch !== ' '))
            out += `<circle cx="${w.x + (c + 0.5) * p}" cy="${w.y + (r + 0.5) * p}" r="${(on ? 0.42 : 0.2) * p}" fill="${hex(on ? palette[color] : palette.s2)}"/>`
        }
    }
    if (w.type === 'TEXT')
      out += `<text x="${w.x + w.w / 2}" y="${w.y + w.h / 2}" font-family="Space Mono, monospace" font-size="${w.text_size}" letter-spacing="${w.char_space}" fill="${hex(w.color)}" text-anchor="middle" dominant-baseline="central">${w.text}</text>`
  }
  return out + '</svg>'
}
