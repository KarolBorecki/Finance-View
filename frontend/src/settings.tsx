import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api } from './api'
import { t } from './i18n'
import { setFormatPrefs, translated } from './format'
import { FONT_IDS, fontStack, loadFont, type FontFamily } from './fonts'
import { nativeStatusBar } from './native'

export type ThemeMode = 'light' | 'dark' | 'system'
export type AccentId =
  | 'teal'
  | 'emerald'
  | 'lime'
  | 'amber'
  | 'orange'
  | 'red'
  | 'rose'
  | 'fuchsia'
  | 'violet'
  | 'indigo'
  | 'blue'
  | 'cyan'
  | 'slate'
  | 'custom'
export type Density = 'dense' | 'compact' | 'comfortable' | 'spacious'
export type Intensity = 'none' | 'subtle' | 'vivid' | 'bold' | 'max'
export type Background = 'glow' | 'gradient' | 'mesh' | 'aurora' | 'dots' | 'grid' | 'solid'
export type Radius = 'none' | 'sharp' | 'normal' | 'round'
/** wysokość przycisków, pól i pasków — wygoda dotyku niezależnie od rozmiaru tekstu */
export type ControlSize = 'compact' | 'normal' | 'large'
export type ContentWidth = 'narrow' | 'normal' | 'wide' | 'full'
export type ChartSize = 'small' | 'normal' | 'large' | 'xlarge'
export type Contrast = 'normal' | 'high'
export type Decimals = 'always' | 'never'
export type { FontFamily }
export type KpiId =
  | 'income'
  | 'expense'
  | 'net_savings'
  | 'free_cash'
  | 'savings_rate'
  | 'avg_daily_expense'
  | 'avg_monthly_expense'
  | 'transaction_count'
  | 'transfers'

export interface UiSettings {
  theme: ThemeMode
  accent: AccentId
  /** własny kolor akcentu (#rrggbb), gdy accent === 'custom' */
  customAccent: string
  density: Density
  /** jak mocno kolor motywu barwi tło, karty i paski */
  intensity: Intensity
  background: Background
  radius: Radius
  /** rozmiar tekstu w pikselach (12–21) */
  fontPx: number
  fontFamily: FontFamily
  controlSize: ControlSize
  contentWidth: ContentWidth
  chartSize: ChartSize
  contrast: Contrast
  /** animacje i przejścia */
  animations: boolean
  /** ukryte kwoty (np. w komunikacji miejskiej) */
  privacy: boolean
  amountDecimals: Decimals
  /** podpisy pod ikonami dolnego paska na telefonie */
  navLabels: boolean
  /** dolny pasek chowa się przy przewijaniu w dół */
  autoHideNav: boolean
  /** efekt szkła (rozmycie i przezroczystość); wyłączony = szybciej na starszych telefonach */
  glass: boolean
}

const KPI_IDS = [
  'income',
  'expense',
  'net_savings',
  'free_cash',
  'savings_rate',
  'avg_daily_expense',
  'avg_monthly_expense',
  'transaction_count',
  'transfers',
] as const satisfies readonly KpiId[]

export const KPIS: Record<KpiId, string> = translated(KPI_IDS, (k) => t(`kpi.${k}`))

export const DEFAULTS: UiSettings = {
  theme: 'dark',
  accent: 'teal',
  customAccent: '#ff7a59',
  density: 'comfortable',
  intensity: 'vivid',
  background: 'glow',
  radius: 'normal',
  fontPx: 15,
  fontFamily: 'system',
  glass: true,
  controlSize: 'normal',
  contentWidth: 'normal',
  chartSize: 'normal',
  contrast: 'normal',
  animations: true,
  privacy: false,
  amountDecimals: 'always',
  navLabels: true,
  autoHideNav: true,
}

export const FONT_MIN = 12
export const FONT_MAX = 21
/** dawne ustawienie rozmiaru tekstu (przed suwakiem) */
const LEGACY_FONT: Record<string, number> = { small: 13.5, normal: 15, large: 16.5, xlarge: 18 }
const CHART_SCALE: Record<ChartSize, number> = { small: 0.75, normal: 1, large: 1.25, xlarge: 1.5 }

export const ACCENTS: { id: Exclude<AccentId, 'custom'>; label: string; color: string }[] = [
  { id: 'teal', get label() { return t('accent.teal') }, color: '#2dd4bf' },
  { id: 'emerald', get label() { return t('accent.emerald') }, color: '#34d399' },
  { id: 'lime', get label() { return t('accent.lime') }, color: '#a3e635' },
  { id: 'amber', get label() { return t('accent.amber') }, color: '#fbbf24' },
  { id: 'orange', get label() { return t('accent.orange') }, color: '#fb923c' },
  { id: 'red', get label() { return t('accent.red') }, color: '#f87171' },
  { id: 'rose', get label() { return t('accent.rose') }, color: '#fb7185' },
  { id: 'fuchsia', get label() { return t('accent.fuchsia') }, color: '#e879f9' },
  { id: 'violet', get label() { return t('accent.violet') }, color: '#a78bfa' },
  { id: 'indigo', get label() { return t('accent.indigo') }, color: '#818cf8' },
  { id: 'blue', get label() { return t('accent.blue') }, color: '#60a5fa' },
  { id: 'cyan', get label() { return t('accent.cyan') }, color: '#22d3ee' },
  { id: 'slate', get label() { return t('accent.slate') }, color: '#94a3b8' },
]

const ACCENT_IDS = new Set<string>([...ACCENTS.map((a) => a.id), 'custom'])
const HEX = /^#[0-9a-fA-F]{6}$/

/** Ustawienia z pamięci/serwera po walidacji (stare wartości i śmieci wracają do domyślnych). */
function sanitize(input: Partial<UiSettings>, base: UiSettings = DEFAULTS): UiSettings {
  const raw = input as Partial<UiSettings> & { fontSize?: string }
  const pick = <T extends string>(v: unknown, allowed: readonly T[], def: T): T => (allowed.includes(v as T) ? (v as T) : def)
  const bool = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def)
  const px =
    typeof raw.fontPx === 'number' && Number.isFinite(raw.fontPx)
      ? Math.min(FONT_MAX, Math.max(FONT_MIN, Math.round(raw.fontPx * 2) / 2))
      : (LEGACY_FONT[raw.fontSize ?? ''] ?? base.fontPx)
  return {
    theme: pick(raw.theme, ['light', 'dark', 'system'] as const, base.theme),
    accent: ACCENT_IDS.has(String(raw.accent)) ? (raw.accent as AccentId) : base.accent,
    customAccent: typeof raw.customAccent === 'string' && HEX.test(raw.customAccent) ? raw.customAccent : base.customAccent,
    density: pick(raw.density, ['dense', 'compact', 'comfortable', 'spacious'] as const, base.density),
    intensity: pick(raw.intensity, ['none', 'subtle', 'vivid', 'bold', 'max'] as const, base.intensity),
    background: pick(raw.background, ['glow', 'gradient', 'mesh', 'aurora', 'dots', 'grid', 'solid'] as const, base.background),
    radius: pick(raw.radius, ['none', 'sharp', 'normal', 'round'] as const, base.radius),
    fontPx: px,
    fontFamily: pick(raw.fontFamily, FONT_IDS, base.fontFamily),
    glass: bool(raw.glass, base.glass),
    controlSize: pick(raw.controlSize, ['compact', 'normal', 'large'] as const, base.controlSize),
    contentWidth: pick(raw.contentWidth, ['narrow', 'normal', 'wide', 'full'] as const, base.contentWidth),
    chartSize: pick(raw.chartSize, ['small', 'normal', 'large', 'xlarge'] as const, base.chartSize),
    contrast: pick(raw.contrast, ['normal', 'high'] as const, base.contrast),
    animations: bool(raw.animations, base.animations),
    privacy: bool(raw.privacy, base.privacy),
    amountDecimals: pick(raw.amountDecimals, ['always', 'never'] as const, base.amountDecimals),
    navLabels: bool(raw.navLabels, base.navLabels),
    autoHideNav: bool(raw.autoHideNav, base.autoHideNav),
  }
}

const CACHE_KEY = 'finanse_ui'

function readCache(): Partial<UiSettings> {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}') as Partial<UiSettings>
  } catch {
    return {}
  }
}

function resolveTheme(mode: ThemeMode): 'light' | 'dark' {
  if (mode !== 'system') return mode
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

export function applyAppearance(s: UiSettings) {
  const root = document.documentElement
  const theme = resolveTheme(s.theme)
  root.dataset.theme = theme
  root.dataset.accent = s.accent
  root.dataset.density = s.density
  root.dataset.intensity = s.intensity
  root.dataset.bg = s.background
  root.dataset.radius = s.radius
  root.style.setProperty('--font-px', `${s.fontPx}px`)
  root.dataset.controls = s.controlSize
  root.dataset.width = s.contentWidth
  root.style.setProperty('--chart-scale', String(CHART_SCALE[s.chartSize]))
  root.dataset.contrast = s.contrast
  root.dataset.motion = s.animations ? 'on' : 'off'
  root.dataset.privacy = s.privacy ? 'on' : 'off'
  root.dataset.navLabels = s.navLabels ? 'on' : 'off'
  root.dataset.fontFamily = s.fontFamily
  root.style.setProperty('--font-ui', fontStack(s.fontFamily))
  void loadFont(s.fontFamily)
  root.dataset.glass = s.glass ? 'on' : 'off'
  root.style.setProperty('--accent-custom', s.customAccent)
  setFormatPrefs({ decimals: s.amountDecimals })
  void nativeStatusBar(theme)
  // pasek stanu / kolor przeglądarki w kolorze tła
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) {
    const bg = getComputedStyle(root).backgroundColor
    meta.setAttribute('content', bg && bg !== 'rgba(0, 0, 0, 0)' ? bg : theme === 'dark' ? '#000000' : '#eef0f7')
  }
}

// motyw z pamięci podręcznej stosujemy od razu (także na ekranie logowania)
applyAppearance(sanitize(readCache()))

interface SettingsCtx {
  settings: UiSettings
  update: (patch: Partial<UiSettings>) => void
  reset: () => void
  resolvedTheme: 'light' | 'dark'
}

const SettingsContext = createContext<SettingsCtx | null>(null)

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<UiSettings>(() => sanitize(readCache()))
  const [systemDark, setSystemDark] = useState(() => resolveTheme('system') === 'dark')
  // format kwot musi być znany już przy renderze dzieci (klucz widoków zależy od niego)
  setFormatPrefs({ decimals: settings.amountDecimals })
  const pending = useRef<Partial<UiSettings>>({})
  const timer = useRef<number | undefined>(undefined)

  // wczytanie z serwera (ustawienia „chodzą” za użytkownikiem między urządzeniami)
  useEffect(() => {
    api
      .getSettings()
      .then((remote) => {
        setSettings((s) => sanitize(remote as Partial<UiSettings>, s))
      })
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    let mq: MediaQueryList | null = null
    try {
      mq = window.matchMedia('(prefers-color-scheme: dark)')
    } catch {
      return
    }
    const on = (e: MediaQueryListEvent) => setSystemDark(e.matches)
    mq.addEventListener('change', on)
    return () => mq?.removeEventListener('change', on)
  }, [])

  useEffect(() => {
    applyAppearance(settings)
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(settings))
    } catch {
      /* brak localStorage — trudno */
    }
  }, [settings, systemDark])

  const update = useCallback((patch: Partial<UiSettings>) => {
    setSettings((s) => ({ ...s, ...patch }))
    pending.current = { ...pending.current, ...patch }
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      const body = pending.current
      pending.current = {}
      api.saveSettings(body).catch(() => undefined)
    }, 500)
  }, [])

  // reset wyglądu nie rusza motywu ani prywatności
  const reset = useCallback(() => update({ ...DEFAULTS, theme: settings.theme, privacy: settings.privacy }), [update, settings.theme, settings.privacy])

  const value = useMemo<SettingsCtx>(
    () => ({ settings, update, reset, resolvedTheme: settings.theme === 'system' ? (systemDark ? 'dark' : 'light') : settings.theme }),
    [settings, update, reset, systemDark],
  )
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings() {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings poza SettingsProvider')
  return ctx
}
