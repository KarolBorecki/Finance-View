import { useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { LANGUAGES, currentLang, locale, setLanguage } from '../i18n'
import type { pl } from '../i18n/pl'
import { api } from '../api'
import { isAndroid, isNative } from '../native'
import { downloadJson, enableLocal, forgetMode, localOnlyBuild, localSnapshot, localStorageInfo, resetLocal, restoreLocal } from '../mode'
import { Empty, PageHeader, useLoad } from '../components/ui'
import { useAuth, useData, useToast } from '../context'
import { BANK_LABEL, num } from '../format'
import { AccountsSection } from '../sections/Accounts'
import { CategoriesSection } from '../sections/Categories'
import { CurrenciesSection } from '../sections/Currencies'
import { GoalsSection } from '../sections/Goals'
import { RulesSection } from '../sections/Rules'
import { AccountSection } from '../sections/Account'
import { ShopsCard } from '../sections/Shops'
import { FONTS, loadFont } from '../fonts'
import {
  ACCENTS,
  FONT_MAX,
  FONT_MIN,
  useSettings,
  type ChartSize,
  type ContentWidth,
  type ControlSize,
  type Density,
  type Intensity,
  type Radius,
  type ThemeMode,
} from '../settings'

const SECTIONS = ['kategorie', 'reguly', 'oszczednosci', 'konta', 'waluty', 'importy', 'dane', 'wyglad', 'konto'] as const
type SectionId = (typeof SECTIONS)[number]

function LanguageCard() {
  const { t } = useTranslation()
  const lang = currentLang()
  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h3>{t('settings.appearance.language')}</h3>
          <div className="sub">{t('settings.appearance.languageHint')}</div>
        </div>
      </div>
      <div className="opt-grid">
        {LANGUAGES.map((l) => (
          <button key={l.id} className={`opt ${lang === l.id ? 'active' : ''}`} onClick={() => setLanguage(l.id)} lang={l.id}>
            <span className="opt-preview lang-flag" aria-hidden>
              {l.flag}
            </span>
            {l.label}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Karta z wyborem jednej z kilku opcji (kafelki z podglądem). */
function OptCard<T extends string>({
  title,
  hint,
  value,
  options,
  onChange,
  cols,
  preview,
}: {
  title: string
  hint?: string
  value: T
  options: { id: T; label: string }[]
  onChange: (v: T) => void
  cols?: 3 | 4 | 5
  preview?: (id: T) => ReactNode
}) {
  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h3>{title}</h3>
          {hint && <div className="sub">{hint}</div>}
        </div>
      </div>
      <div className={`opt-grid ${cols ? `opt-grid-${cols}` : ''}`} role="radiogroup" aria-label={title}>
        {options.map((o) => (
          <button key={o.id} role="radio" aria-checked={value === o.id} className={`opt ${value === o.id ? 'active' : ''}`} onClick={() => onChange(o.id)}>
            {preview?.(o.id)}
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Wiersz z przełącznikiem. */
function Toggle({ title, hint, on, onChange }: { title: string; hint: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="toggle-row">
      <div>
        <div className="strong">{title}</div>
        <div className="small muted">{hint}</div>
      </div>
      <button className={`switch ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label={title} onClick={() => onChange(!on)} />
    </div>
  )
}

const FONT_PRESETS = [13, 15, 17, 19]

function Appearance() {
  const { settings, update, reset } = useSettings()
  const { t } = useTranslation()
  const A = (k: keyof typeof pl.settings.appearance) => `settings.appearance.${k}` as 'settings.appearance.theme'
  const opts = <T extends string>(ids: readonly T[], group: string) =>
    ids.map((id) => ({ id, label: t(`settings.appearance.${group}.${id}` as 'settings.appearance.theme') }))
  const themes: { id: ThemeMode; label: string; cls: string }[] = [
    { id: 'dark', label: t('settings.appearance.themeDark'), cls: 'tp-dark' },
    { id: 'light', label: t('settings.appearance.themeLight'), cls: 'tp-light' },
    { id: 'system', label: t('settings.appearance.themeSystem'), cls: 'tp-system' },
  ]
  const intensity: Record<Intensity, [number, number]> = { none: [0, 0], subtle: [0, 0], vivid: [14, 35], bold: [30, 65], max: [50, 90] }
  const radius: Record<Radius, number> = { none: 0, sharp: 3, normal: 8, round: 16 }
  const density: Record<Density, number> = { dense: 2, compact: 4, comfortable: 6, spacious: 9 }
  const controls: Record<ControlSize, number> = { compact: 30, normal: 38, large: 48 }
  const charts: Record<ChartSize, number> = { small: 14, normal: 22, large: 30, xlarge: 38 }
  const widths: Record<ContentWidth, number> = { narrow: 46, normal: 64, wide: 80, full: 96 }
  return (
    <>
      <LanguageCard />

      <h2 className="settings-group">{t(A('groupColors'))}</h2>
      <div className="card">
        <div className="card-head">
          <h3>{t('settings.appearance.theme')}</h3>
        </div>
        <div className="theme-grid">
          {themes.map((th) => (
            <button key={th.id} className={`theme-option ${settings.theme === th.id ? 'active' : ''}`} onClick={() => update({ theme: th.id })}>
              <div className={`theme-preview ${th.cls}`}>
                <span className="l1" />
                <span className="l2" />
              </div>
              <span className="theme-label">{th.label}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="card">
        <div className="card-head">
          <div>
            <h3>{t('settings.appearance.accent')}</h3>
            <div className="sub">{t('settings.appearance.accentHint')}</div>
          </div>
        </div>
        <div className="accent-grid">
          {ACCENTS.map((a) => (
            <button key={a.id} className={`accent-option ${settings.accent === a.id ? 'active' : ''}`} onClick={() => update({ accent: a.id })}>
              <span className="accent-dot" style={{ background: a.color }} />
              {a.label}
            </button>
          ))}
          <label className={`accent-option accent-custom ${settings.accent === 'custom' ? 'active' : ''}`} title={t('settings.appearance.customColor')}>
            <input type="color" value={settings.customAccent} onChange={(e) => update({ accent: 'custom', customAccent: e.target.value })} aria-label={t('settings.appearance.customColor')} />
            {t('settings.appearance.custom')}
          </label>
        </div>
      </div>
      <OptCard
        title={t('settings.appearance.intensity')}
        hint={t('settings.appearance.intensityHint')}
        value={settings.intensity}
        options={opts(['none', 'subtle', 'vivid', 'bold', 'max'] as const, 'intensityOpt')}
        onChange={(intensity) => update({ intensity })}
        cols={5}
        preview={(id) => {
          const [surf, border] = intensity[id]
          return (
            <span className="opt-preview" style={{ background: `color-mix(in srgb, var(--accent) ${surf / 2}%, var(--bg))`, borderColor: `color-mix(in srgb, var(--accent) ${border}%, var(--border))` }}>
              <i style={{ background: id === 'none' ? 'var(--surface-3)' : `color-mix(in srgb, var(--accent) ${20 + surf}%, var(--surface-3))` }} />
              <i style={{ background: 'var(--accent)' }} />
            </span>
          )
        }}
      />
      <OptCard
        title={t(A('contrast'))}
        hint={t(A('contrastHint'))}
        value={settings.contrast}
        options={opts(['normal', 'high'] as const, 'contrastOpt')}
        onChange={(contrast) => update({ contrast })}
        preview={(id) => (
          <span className="opt-preview contrast-preview" data-c={id}>
            <b>Aa</b>
            <small>Aa</small>
          </span>
        )}
      />
      <OptCard
        title={t('settings.appearance.background')}
        value={settings.background}
        options={opts(['glow', 'mesh', 'aurora', 'gradient', 'dots', 'grid', 'solid'] as const, 'backgroundOpt')}
        onChange={(background) => update({ background })}
        cols={4}
        preview={(id) => <span className={`opt-preview bgp-${id}`} />}
      />
      <div className="card">
        <Toggle title={t('settings.appearance.glass')} hint={t('settings.appearance.glassHint')} on={settings.glass} onChange={(glass) => update({ glass })} />
      </div>

      <h2 className="settings-group">{t(A('groupSizes'))}</h2>
      <div className="card">
        <div className="card-head">
          <div>
            <h3>{t('settings.appearance.fontSize')}</h3>
            <div className="sub">{t(A('fontSizeHint'))}</div>
          </div>
          <strong className="font-px">{num(settings.fontPx, 1)} px</strong>
        </div>
        <div className="font-slider">
          <span className="small" aria-hidden>
            A
          </span>
          <input
            type="range"
            min={FONT_MIN}
            max={FONT_MAX}
            step={0.5}
            value={settings.fontPx}
            onChange={(e) => update({ fontPx: Number(e.target.value) })}
            aria-label={t('settings.appearance.fontSize')}
          />
          <span style={{ fontSize: '1.4rem' }} aria-hidden>
            A
          </span>
        </div>
        <div className="chips font-presets">
          {FONT_PRESETS.map((px, i) => (
            <button key={px} className={`chip-btn ${settings.fontPx === px ? 'active' : ''}`} onClick={() => update({ fontPx: px })}>
              {t(`settings.appearance.fontPreset.${(['small', 'normal', 'large', 'xlarge'] as const)[i]}`)}
            </button>
          ))}
        </div>
        <p className="font-sample-text">{t(A('fontSampleText'))}</p>
      </div>
      <OptCard
        title={t(A('controls'))}
        hint={t(A('controlsHint'))}
        value={settings.controlSize}
        options={opts(['compact', 'normal', 'large'] as const, 'controlsOpt')}
        onChange={(controlSize) => update({ controlSize })}
        preview={(id) => (
          <span className="opt-preview size-preview">
            <i style={{ height: controls[id] * 0.6, width: '70%' }} />
          </span>
        )}
      />
      <OptCard
        title={t('settings.appearance.density')}
        hint={t('settings.appearance.densityHint')}
        value={settings.density}
        options={opts(['dense', 'compact', 'comfortable', 'spacious'] as const, 'densityOpt')}
        onChange={(d) => update({ density: d })}
        cols={4}
        preview={(id) => (
          <span className="dens-preview" style={{ gap: density[id] }}>
            <i />
            <i />
            <i />
          </span>
        )}
      />
      <OptCard
        title={t('settings.appearance.radius')}
        value={settings.radius}
        options={opts(['none', 'sharp', 'normal', 'round'] as const, 'radiusOpt')}
        onChange={(r) => update({ radius: r })}
        cols={4}
        preview={(id) => (
          <span className="opt-preview" style={{ borderRadius: radius[id] + 2 }}>
            <i style={{ background: 'var(--surface-3)', borderRadius: radius[id] }} />
            <i style={{ background: 'var(--accent)', borderRadius: radius[id] }} />
          </span>
        )}
      />
      <OptCard
        title={t(A('charts'))}
        hint={t(A('chartsHint'))}
        value={settings.chartSize}
        options={opts(['small', 'normal', 'large', 'xlarge'] as const, 'chartsOpt')}
        onChange={(chartSize) => update({ chartSize })}
        cols={4}
        preview={(id) => (
          <span className="opt-preview chart-preview">
            {[0.5, 0.8, 0.6, 1].map((f, i) => (
              <i key={i} style={{ height: charts[id] * f }} />
            ))}
          </span>
        )}
      />
      <OptCard
        title={t(A('width'))}
        hint={t(A('widthHint'))}
        value={settings.contentWidth}
        options={opts(['narrow', 'normal', 'wide', 'full'] as const, 'widthOpt')}
        onChange={(contentWidth) => update({ contentWidth })}
        cols={4}
        preview={(id) => (
          <span className="opt-preview width-preview">
            <i style={{ width: `${widths[id]}%` }} />
          </span>
        )}
      />

      <h2 className="settings-group">{t('settings.appearance.font')}</h2>
      <div className="card">
        <div className="card-head">
          <div>
            <h3>{t('settings.appearance.font')}</h3>
            <div className="sub">{t('settings.appearance.fontHint')}</div>
          </div>
        </div>
        <div className="font-grid">
          {FONTS.map((f) => (
            <button
              key={f.id}
              className={`font-opt ${settings.fontFamily === f.id ? 'active' : ''}`}
              onClick={() => update({ fontFamily: f.id })}
              onPointerEnter={() => void loadFont(f.id)}
              style={{ fontFamily: f.stack }}
            >
              <span className="font-sample">{t('settings.appearance.fontSample')}</span>
              <span className="font-name">{f.label}</span>
              <span className="font-hint" style={{ fontFamily: 'var(--font-ui)' }}>
                {f.hint}
              </span>
            </button>
          ))}
        </div>
      </div>

      <h2 className="settings-group">{t(A('groupAmounts'))}</h2>
      <div className="card stack">
        <Toggle title={t(A('privacy'))} hint={t(A('privacyHint'))} on={settings.privacy} onChange={(privacy) => update({ privacy })} />
        <Toggle
          title={t(A('decimals'))}
          hint={t(A('decimalsHint'))}
          on={settings.amountDecimals === 'always'}
          onChange={(v) => update({ amountDecimals: v ? 'always' : 'never' })}
        />
      </div>

      <h2 className="settings-group">{t(A('groupPhone'))}</h2>
      <div className="card stack">
        <Toggle title={t(A('navLabels'))} hint={t(A('navLabelsHint'))} on={settings.navLabels} onChange={(navLabels) => update({ navLabels })} />
        <Toggle title={t(A('autoHideNav'))} hint={t(A('autoHideNavHint'))} on={settings.autoHideNav} onChange={(autoHideNav) => update({ autoHideNav })} />
        <Toggle title={t(A('animations'))} hint={t(A('animationsHint'))} on={settings.animations} onChange={(animations) => update({ animations })} />
      </div>

      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn btn-ghost btn-sm" onClick={reset}>
          {t('settings.appearance.reset')}
        </button>
      </div>
    </>
  )
}

function Imports() {
  const { accounts, version, bump } = useData()
  const toast = useToast()
  const batches = useLoad(() => api.importBatches(), [version])
  const { t } = useTranslation()
  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h3>{t('settings.imports.title')}</h3>
          <div className="sub">{t('settings.imports.hint')}</div>
        </div>
      </div>
      {!batches.data?.length ? (
        <Empty title={t('settings.imports.empty')} />
      ) : (
        <ul className="list-rows">
          {batches.data.map((b) => (
            <li key={b.id} className="list-row">
              <div className="list-main">
                <div className="list-title">{b.filename || t('common.file')}</div>
                <div className="list-sub">
                  {new Date(b.created_at).toLocaleString(locale(), { dateStyle: 'short', timeStyle: 'short' })} · {BANK_LABEL[b.bank] ?? b.bank}
                  {b.account_id ? ` · ${accounts.find((a) => a.id === b.account_id)?.name ?? ''}` : ''} · {t('settings.imports.added', { count: b.imported_count })}
                  {b.skipped_count ? t('settings.imports.skipped', { count: b.skipped_count }) : ''}
                </div>
              </div>
              <button
                className="btn btn-danger btn-sm"
                onClick={async () => {
                  if (!confirm(t('settings.imports.undoConfirm'))) return
                  await api.undoImport(b.id)
                  toast(t('settings.imports.undone'))
                  bump()
                }}
              >
                {t('common.undo')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const stamp = () => new Date().toISOString().slice(0, 10)

function DataSection() {
  const { local } = useAuth()
  const { bump } = useData()
  const toast = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const { t } = useTranslation()
  const info = local ? localStorageInfo() : null
  const db = local ? localSnapshot() : null

  async function exportServer() {
    setBusy(true)
    try {
      await downloadJson(await api.exportAll(), t('settings.data.backupFile', { date: stamp() }))
      toast(t('settings.data.downloaded'))
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function restore(file: File) {
    if (!confirm(t('settings.data.restoreConfirm'))) return
    setBusy(true)
    try {
      const r = await restoreLocal(await file.text())
      toast(t('settings.data.restored', { count: r.transactions }))
      bump()
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (!local) {
    return (
      <>
        <div className="card">
          <div className="card-head">
            <div>
              <h3>{t('settings.data.serverMode')}</h3>
              <div className="sub">{t('settings.data.serverModeHint')}</div>
            </div>
          </div>
          <div className="stack">
            <p className="small muted" style={{ margin: 0 }}>
              {t('settings.data.serverToPhone1')} <b>{t('settings.data.serverToPhone2')}</b>.
            </p>
            <div className="row" style={{ flexWrap: 'wrap' }}>
              <button className="btn btn-primary btn-sm" disabled={busy} onClick={exportServer}>
                {t('settings.data.downloadAll')}
              </button>
            </div>
          </div>
        </div>
        <div className="card">
          <div className="card-head">
            <div>
              <h3>{t('settings.data.localModeTitle')}</h3>
              <div className="sub">{t('settings.data.localModeHint')}</div>
            </div>
          </div>
          <button
            className="btn btn-ghost btn-sm"
            onClick={async () => {
              if (!confirm(t('settings.data.switchLocalConfirm'))) return
              await enableLocal()
              window.location.reload()
            }}
          >
            {t('settings.data.switchLocal')}
          </button>
        </div>
      </>
    )
  }

  const kb = info?.bytes ? Math.max(1, Math.round(info.bytes / 1024)) : null
  return (
    <>
      <div className="card">
        <div className="card-head">
          <div>
            <h3>{t('settings.data.localMode')}</h3>
            <div className="sub">{t('settings.data.localModeInfo')}</div>
          </div>
        </div>
        <ul className="list-rows">
          <li className="list-row">
            <div className="list-main">
              <div className="list-title">{t('settings.data.stored')}</div>
              <div className="list-sub">
                {t('settings.data.storedCounts', { tx: db?.transactions.length ?? 0, accounts: db?.accounts.length ?? 0, categories: db?.categories.length ?? 0 })}
                {kb ? ` · ${kb} KB` : ''}
              </div>
            </div>
          </li>
          <li className="list-row">
            <div className="list-main">
              <div className="list-title">{t('settings.data.location')}</div>
              <div className="list-sub">
                {[
                  info?.native && t(isAndroid() ? 'settings.data.locNativeAndroid' : 'settings.data.locNative'),
                  info?.opfs && t('settings.data.locOpfs'),
                  info?.idb && (info?.native ? t('settings.data.locIdbNative') : t('settings.data.locIdb')),
                ]
                  .filter(Boolean)
                  .join(' + ') || t('settings.data.locPending')}
                {info?.persisted === true ? t('settings.data.persisted') : ''}
              </div>
            </div>
          </li>
        </ul>
        {isNative() ? (
          <p className="small muted">{t(isAndroid() ? 'settings.data.nativeNoteAndroid' : 'settings.data.nativeNote')}</p>
        ) : (
          <p className="small muted">{t('settings.data.webNote')}</p>
        )}
      </div>
      <div className="card">
        <div className="card-head">
          <div>
            <h3>{t('settings.data.backup')}</h3>
            <div className="sub">{t('settings.data.backupHint')}</div>
          </div>
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button
            className="btn btn-primary btn-sm"
            disabled={busy}
            onClick={() => downloadJson(localSnapshot(), t('settings.data.backupFile', { date: stamp() })).catch((e: Error) => toast(e.message))}
          >
            {t('settings.data.saveBackup')}
          </button>
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => fileRef.current?.click()}>
            {t('settings.data.loadBackup')}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) restore(f)
            }}
          />
        </div>
        <p className="small muted">{t('settings.data.restoreNote')}</p>
      </div>
      <div className="card">
        <div className="card-head">
          <h3>{t('settings.data.advanced')}</h3>
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          {!localOnlyBuild() && (
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => {
                if (!confirm(t('settings.data.toServerConfirm'))) return
                forgetMode()
                window.location.reload()
              }}
            >
              {t('settings.data.toServer')}
            </button>
          )}
          <button
            className="btn btn-danger btn-sm"
            onClick={async () => {
              if (!confirm(t('settings.data.wipeConfirm1'))) return
              if (!confirm(t('settings.data.wipeConfirm2'))) return
              await resetLocal()
              toast(t('settings.data.wiped'))
              bump()
            }}
          >
            {t('settings.data.wipe')}
          </button>
        </div>
      </div>
    </>
  )
}

export function SettingsPage() {
  const [params, setParams] = useSearchParams()
  const { t } = useTranslation()
  const current: SectionId = SECTIONS.find((s) => s === params.get('s')) ?? 'kategorie'
  return (
    <>
      <PageHeader title={t('settings.title')} />
      <nav className="settings-nav" aria-label={t('settings.sectionsAria')}>
        {SECTIONS.map((s) => (
          <button key={s} className={`chip-btn ${current === s ? 'active' : ''}`} onClick={() => setParams({ s }, { replace: true })}>
            {t(`settings.section.${s}`)}
          </button>
        ))}
      </nav>
      {current === 'kategorie' && (
        <>
          <CategoriesSection />
          <ShopsCard />
        </>
      )}
      {current === 'reguly' && <RulesSection />}
      {current === 'oszczednosci' && <GoalsSection />}
      {current === 'konta' && <AccountsSection />}
      {current === 'waluty' && <CurrenciesSection />}
      {current === 'importy' && <Imports />}
      {current === 'dane' && <DataSection />}
      {current === 'wyglad' && <Appearance />}
      {current === 'konto' && <AccountSection />}
    </>
  )
}
