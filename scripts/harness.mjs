// Offline harness: runs watchface/*.js in plain Node with fake @zos modules, records every widget it
// creates, and can render the result to SVG. No simulator, no watch. Used by test.mjs and preview.mjs.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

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

export const TARGETS = {
  'gtr-mini': { W: 416, H: 416, round: true },
  'bip-6': { W: 390, H: 450, round: false },
}

// now: { h, m, s, h12 (12-hour setting), date, day (1 = Mon), month (1 = Jan) };
// sensors: { battery, steps, hr, stand, standGoal, pai, kcal, metres, spo2, stress, forecast: [{ high, low }] | null };
// third: override index.js's THIRD (any THIRD_STATS key)
export function run({ target = 'gtr-mini', aod = false, now = {}, sensors = {}, third } = {}) {
  const { W, H, round } = TARGETS[target]
  const t = { h: 17, m: 11, s: 23, year: 2026, date: 29, day: 7, month: 11, ...now }
  const s = {
    battery: 84, steps: 8412, hr: 72, stand: 7, standGoal: 12, pai: 86, kcal: 412, metres: 3240, spo2: 98, stress: 32,
    forecast: [{ high: 24, low: 18 }], ...sensors,
  }
  const source = third ? SOURCE.replace(/const THIRD = '\w+'/, `const THIRD = '${third}'`) : SOURCE
  const widgets = []
  const timers = []
  let face
  const createWidget = (type, p) => {
    const w = { type, ...p }
    w.setProperty = (k, v) => {
      if (k === 'TEXT') return (w.text = v)
      // on the device a CIRCLE silently ignores prop.MORE unless it carries the full option set
      if (type === 'CIRCLE' && !['center_x', 'center_y', 'radius', 'color'].every((p) => p in v))
        throw new Error(`partial prop.MORE on CIRCLE is ignored on device: ${JSON.stringify(v)}`)
      Object.assign(w, v)
    }
    widgets.push(w)
    return w
  }
  const env = {
    createWidget,
    widget: { TEXT: 'TEXT', CIRCLE: 'CIRCLE' },
    prop: { MORE: 'MORE', TEXT: 'TEXT' },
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
    Battery: class { getCurrent() { return s.battery } onChange() {} offChange() {} },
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
    setInterval: (fn, ms) => timers.push({ fn, ms }),
    clearInterval: () => {},
  }
  new Function(...Object.keys(env), source)(...Object.values(env))
  face.onInit()
  face.build()
  // advance the fake clock and fire the face's per-minute / per-second callbacks
  const set = (patch) => Object.assign(t, patch)
  return { face, widgets, timers, W, H, round, set }
}

const hex = (c) => '#' + c.toString(16).padStart(6, '0')

export function svg({ widgets, W, H, round }) {
  let out = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" rx="${round ? W / 2 : 80}" fill="#000"/>`
  for (const w of widgets) {
    if (w.type === 'CIRCLE' && w.alpha !== 0)
      out += `<circle cx="${w.center_x}" cy="${w.center_y}" r="${w.radius}" fill="${hex(w.color)}"/>`
    if (w.type === 'TEXT')
      out += `<text x="${w.x + w.w / 2}" y="${w.y + w.h / 2}" font-family="Space Mono, monospace" font-size="${w.text_size}" letter-spacing="${w.char_space}" fill="${hex(w.color)}" text-anchor="middle" dominant-baseline="central">${w.text}</text>`
  }
  return out + '</svg>'
}
