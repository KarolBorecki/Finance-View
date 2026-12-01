import { isAndroid, nativeHideSplash } from './native'

/** Chowa ekran startowy (#splash z index.html i natywny splash iOS/Androida), gdy aplikacja jest gotowa do pokazania. */
export function hideSplash(): void {
  const el = document.getElementById('splash')
  if (!el || el.classList.contains('hide')) return
  // Android 12+ pokazuje systemowy splash z samym logo na środku (bez napisu) — #splash pod nim jest niewidoczny,
  // ale przy jednoczesnym zanikaniu byłyby widać dwa logo w różnych miejscach. Znika tylko natywny.
  const android = isAndroid()
  // dwie klatki: pod spodem jest już narysowany pierwszy widok
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      void nativeHideSplash()
      if (android) return el.remove()
      el.classList.add('hide')
      setTimeout(() => el.remove(), 400)
    }),
  )
}
