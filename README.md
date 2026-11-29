<div align="center">

<img src="docs/logo.png" alt="Something logo" width="64" height="64">

# Something

**Black, white dots, one red — a dot-matrix watch face for Zepp OS.**

<sub>Something, because Nothing came first. Inspired by Nothing's design language; not affiliated with Nothing Technology.</sub>

![Zepp OS](https://img.shields.io/badge/Zepp_OS-API_2.0%2B-000?style=flat-square)
![Targets](https://img.shields.io/badge/targets-GTR_Mini_·_Bip_6-D71921?style=flat-square)
![Node](https://img.shields.io/badge/node-%3E%3D18-555?style=flat-square)

[Features](#features) • [Getting started](#getting-started) • [Customize](#customize) • [Docs (ไทย)](docs/README.md)

<img src="preview/gtr-mini/normal.png" alt="Something on Amazfit GTR Mini" width="260">&nbsp;&nbsp;<img src="preview/bip-6/normal.png" alt="Something on Amazfit Bip 6" width="260">

</div>

Something brings the [glyph rice](https://github.com/Nebelung-cloud/glyph-rice) (a Hyprland + Quickshell desktop theme) to the wrist. The clock is drawn from individual dots instead of a font, and red is used for just two things: the moving second and low battery.

## Features

- **Dot-matrix clock**: `HH:MM` on a 5×7 grid. Hours are white and minutes red, and unlit dots stay faintly visible. It follows the watch's 12/24 h setting and shows AM/PM in 12 h mode.
- **Rim seconds**: 60 dim dots around the edge, with the hour marks a step brighter. One red dot moves around the rim as the second hand.
- **Date**: `SUN 29 NOV` in small 5×7 dots, like the clock but finer. The bottom-bar values and AM/PM use the same dot text; only the small labels under the values stay in Space Mono.
- **Battery**: a 20-dot bar and a percentage. Both turn red at 20 % and below.
- **Bottom bar**: three slots the wearer picks on the watch (long-press the face → pencil). Each slot can show battery, steps, stand hours, heart rate, PAI, calories, distance, SpO2, stress, forecast high/low or ISO week, or stay empty. It starts as battery · steps · stand.
- **Always-on display**: grey digits and the date only. The AOD face has no red, no rim and no timers.
- **Light on battery**: only the sensors for the three picked stats are created, and each minute the face updates existing widgets instead of rebuilding them.

| Device | Screen | Target |
|---|---|---|
| Amazfit GTR Mini | 416×416, round | `416x416-amazfit-gtr-mini` |
| Amazfit Bip 6 | 390×450, rounded square | `390x450-amazfit-bip-6` |

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org) 18 or later
- [Zeus CLI](https://docs.zepp.com/docs/guides/tools/cli/): `npm i -g @zeppos/zeus-cli`
- [Zepp OS Simulator](https://docs.zepp.com/docs/guides/tools/simulator/) for the simulator loop (optional)

### Try it without a watch

```bash
npm test                     # offline tests against fake @zos modules
npm run preview              # renders preview/<watch>/{normal,aod}.svg (+ .png on macOS)
npm run preview -- 09:05 15  # a given time and battery %
```

### Run in the simulator

Open the Zepp OS Simulator, then run:

```bash
zeus login
npm run dev:gtr              # or: npm run dev:bip
```

Press Enter twice to accept the default host and port. The face then reloads every time you save.

### Install on your watch

Turn on Developer Mode in the Zepp app (**Profile → Settings → About**, then tap the Zepp logo 7 times). Next, run:

```bash
zeus preview -t 416x416-amazfit-gtr-mini
```

Scan the QR code from **Profile → Developer Mode → Scan**.

### Build

```bash
npm run build:gtr            # or: npm run build:bip
```

The `.zab` bundle is written to `dist/`.

> [!TIP]
> A plain `zeus build` asks which targets to build, with both selected by default. Press Enter to get one `.zab` with both targets, which is the package to upload to the store. Pass `-t` (as the npm scripts do) in scripts and CI.

## Customize

| What | Where |
|---|---|
| Colours | `watchface/theme.js`. Every widget reads from this palette. |
| Bottom bar | The wearer picks each slot on the watch. Default picks: `SLOTS` at the top of `watchface/index.js`. To add an option, add one entry to `STATS`, then run `npm run edit-assets` to draw its preview. |
| Digit shapes | `watchface/dotfont.js`: 5×7 clock digits, and the small 5×7 font (`SMALL`, pitch 4) for the date, values and AM/PM. After changing `SMALL` or `GLYPH_SETS`, run `npm run glyphs` to redraw `assets/<target>/dot/`. |
| Icon | `npm run icon` redraws each target's `icon.png` from the face at 10:08 (macOS). A watchface has no separate preview image: the face list on the watch shows `icon.png`. It also redraws the 64×64 logo, `docs/logo.png`. |
| Edit-mode images | `npm run edit-assets` redraws the slot frames and option previews in `assets/<target>/edit/` (macOS) |

> [!NOTE]
> `app.json` declares the `data:user.hd.*` permission for every bottom-bar option, because the wearer can pick any of them. The watch asks for these permissions on install.

## Project layout

```
app.json            appType "watchface", targets, permissions
watchface/
  index.js          the face: WatchFace({ onInit, build, onDestroy })
  theme.js          palette and font
  dotfont.js        5×7 clock digits, small dot text font and glyph sets
assets/<target>/    icon.png, fonts/SpaceMono-Regular.ttf (SIL OFL), edit/ (edit-mode images), dot/ (small dot text glyphs)
scripts/
  harness.mjs       runs the face in Node with fake @zos modules
  test.mjs          offline tests
  preview.mjs       renders the face to SVG/PNG
  make-icon.mjs     renders icon.png (the face at 10:08) and the logo
  make-edit-assets.mjs  draws the edit-mode frames and option previews
  make-glyphs.mjs   draws the small dot text glyphs
  png.mjs           tiny PNG writer the generators share
docs/               development docs in Thai
  guide/            "Watch Face Anatomy" page: node docs/guide/build.mjs
```

## Documentation

The development docs are written in Thai and live in [`docs/`](docs/README.md):

- [Dev loop](docs/dev-loop.md): the edit → preview → simulator → watch cycle
- [Testing](docs/testing.md): the three test levels and what each one can and can't catch
- [Publishing](docs/publish.md): submitting to the Zepp watch face store, with ready-to-paste store copy

> [!IMPORTANT]
> The minute redraw uses `Time.onPerMinute` (API 2.1). On 2.0 firmware the face falls back to polling every second, or every 20 s in AOD.

## License

The code is [MIT](LICENSE). The bundled Space Mono font is under the SIL Open Font License; see `assets/<target>/fonts/OFL.txt`.

The Zepp OS agent skills used during development are not included; install them from [osben/zepp-os-skills](https://github.com/osben/zepp-os-skills) (pinned in `skills-lock.json`).
