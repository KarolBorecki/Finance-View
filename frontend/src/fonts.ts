/**
 * Kroje pisma dołączone do aplikacji (działają też offline na iPhonie).
 * Każdy krój ładowany jest dopiero, gdy ktoś go wybierze — reszta nie obciąża startu.
 */
import { t } from './i18n'

export type FontFamily = 'system' | 'inter' | 'nunito' | 'manrope' | 'grotesk' | 'lora' | 'mono'

export const FONTS: { id: FontFamily; label: string; hint: string; stack: string }[] = [
  { id: 'system', get label() { return t('font.system') }, get hint() { return t('font.hint.system') }, stack: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, ui-sans-serif, system-ui, sans-serif" },
  { id: 'inter', label: 'Inter', get hint() { return t('font.hint.inter') }, stack: "'Inter Variable', 'Inter', ui-sans-serif, system-ui, sans-serif" },
  { id: 'nunito', label: 'Nunito', get hint() { return t('font.hint.nunito') }, stack: "'Nunito Variable', ui-rounded, ui-sans-serif, system-ui, sans-serif" },
  { id: 'manrope', label: 'Manrope', get hint() { return t('font.hint.manrope') }, stack: "'Manrope Variable', ui-sans-serif, system-ui, sans-serif" },
  { id: 'grotesk', label: 'Space Grotesk', get hint() { return t('font.hint.grotesk') }, stack: "'Space Grotesk Variable', ui-sans-serif, system-ui, sans-serif" },
  { id: 'lora', label: 'Lora', get hint() { return t('font.hint.lora') }, stack: "'Lora Variable', Georgia, 'Times New Roman', serif" },
  { id: 'mono', label: 'JetBrains Mono', get hint() { return t('font.hint.mono') }, stack: "'JetBrains Mono Variable', ui-monospace, 'SF Mono', Menlo, monospace" },
]

export const FONT_IDS = FONTS.map((f) => f.id)

const loaders: Record<Exclude<FontFamily, 'system'>, () => Promise<unknown>> = {
  inter: () => import('@fontsource-variable/inter/wght.css'),
  nunito: () => import('@fontsource-variable/nunito/wght.css'),
  manrope: () => import('@fontsource-variable/manrope/wght.css'),
  grotesk: () => import('@fontsource-variable/space-grotesk/wght.css'),
  lora: () => import('@fontsource-variable/lora/wght.css'),
  mono: () => import('@fontsource-variable/jetbrains-mono/wght.css'),
}

const loaded = new Set<FontFamily>(['system'])

/** Dociąga arkusz z @font-face danego kroju (raz). Błąd sieci = zostaje krój zapasowy. */
export function loadFont(id: FontFamily): Promise<void> {
  if (loaded.has(id)) return Promise.resolve()
  loaded.add(id)
  return loaders[id as Exclude<FontFamily, 'system'>]()
    .then(() => undefined)
    .catch(() => {
      loaded.delete(id)
    })
}

export function fontStack(id: FontFamily): string {
  return (FONTS.find((f) => f.id === id) ?? FONTS[0]).stack
}
