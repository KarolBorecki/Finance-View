/**
 * Generuje grafiki aplikacji na Androida z tych samych źródeł co PWA i iOS:  npm run android:assets
 * (wymaga Chrome/Chromium; inna ścieżka: CHROME=/…)
 *   - ikona adaptacyjna (Android 8+): mipmap-*dpi/ic_launcher_background.png + ic_launcher_foreground.png
 *     — tło i znak z public/icon.svg, osobno, żeby launcher mógł je przyciąć do dowolnego kształtu
 *   - ikona dla Androida 7: mipmap-*dpi/ic_launcher.png (zaokrąglony kwadrat) i ic_launcher_round.png (koło)
 *   - ekran startowy Androida 12+ (i biblioteki zgodności): drawable-*dpi/splash_icon.png — znak z icon.svg
 *     na czarnym tle (styles.xml → windowSplashScreenBackground), tej samej wielkości co na #splash w index.html
 *   - zapasowy pełnoekranowy splash: drawable(-port|-land)-*dpi/splash.png — cały #splash z index.html
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const res = join(root, 'android/app/src/main/res')
const html = readFileSync(join(root, 'index.html'), 'utf8')
const iconSvg = readFileSync(join(root, 'public/icon.svg'), 'utf8')

// public/icon.svg: (opcjonalnie) <defs>, tło = prostokąty 512×512, reszta to znak
const iconDefs = /<defs>[\s\S]*?<\/defs>/.exec(iconSvg)?.[0] ?? ''
const iconBody = iconSvg
  .replace(/^[\s\S]*?<svg[^>]*>/, '')
  .replace(/<defs>[\s\S]*?<\/defs>/, '')
  .replace(/<metadata>[\s\S]*?<\/metadata>/g, '')
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/<\/svg>\s*$/, '')
const bgRects = iconBody.match(/<rect width="512" height="512"[^>]*\/>/g) ?? []
const iconBg = bgRects.join('')
const iconArt = iconBody.replace(/<rect width="512" height="512"[^>]*\/>/g, '').trim()

// index.html: #splash (styl + SVG) do zapasowego pełnoekranowego splasha
const splashStyle = /<style id="splash-style">([\s\S]*?)<\/style>/.exec(html)[1]
const splash = /<div id="splash">[\s\S]*?<\/div>/.exec(html)[0]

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

const tmp = mkdtempSync(join(tmpdir(), 'android-assets-'))
let n = 0
/** Zrzut strony o rozmiarze w×h px (przezroczyste tło, gdy strona go nie zamalowuje). */
function shot(page, w, h, out) {
  const file = join(tmp, `p${n++}.html`)
  writeFileSync(file, `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:transparent}svg{display:block}</style>${page}`)
  mkdirSync(join(out, '..'), { recursive: true })
  execFileSync(
    chrome,
    [
      '--headless=new',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--default-background-color=00000000',
      `--user-data-dir=${join(tmp, 'profile')}`,
      `--window-size=${w},${h}`,
      `--screenshot=${out}`,
      pathToFileURL(file).href,
    ],
    { stdio: 'ignore' },
  )
}
const svg = (px, viewBox, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="${viewBox}">${body}</svg>`

const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }

// Warstwy ikony adaptacyjnej mają 108 dp, z czego widać środkowe 72 dp (reszta na efekty launchera).
// Widoczne 72 dp = cała ikona 512×512, więc płótno to 768 jednostek (-128…640). Tło wychodzi poza krawędź,
// znak jest lekko pomniejszony (×0,82), żeby zmieścił się w strefie bezpiecznej (koło 66 dp).
const bgLayer = iconDefs + bgRects.map((r) => r.replace('width="512" height="512"', 'x="-128" y="-128" width="768" height="768"')).join('')
const art = (k) => `<g transform="translate(256 256) scale(${k}) translate(-256 -256)">${iconArt}</g>`

for (const [d, s] of Object.entries(densities)) {
  const mip = join(res, `mipmap-${d}`)
  const layer = Math.round(108 * s)
  shot(svg(layer, '-128 -128 768 768', bgLayer), layer, layer, join(mip, 'ic_launcher_background.png'))
  shot(svg(layer, '-128 -128 768 768', iconDefs + art(0.82)), layer, layer, join(mip, 'ic_launcher_foreground.png'))

  // Android 7: 48 dp, ikona 44 dp z marginesem
  const legacy = Math.round(48 * s)
  shot(svg(legacy, '-22 -22 556 556', `${iconDefs}<clipPath id="r"><rect width="512" height="512" rx="96"/></clipPath><g clip-path="url(#r)">${iconBody}</g>`), legacy, legacy, join(mip, 'ic_launcher.png'))
  shot(svg(legacy, '-22 -22 556 556', `${iconDefs}<clipPath id="c"><circle cx="256" cy="256" r="256"/></clipPath><g clip-path="url(#c)">${iconBg}${art(0.82)}</g>`), legacy, legacy, join(mip, 'ic_launcher_round.png'))

  // Android 12+: ikona ekranu startowego bez tła ma 288 dp i musi mieścić się w kole o średnicy 192 dp.
  // Pole 512×512 z icon.svg ma 170 dp (znak ≈ 96 dp wysokości) — mniej więcej tyle co na #splash w index.html.
  const icon = Math.round(288 * s)
  const box = 170
  shot(svg(icon, '0 0 288 288', `${iconDefs}<g transform="translate(${(288 - box) / 2} ${(288 - box) / 2}) scale(${box / 512})">${iconArt}</g>`), icon, icon, join(res, `drawable-${d}`, 'splash_icon.png'))
}

// Zapasowy splash pełnoekranowy (rozmiary jak w szablonie Capacitora)
const splashPage = `<style>${splashStyle}</style>${splash}`
const fullSizes = { mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] }
for (const [d, [w, h]] of Object.entries(fullSizes)) {
  shot(splashPage, w, h, join(res, `drawable-port-${d}`, 'splash.png'))
  shot(splashPage, h, w, join(res, `drawable-land-${d}`, 'splash.png'))
}
shot(splashPage, 480, 320, join(res, 'drawable', 'splash.png'))

rmSync(tmp, { recursive: true, force: true })
console.log('Gotowe: ikony (mipmap-*) i ekran startowy (drawable-*) w android/app/src/main/res')
