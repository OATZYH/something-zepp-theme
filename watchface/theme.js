// Something theme — ported from glyph-rice (config/quickshell/glyph/rice.json + Theme.qml).
// "Black, white dots, one red." Red marks the one live thing on screen; it doubles as the alarm colour.
// Grey roles follow Theme.qml's dark ramp: bg, s1, s2, s3, mute, grey, fg.

export const palette = {
  bg: 0x000000, // background
  s1: 0x0e0e0e, // surfaces (rice.json "surface")
  s2: 0x1a1a1a, // tiles, unlit matrix dots
  s3: 0x2a2a2a, // lines, dead dots (rice.json "line")
  mute: 0x4a4a4a, // inactive
  grey: 0x8c8c8c, // labels, secondary (rice.json "dim")
  fg: 0xf2f2f2, // text, lit dots
  accent: 0xd71921, // Nothing red: the single live thing (seconds)
  red: 0xd71921, // alarm: low battery
}

// Doto (dot-matrix) is drawn as CIRCLE widgets; Space Mono carries the caps labels, as in the rice.
export const fonts = {
  mono: 'fonts/SpaceMono-Regular.ttf',
}

export const LOW_BATTERY = 20
