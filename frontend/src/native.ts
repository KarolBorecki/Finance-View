/**
 * Natywne aplikacje iOS i Android (Capacitor, projekty w frontend/ios i frontend/android).
 * W przeglądarce, PWA i wersji serwerowej wszystkie funkcje tutaj nic nie robią, a wtyczki
 * Capacitora są ładowane dynamicznie — tylko w aplikacji natywnej.
 */

type CapacitorGlobal = { isNativePlatform?: () => boolean; getPlatform?: () => string }

function capacitor(): CapacitorGlobal | undefined {
  try {
    return (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor
  } catch {
    return undefined
  }
}

/** true w aplikacji z Xcode / Android Studio (most Capacitora wstrzykuje `window.Capacitor` przed startem strony). */
export function isNative(): boolean {
  try {
    return capacitor()?.isNativePlatform?.() === true
  } catch {
    return false
  }
}

/** true w aplikacji natywnej na Androida. */
export function isAndroid(): boolean {
  try {
    return isNative() && capacitor()?.getPlatform?.() === 'android'
  } catch {
    return false
  }
}

// kopia bazy: na iOS w folderze Dokumenty aplikacji — widoczna w Plikach: Na moim iPhonie → Finance View;
// na Androidzie w prywatnym katalogu aplikacji (publiczny folder Dokumenty wymaga uprawnień, a po
// ponownej instalacji aplikacja traci dostęp do własnych plików). Kopia zapasowa: „Zapisz kopię” → Udostępnij.
const DB_FILE = 'finanse-dane.json'

async function dbDirectory() {
  const { Directory } = await import('@capacitor/filesystem')
  return isAndroid() ? Directory.Data : Directory.Documents
}

export async function nativeReadDb(): Promise<string | null> {
  if (!isNative()) return null
  try {
    const { Encoding, Filesystem } = await import('@capacitor/filesystem')
    const r = await Filesystem.readFile({ path: DB_FILE, directory: await dbDirectory(), encoding: Encoding.UTF8 })
    return typeof r.data === 'string' ? r.data : await r.data.text()
  } catch {
    return null // pierwszy start albo brak pliku
  }
}

export async function nativeWriteDb(text: string): Promise<boolean> {
  if (!isNative()) return false
  try {
    const { Encoding, Filesystem } = await import('@capacitor/filesystem')
    await Filesystem.writeFile({ path: DB_FILE, data: text, directory: await dbDirectory(), encoding: Encoding.UTF8 })
    return true
  } catch {
    return false
  }
}

/** Kopia zapasowa w aplikacji: plik tymczasowy + systemowe okno „Udostępnij” (iOS: Zachowaj w Plikach, AirDrop,
 * Mail…; Android: Dysk Google, Gmail, menedżer plików…). W WKWebView / WebView zwykłe pobieranie (<a download>) nie działa. */
export async function nativeShareFile(text: string, filename: string): Promise<void> {
  const { Directory, Encoding, Filesystem } = await import('@capacitor/filesystem')
  const { Share } = await import('@capacitor/share')
  const { uri } = await Filesystem.writeFile({ path: filename, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 })
  try {
    await Share.share({ title: filename, files: [uri] })
  } catch (e) {
    // zamknięcie okna bez wyboru to nie błąd
    if (!/cancel/i.test(String((e as Error)?.message ?? e))) throw e
  }
}

/** Kolor ikon paska stanu zgodny z motywem aplikacji (jasne ikony na ciemnym tle i odwrotnie). */
export async function nativeStatusBar(theme: 'light' | 'dark'): Promise<void> {
  if (!isNative()) return
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar')
    await StatusBar.setStyle({ style: theme === 'dark' ? Style.Dark : Style.Light })
  } catch {
    /* brak wtyczki — zostaje styl systemowy */
  }
}

/** Chowa natywny ekran startowy (na iOS pod nim jest identyczny #splash z index.html, więc przejście jest płynne). */
export async function nativeHideSplash(): Promise<void> {
  if (!isNative()) return
  try {
    const { SplashScreen } = await import('@capacitor/splash-screen')
    await SplashScreen.hide({ fadeOutDuration: 150 })
  } catch {
    /* brak wtyczki — splash schowa się sam (launchAutoHide) */
  }
}
