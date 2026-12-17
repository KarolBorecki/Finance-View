import { currentLang, decimalComma, locale, t } from './i18n'
import type { TransactionType } from './types'

/** Formatery Intl tworzone raz na język (zmiana języka = nowe formatery). */
const fmtCache = new Map<string, Intl.NumberFormat>()
function nf(key: string, make: (loc: string) => Intl.NumberFormat): Intl.NumberFormat {
  const loc = locale()
  const k = `${loc}|${key}`
  let f = fmtCache.get(k)
  if (!f) {
    f = make(loc)
    fmtCache.set(k, f)
  }
  return f
}

/** Preferencje wyświetlania kwot z ustawień wyglądu. */
const prefs = { decimals: 'always' as 'always' | 'never' }
export function setFormatPrefs(p: Partial<typeof prefs>) {
  Object.assign(prefs, p)
}
export function formatKey(): string {
  return prefs.decimals
}

export function money(v: number | null | undefined, currency = 'PLN'): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—'
  const cur = currency || 'PLN'
  const digits = prefs.decimals === 'never' ? 0 : 2
  return nf(`cur:${cur}:${digits}`, (loc) => {
    try {
      return new Intl.NumberFormat(loc, { style: 'currency', currency: cur, minimumFractionDigits: digits, maximumFractionDigits: digits })
    } catch {
      // kod spoza ISO 4217 (np. własny skrót) — liczba + kod
      const n = new Intl.NumberFormat(loc, { minimumFractionDigits: digits, maximumFractionDigits: digits })
      return { format: (x: number) => `${n.format(x)} ${cur}` } as Intl.NumberFormat
    }
  }).format(v)
}

/** Liczba w formacie bieżącego języka. */
export function num(v: number, maxDigits = 2): string {
  return nf(`num:${maxDigits}`, (loc) => new Intl.NumberFormat(loc, { maximumFractionDigits: maxDigits })).format(v)
}

/** Kwota w walucie operacji, a dla walut obcych z dopiskiem równowartości w złotych. */
export function moneyBoth(pln: number, orig: number | null | undefined, currency: string | null | undefined): { main: string; sub: string | null } {
  if (!currency || currency === 'PLN' || orig === null || orig === undefined) return { main: money(pln), sub: null }
  return { main: money(orig, currency), sub: `≈ ${money(pln)}` }
}

/** 600100200 → „600 100 200”, 48600100200 → „+48 600 100 200”. */
export function fmtPhone(p: string | null | undefined): string {
  if (!p) return ''
  const d = p.replace(/\D/g, '')
  const local = d.length > 9 ? d.slice(-9) : d
  const pretty = local.replace(/(\d{3})(?=\d)/g, '$1 ')
  return d.length > 9 ? `+${d.slice(0, -9)} ${pretty}` : pretty
}

export function moneyShort(v: number): string {
  // 1400 → „1,4 tys.” (a nie mylące „1 tys.”); od 10 tys. bez części ułamkowej
  if (Math.abs(v) >= 1000) return t('format.thousands', { value: num(v / 1000, Math.abs(v) < 10000 ? 1 : 0) })
  return num(v, 0)
}

export function pct(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined) return '—'
  const s = (v * 100).toFixed(digits)
  return `${decimalComma() ? s.replace('.', ',') : s}%`
}

/** Data lokalna w formacie YYYY-MM-DD (bez przesunięć strefy czasowej). */
export function iso(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export function today(): string {
  return iso(new Date())
}

export function fmtDate(s: string | null | undefined): string {
  if (!s) return '—'
  const [y, m, d] = s.slice(0, 10).split('-')
  return decimalComma() ? `${d}.${m}.${y}` : `${d}/${m}/${y}`
}

const MONTHS: Record<string, { short: string[]; full: string[] }> = {
  pl: {
    short: ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'],
    full: ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'],
  },
  en: {
    short: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    full: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  },
  uk: {
    short: ['січ', 'лют', 'бер', 'кві', 'тра', 'чер', 'лип', 'сер', 'вер', 'жов', 'лис', 'гру'],
    full: ['січень', 'лютий', 'березень', 'квітень', 'травень', 'червень', 'липень', 'серпень', 'вересень', 'жовтень', 'листопад', 'грудень'],
  },
}

const WEEKDAYS: Record<string, { short: string[]; full: string[] }> = {
  pl: {
    short: ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'],
    full: ['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela'],
  },
  en: {
    short: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    full: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  },
  uk: {
    short: ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'нд'],
    full: ['понеділок', 'вівторок', 'середа', 'четвер', 'пʼятниця', 'субота', 'неділя'],
  },
}

export function monthLabel(key: string, full = false): string {
  const [y, m] = key.split('-')
  const names = MONTHS[currentLang()] ?? MONTHS.pl
  const name = (full ? names.full : names.short)[Number(m) - 1]
  return full ? `${name} ${y}` : `${name} ${y.slice(2)}`
}

/** Dzień tygodnia: 0 = poniedziałek … 6 = niedziela. */
export function weekdayLabel(i: number, full = false): string {
  const names = WEEKDAYS[currentLang()] ?? WEEKDAYS.pl
  return (full ? names.full : names.short)[i] ?? ''
}

/** Obiekt z etykietami tłumaczonymi przy każdym odczycie (stałe modułu nadążają za zmianą języka). */
export function translated<K extends string>(keys: readonly K[], label: (k: K) => string): Record<K, string> {
  const o = {} as Record<K, string>
  for (const k of keys) Object.defineProperty(o, k, { get: () => label(k), enumerable: true })
  return o
}

const TX_TYPES = ['expense', 'income', 'saving_deposit', 'saving_withdrawal', 'transfer_out', 'transfer_in'] as const satisfies readonly TransactionType[]

export const TYPE_LABEL: Record<TransactionType, string> = translated(TX_TYPES, (k) => t(`txType.long.${k}`))

export const TYPE_SHORT: Record<TransactionType, string> = translated(TX_TYPES, (k) => t(`txType.short.${k}`))

export const isTransfer = (t: TransactionType) => t === 'transfer_out' || t === 'transfer_in'
export const isSaving = (t: TransactionType) => t === 'saving_deposit' || t === 'saving_withdrawal'

/** NRB w czytelnym formacie: 12 3456 7890 ... */
export function fmtAccount(n: string | null | undefined): string {
  if (!n) return ''
  if (n.length !== 26) return n
  return `${n.slice(0, 2)} ${n.slice(2).replace(/(\d{4})(?=\d)/g, '$1 ')}`
}

/** Znak kwoty z perspektywy portfela (wpłata na oszczędności zmniejsza dostępne środki). */
export function signed(type: TransactionType, amount: number): number {
  return type === 'income' || type === 'saving_withdrawal' || type === 'transfer_in' ? amount : -amount
}

export const BANK_LABEL: Record<string, string> = {
  ipko: 'PKO BP (iPKO)',
  ing: 'ING Bank Śląski',
  credit_agricole: 'Credit Agricole',
  revolut: 'Revolut',
  millennium: 'Bank Millennium',
  ...translated(['screenshot', 'manual', 'other'] as const, (k) => t(`bank.${k}`)),
}

export const PALETTE = [
  '#16a34a', '#0d9488', '#0891b2', '#2563eb', '#4f46e5', '#7c3aed',
  '#c026d3', '#db2777', '#dc2626', '#ea580c', '#ca8a04', '#65a30d', '#64748b', '#78716c',
]

/** Polska odmiana liczebników: 1 reguła, 2 reguły, 5 reguł.
 * Tylko dla tekstów jeszcze nieprzetłumaczonych — w tłumaczeniach używaj `t(klucz, { count })`. */
export function plural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one
  const d = n % 10
  const t = n % 100
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many
}

/** Konta główne, a pod każdym jego subkonta (np. Revolut → Revolut EUR, Revolut USD). */
export function orderAccounts<T extends { id: number; parent_id: number | null }>(list: T[]): T[] {
  const ids = new Set(list.map((a) => a.id))
  const out: T[] = []
  for (const a of list) {
    if (a.parent_id !== null && ids.has(a.parent_id)) continue
    out.push(a, ...list.filter((c) => c.parent_id === a.id))
  }
  return out
}

export const CURRENCY_CODES = ['PLN', 'EUR', 'USD', 'GBP', 'CHF', 'CZK', 'NOK', 'SEK', 'DKK', 'HUF', 'JPY', 'CAD', 'AUD', 'UAH', 'TRY']

/** Numer z listy: rachunek po polsku z odstępami, końcówka karty jako „karta …1234”. */
export function fmtIdentifier(n: string): string {
  return /^\d{4}$/.test(n) ? t('format.card', { last4: n }) : fmtAccount(n)
}
