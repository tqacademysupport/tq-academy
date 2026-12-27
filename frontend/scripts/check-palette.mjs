import { readdirSync, readFileSync } from 'node:fs'
import { resolve, extname } from 'node:path'

// Gate for source-owned styles; excludes uploaded content and binary assets.
const failures = []
let count = 0
function inspect(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = resolve(folder, entry.name)
    if (entry.isDirectory()) { inspect(path); continue }
    if (!['.ts', '.tsx', '.css', '.svg', '.json'].includes(extname(path))) continue
    count++
    const text = readFileSync(path, 'utf8')
    if (/\b(?:purple|violet|indigo|fuchsia|lavender)\b/i.test(text)) failures.push(`${path}: forbidden color name`)
    for (const [hex] of text.matchAll(/#[\da-f]{3,8}\b/gi)) {
      let digits = hex.slice(1)
      if ([3, 4].includes(digits.length)) digits = [...digits.slice(0, 3)].map(c => c + c).join('')
      else if ([6, 8].includes(digits.length)) digits = digits.slice(0, 6)
      else continue
      const [r, g, b] = [0, 2, 4].map(i => parseInt(digits.slice(i, i + 2), 16) / 255)
      const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min
      if (!delta) continue
      const hue = ((max === r ? (g - b) / delta : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4) * 60 + 360) % 360
      if (hue >= 240 && hue <= 325 && delta / max > .05) failures.push(`${path}: ${hex}`)
    }
  }
}
for (const folder of ['src', 'public', '../shared']) inspect(resolve(folder))
if (failures.length) { console.error(failures.join('\n')); process.exitCode = 1 }
else console.log(`PASS: ${count} source files; 0 forbidden names or hex colors (HSV hue 240–325°, saturation >5%).`)
