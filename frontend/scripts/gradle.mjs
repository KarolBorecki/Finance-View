/**
 * Uruchamia Gradle projektu Android (android/gradlew albo gradlew.bat na Windowsie) i pokazuje, gdzie są gotowe pliki:
 *   node scripts/gradle.mjs assembleDebug      (npm run android:apk)
 *   node scripts/gradle.mjs bundleRelease assembleRelease   (npm run android:release)
 * Wymaga JDK 21 i Android SDK (najprościej: Android Studio; poza nim zmienna ANDROID_HOME albo android/local.properties).
 */
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const android = join(root, 'android')
const tasks = process.argv.slice(2)
if (!tasks.length) tasks.push('assembleDebug')

const win = process.platform === 'win32'
// gradlew bez prawa wykonywania (np. po skopiowaniu z Windowsa albo z archiwum) — naprawiamy po cichu
if (!win) chmodSync(join(android, 'gradlew'), 0o755)
const r = spawnSync(win ? 'gradlew.bat' : './gradlew', tasks, { cwd: android, stdio: 'inherit', shell: win })
if (r.error) throw r.error
if (r.status !== 0) process.exit(r.status ?? 1)

const outputs = join(android, 'app/build/outputs')
const found = []
const walk = (dir) => {
  if (!existsSync(dir)) return
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) walk(p)
    else if (/\.(apk|aab)$/.test(e.name)) found.push(relative(root, p))
  }
}
walk(outputs)
if (found.length) console.log(`\nGotowe:\n${found.map((f) => `  frontend/${f.split('\\').join('/')}`).join('\n')}`)
