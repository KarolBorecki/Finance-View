/**
 * Widgety na ekranie głównym telefonu (Android: AppWidget, iOS: WidgetKit) — tylko w aplikacji natywnej.
 *
 * Widgety nie liczą niczego same: aplikacja po każdej zmianie danych (i po powrocie na pierwszy plan)
 * składa „migawkę” gotowych do wyświetlenia tekstów — kwoty sformatowane w bieżącym języku, etykiety,
 * kolory, paski postępu — i przekazuje ją natywnej wtyczce FinanslyWidgets. Ta zapisuje ją
 * (Android: SharedPreferences, iOS: wspólne UserDefaults grupy aplikacji) i odświeża widgety.
 *
 * Rodzaje widgetów (każdy można dodać kilka razy, w kilku rozmiarach):
 *   spend    — wydatki od początku miesiąca i porównanie z tym samym dniem poprzedniego miesiąca
 *   balance  — bilans miesiąca: przychody, wydatki, oszczędności, co zostaje
 *   accounts — łączne saldo i salda kont
 *   budgets  — wykorzystanie budżetów kategorii i postęp celów oszczędnościowych
 *
 * Kod natywny: android/app/src/main/java/pl/kawakey/finanse/widgets/, ios/App/App/FinanslyWidgetsPlugin.swift,
 * ios/App/FinanslyWidget/. Zmiana kształtu migawki = podnieś SNAPSHOT_VERSION i popraw obie strony.
 */
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from './api'
import { presetRange, useData } from './context'
import { iso, money, orderAccounts, pct } from './format'
import { locale, t } from './i18n'
import { isNative } from './native'
import { useSettings } from './settings'
import type { Account, SavingsGoal } from './types'

export const SNAPSHOT_VERSION = 1

export type Tone = 'income' | 'expense' | 'saving' | 'neutral'

export interface WidgetRow {
  label: string
  value: string
  /** kolor kropki / paska (#rrggbb) */
  color: string | null
  tone: Tone
  /** 0…1 (może przekraczać 1 przy przekroczonym budżecie); null = bez paska */
  progress: number | null
  over: boolean
  /** drobny opis pod wierszem */
  sub: string | null
}

export interface WidgetSnapshot {
  v: number
  /** chwila złożenia migawki (ms od 1970) */
  generatedAt: number
  /** miesiąc, którego dotyczą liczby (YYYY-MM) — widget porównuje go z bieżącą datą */
  monthKey: string
  /** „grudzień 2026” */
  monthLabel: string
  /** „stan na 18.12, 14:05” */
  updated: string
  /** pokazywane zamiast `updated`, gdy zaczął się nowy miesiąc, a aplikacja nie była otwierana */
  stale: string
  /** tekst, gdy widget nie ma jeszcze danych (na wypadek, gdyby natywna strona go potrzebowała) */
  openApp: string
  spend: {
    title: string
    amount: string
    caption: string
    /** „▲ 12% wzgl. 1 100,00 zł miesiąc wcześniej” albo null */
    delta: string | null
    deltaTone: 'good' | 'bad' | null
    /** „śr. 45,00 zł dziennie” */
    perDay: string
  }
  balance: {
    title: string
    rows: WidgetRow[]
    footer: string | null
  }
  accounts: {
    title: string
    total: WidgetRow | null
    rows: WidgetRow[]
    empty: string | null
  }
  budgets: {
    title: string
    rows: WidgetRow[]
    empty: string | null
  }
}

interface WidgetsPlugin {
  update(options: { json: string }): Promise<void>
}

let plugin: WidgetsPlugin | null = null

async function getPlugin(): Promise<WidgetsPlugin> {
  if (!plugin) {
    const { registerPlugin } = await import('@capacitor/core')
    plugin = registerPlugin<WidgetsPlugin>('FinanslyWidgets')
  }
  return plugin
}

function hex(c: string | null | undefined): string | null {
  return c && /^#[0-9a-f]{6}$/i.test(c) ? c : null
}

function row(p: Partial<WidgetRow> & { label: string; value: string }): WidgetRow {
  return { color: null, tone: 'neutral', progress: null, over: false, sub: null, ...p }
}

function cumulative(values: number[]): number[] {
  let s = 0
  return values.map((v) => (s += v))
}

function accountRows(accounts: Account[]): { total: WidgetRow | null; rows: WidgetRow[]; empty: string | null } {
  const active = accounts.filter((a) => !a.archived)
  if (!active.length) return { total: null, rows: [], empty: t('homeWidgets.noAccounts') }
  // foldery (konta główne) mają saldo = suma subkont — w sumie i na liście liczą się tylko konta z operacjami
  const known = orderAccounts(active).filter((a) => a.balance_known && !a.is_group)
  if (!known.length) return { total: null, rows: [], empty: t('homeWidgets.noBalances') }
  const total = known.reduce((s, a) => s + (a.balance_pln ?? a.balance ?? 0), 0)
  return {
    total: row({ label: t('homeWidgets.total'), value: money(total), tone: total < 0 ? 'expense' : 'neutral' }),
    rows: known.map((a) =>
      row({
        label: a.name,
        value: money(a.balance, a.currency),
        color: hex(a.color),
        tone: (a.balance ?? 0) < 0 ? 'expense' : 'neutral',
        sub: a.currency && a.currency !== 'PLN' && a.balance_pln !== null ? `≈ ${money(a.balance_pln)}` : null,
      }),
    ),
    empty: null,
  }
}

function goalRows(goals: SavingsGoal[]): WidgetRow[] {
  return goals
    .filter((g) => !g.archived)
    .map((g) =>
      row({
        label: `🎯 ${g.name}`,
        value: g.target_amount ? `${money(g.balance)} / ${money(g.target_amount)}` : money(g.balance),
        color: hex(g.color),
        tone: 'saving',
        progress: g.target_amount ? Math.max(0, g.progress ?? 0) : null,
        sub: g.target_amount ? t('homeWidgets.ofTarget', { pct: pct(g.progress ?? 0, 0) }) : null,
      }),
    )
}

/** Składa migawkę dla widgetów z bieżących danych (te same zapytania co pulpit, ale zawsze dla wszystkich kont). */
export async function buildSnapshot(accounts: Account[], goals: SavingsGoal[]): Promise<WidgetSnapshot> {
  const now = new Date()
  const thisMonth = presetRange('this_month')
  const lastMonth = presetRange('last_month')
  const [ov, daily, cats] = await Promise.all([
    api.overview(thisMonth),
    api.daily({ date_from: lastMonth.date_from, date_to: thisMonth.date_to }),
    api.categoryStats(thisMonth, 'expense'),
  ])

  // wydatki narastająco: ten miesiąc do dziś vs ten sam dzień poprzedniego miesiąca
  const curKey = (thisMonth.date_from ?? iso(now)).slice(0, 7)
  const prevKey = (lastMonth.date_from ?? '').slice(0, 7)
  const byMonth: Record<string, number[]> = {}
  for (const d of daily) (byMonth[d.date.slice(0, 7)] ??= []).push(d.expense)
  const day = now.getDate()
  const prevCum = cumulative(byMonth[prevKey] ?? [])
  const prevSame = prevCum.length ? prevCum[Math.min(day, prevCum.length) - 1] : 0
  const spent = ov.expense
  const diff = prevSame ? (spent - prevSame) / prevSame : null

  const monthLabel = new Intl.DateTimeFormat(locale(), { month: 'long', year: 'numeric' }).format(now)
  const time = new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }).format(now)

  const budgets = cats.categories
    .filter((c) => c.monthly_budget)
    .map((c) => {
      const budget = c.monthly_budget ?? 0
      const usage = budget ? c.total / budget : 0
      return row({
        label: `${c.icon ?? '●'} ${c.name}`,
        value: `${money(c.total)} / ${money(budget)}`,
        color: hex(c.color),
        tone: usage > 1 ? 'expense' : 'neutral',
        progress: usage,
        over: usage > 1,
        sub: usage > 1 ? t('homeWidgets.overBy', { amount: money(c.total - budget) }) : t('homeWidgets.left', { amount: money(budget - c.total) }),
      })
    })
    // najpierw te najbliżej (albo ponad) limitu
    .sort((a, b) => (b.progress ?? 0) - (a.progress ?? 0))
  const budgetRows = [...budgets, ...goalRows(goals)]

  return {
    v: SNAPSHOT_VERSION,
    generatedAt: now.getTime(),
    monthKey: curKey,
    monthLabel,
    updated: t('homeWidgets.updated', { time }),
    stale: t('homeWidgets.stale'),
    openApp: t('homeWidgets.openApp'),
    spend: {
      title: t('homeWidgets.spendTitle'),
      amount: money(spent),
      caption: monthLabel,
      delta: diff === null ? null : `${diff > 0 ? '▲' : '▼'} ${t('homeWidgets.vsPrev', { pct: pct(Math.abs(diff), 0), amount: money(prevSame) })}`,
      deltaTone: diff === null ? null : diff > 0 ? 'bad' : 'good',
      perDay: t('homeWidgets.perDay', { amount: money(spent / Math.max(day, 1)) }),
    },
    balance: {
      title: t('homeWidgets.balanceTitle'),
      rows: [
        row({ label: t('homeWidgets.income'), value: money(ov.income), tone: 'income' }),
        row({ label: t('homeWidgets.expense'), value: money(ov.expense), tone: 'expense' }),
        row({ label: t('homeWidgets.savings'), value: money(ov.net_savings), tone: 'saving' }),
        row({ label: t('homeWidgets.freeCash'), value: money(ov.free_cash), tone: ov.free_cash < 0 ? 'expense' : 'neutral' }),
      ],
      // odsetek tylko, gdy coś odłożono (0% albo ujemny przy wypłatach z celów niczego nie mówi)
      footer: ov.savings_rate !== null && ov.savings_rate > 0 ? t('homeWidgets.savingsRate', { pct: pct(ov.savings_rate, 0) }) : null,
    },
    accounts: { title: t('homeWidgets.accountsTitle'), ...accountRows(accounts) },
    budgets: {
      title: t('homeWidgets.budgetsTitle'),
      rows: budgetRows,
      empty: budgetRows.length ? null : t('homeWidgets.noBudgets'),
    },
  }
}

let lastJson = ''
let lastPush = 0

/** Przelicza i wysyła migawkę do widgetów (bez wysyłki, gdy nic się nie zmieniło poza godziną). */
export async function pushSnapshot(accounts: Account[], goals: SavingsGoal[]): Promise<void> {
  if (!isNative()) return
  const snap = await buildSnapshot(accounts, goals)
  const key = JSON.stringify({ ...snap, generatedAt: 0, updated: '' })
  // ta sama treść co ostatnio (najwyżej sprzed 6 godzin) — widgety nie muszą się przerysowywać
  if (key === lastJson && Date.now() - lastPush < 6 * 3600_000) return
  await (await getPlugin()).update({ json: JSON.stringify(snap) })
  lastJson = key
  lastPush = Date.now()
}

/**
 * Pilnuje aktualności widgetów: po zmianie danych, języka lub formatu kwot i po powrocie aplikacji
 * na pierwszy plan (np. następnego dnia albo w nowym miesiącu). Poza aplikacją natywną nic nie robi.
 */
export function HomeWidgetsSync(): null {
  const { version, accounts, goals } = useData()
  const { i18n } = useTranslation()
  const { settings } = useSettings()
  const native = isNative()

  useEffect(() => {
    if (!native) return
    let alive = true
    const run = () => {
      if (alive) pushSnapshot(accounts, goals).catch(() => undefined)
    }
    // po imporcie albo serii zmian dane odświeżają się kilka razy pod rząd — liczymy raz, po chwili ciszy
    const timer = window.setTimeout(run, 1200)
    const onVisible = () => {
      if (document.visibilityState === 'visible') run()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [native, version, accounts, goals, i18n.language, settings.amountDecimals])

  return null
}
