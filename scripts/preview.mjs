// Renders the face to preview/<watch>/{normal,aod}.svg (and .png on macOS via Quick Look) without a simulator.
// Usage: node scripts/preview.mjs [HH:MM] [battery%]     e.g. node scripts/preview.mjs 09:05 15
import { mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { run, svg, TARGETS } from './harness.mjs'

const [hm = '17:11', bat = '84'] = process.argv.slice(2)
const [h, m] = hm.split(':').map(Number)
for (const target of Object.keys(TARGETS)) {
  const dir = `preview/${target}`
  mkdirSync(dir, { recursive: true })
  for (const aod of [false, true]) {
    const file = `${dir}/${aod ? 'aod' : 'normal'}.svg`
    writeFileSync(file, svg(run({ target, aod, now: { h, m }, sensors: { battery: Number(bat) } })))
    try {
      // Quick Look writes <name>.svg.png; drop the .svg so the pair reads normal.svg / normal.png
      execFileSync('qlmanage', ['-t', '-s', '450', '-o', dir, file], { stdio: 'ignore' })
      renameSync(`${file}.png`, file.replace(/\.svg$/, '.png'))
    } catch {} // not macOS: open the .svg in a browser instead
    console.log(file)
  }
}
