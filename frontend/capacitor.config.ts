import type { CapacitorConfig } from '@capacitor/cli'

/**
 * Natywne aplikacje na iPhone'a (Xcode) i Androida (Android Studio / Gradle) — ta sama wersja
 * „na telefon” co PWA (tryb lokalny, dane tylko na urządzeniu), zapakowana w WKWebView / WebView.
 * Obie platformy używają tego samego zbudowanego katalogu (dist-ios, tryb Vite „iphone”).
 *
 *   npm run ios           → buduje dist-ios, kopiuje do ios/ i otwiera projekt w Xcode
 *   npm run android       → buduje dist-ios, kopiuje do android/ i otwiera projekt w Android Studio
 *   npm run android:apk   → to samo bez Android Studio: gotowy APK w android/app/build/outputs/apk/debug/
 *
 * appId musi być unikalny w Twoim koncie Apple — przy błędzie „Failed to register bundle
 * identifier” zmień go tutaj i w Xcode (Signing & Capabilities → Bundle Identifier).
 * Na Androidzie ten sam identyfikator jest w android/app/build.gradle (applicationId, namespace).
 */
const config: CapacitorConfig = {
  appId: 'pl.kawakey.finanse',
  appName: 'Finance View',
  webDir: 'dist-ios',
  // czarne tło od pierwszej klatki — bez białego błysku przy starcie
  backgroundColor: '#000000',
  ios: {
    // marginesy (notch, pasek domowy) obsługuje CSS przez env(safe-area-inset-*)
    contentInset: 'never',
  },
  plugins: {
    // Android 15+ rysuje aplikację pod paskami systemu (edge-to-edge). Przy viewport-fit=cover
    // (index.html) WebView 140+ podaje prawdziwe env(safe-area-inset-*), a starsze WebView
    // dostają odstęp od pasków natywnie — ten sam CSS co na iPhonie.
    SystemBars: {
      insetsHandling: 'native',
      initialViewportFitValueHint: 'cover',
    },
    SplashScreen: {
      // aplikacja sama chowa splash, gdy jest gotowa (src/splash.ts); limit czasu to zabezpieczenie
      launchAutoHide: true,
      launchShowDuration: 5000,
      launchFadeOutDuration: 150,
      backgroundColor: '#000000',
      showSpinner: false,
    },
  },
}

export default config
