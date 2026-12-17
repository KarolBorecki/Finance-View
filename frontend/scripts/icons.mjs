/**
 * Generuje ikony PWA i iOS z public/icon.svg:  npm run icons   (wymaga Chrome/Chromium; inna ścieżka: CHROME=/…)
 *   - public/icon-192.png, icon-512.png       — PWA (manifest)
 *   - public/icon-maskable-512.png            — PWA „maskable”: znak pomniejszony do strefy bezpiecznej (80%)
 *   - public/apple-touch-icon.png (180×180)   — ekran początkowy iPhone'a
 *   - ios/…/AppIcon.appiconset/AppIcon-512@2x.png (1024×1024) — aplikacja z Xcode
 * public/favicon.svg i znak w index.html (#splash) / Layout.tsx (BrandMark) są pisane ręcznie — zmieniaj je razem z icon.svg.
 * Ikony Androida: npm run android:assets.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const icon = readFileSync(join(root, 'public/icon.svg'), 'utf8')
// tło = prostokąty 512×512, reszta to znak
const body = icon.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<!--[\s\S]*?-->/g, '')
const bg = (body.match(/<rect width="512" height="512"[^>]*\/>/g) ?? []).join('')
const art = body.replace(/<rect width="512" height="512"[^>]*\/>/g, '').trim()

const candidates = [process.env.CHROME, 'google-chrome', 'chromium', 'chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean)
const chrome = candidates.find((c) => {
  try {
    execFileSync(c, ['--version'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
})
if (!chrome) throw new Error('Nie znaleziono Chrome — ustaw zmienną CHROME.')

const tmp = mkdtempSync(join(tmpdir(), 'icons-'))
let n = 0
function shot(svgBody, px, out) {
  const file = join(tmp, `i${n++}.html`)
  writeFileSync(
    file,
    `<!doctype html><style>html,body{margin:0;background:#111214}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 512 512">${svgBody}</svg>`,
  )
  mkdirSync(dirname(out), { recursive: true })
  execFileSync(
    chrome,
    ['--headless=new', '--hide-scrollbars', '--force-device-scale-factor=1', `--user-data-dir=${join(tmp, 'profile')}`, `--window-size=${px},${px}`, `--screenshot=${out}`, pathToFileURL(file).href],
    { stdio: 'ignore' },
  )
}

const full = bg + art
const maskable = `${bg}<g transform="translate(256 256) scale(0.8) translate(-256 -256)">${art}</g>`
shot(full, 192, join(root, 'public/icon-192.png'))
shot(full, 512, join(root, 'public/icon-512.png'))
shot(maskable, 512, join(root, 'public/icon-maskable-512.png'))
shot(full, 180, join(root, 'public/apple-touch-icon.png'))
shot(full, 1024, join(root, 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png'))
rmSync(tmp, { recursive: true, force: true })
console.log('Gotowe: ikony PWA (public/) i AppIcon iOS')
