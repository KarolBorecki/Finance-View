import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { en } from './en'
import { pl } from './pl'
import { uk } from './uk'

export const LANGUAGES = [
  { id: 'pl', label: 'Polski', flag: '🇵🇱', locale: 'pl-PL' },
  { id: 'en', label: 'English', flag: '🇬🇧', locale: 'en-GB' },
  { id: 'uk', label: 'Українська', flag: '🇺🇦', locale: 'uk-UA' },
] as const
export type Lang = (typeof LANGUAGES)[number]['id']

const STORAGE_KEY = 'finanse_lang'
const DEFAULT_LANG: Lang = 'pl'

function isLang(v: unknown): v is Lang {
  return LANGUAGES.some((l) => l.id === v)
}

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (isLang(saved)) return saved
  } catch {
    /* brak localStorage */
  }
  return DEFAULT_LANG
}

void i18n.use(initReactI18next).init({
  resources: { pl: { translation: pl }, en: { translation: en }, uk: { translation: uk } },
  lng: initialLang(),
  fallbackLng: DEFAULT_LANG,
  supportedLngs: LANGUAGES.map((l) => l.id),
  interpolation: { escapeValue: false }, // React sam escapuje
  returnNull: false,
  initAsync: false,
})

function applyLang(lng: string) {
  document.documentElement.lang = lng
}
applyLang(i18n.language)
i18n.on('languageChanged', (lng) => {
  applyLang(lng)
  try {
    localStorage.setItem(STORAGE_KEY, lng)
  } catch {
    /* brak localStorage */
  }
})

/** Bieżący język interfejsu. */
export function currentLang(): Lang {
  const l = i18n.resolvedLanguage ?? i18n.language
  return isLang(l) ? l : DEFAULT_LANG
}

/** Ustawienia regionalne (BCP 47) do Intl: liczby, kwoty, sortowanie. */
export function locale(): string {
  return LANGUAGES.find((l) => l.id === currentLang())!.locale
}

/** true dla języków z przecinkiem dziesiętnym i datą dd.mm.rrrr (polski, ukraiński). */
export function decimalComma(): boolean {
  return currentLang() !== 'en'
}

export function setLanguage(lng: Lang) {
  void i18n.changeLanguage(lng)
}

/** Tłumaczenie poza komponentami (stałe, formatowanie, komunikaty). W komponentach — useTranslation(). */
export const t: typeof i18n.t = i18n.t.bind(i18n)

export default i18n
