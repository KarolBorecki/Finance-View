import { useState } from 'react'
import { api } from '../api'
import { useData, usePeriod } from '../context'
import { fmtDate, money, monthLabel, num, pct, weekdayLabel } from '../format'
import { locale, t as tr } from '../i18n'
import type { ShopStats, ShopStatsRow } from '../types'
import { Empty, ErrorBox, Loading, ShopBadge, useLoad } from './ui'

type Sort = 'count' | 'total' | 'avg' | 'recent' | 'trend'

const SORTS: Sort[] = ['count', 'total', 'avg', 'recent', 'trend']
const WEEKDAYS_ON = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
const num1 = (v: number) => num(v, 1)

/** Jak często: średni odstęp między zakupami (albo data jedynego zakupu). */
function often(r: ShopStatsRow): string {
  if (r.count === 1) return tr('shopStats.once', { date: fmtDate(r.last_date) })
  const gap = r.avg_gap_days
  if (gap === null || gap < 1.5) return tr('shopStats.daily')
  return tr('shopStats.everyDays', { days: num1(gap) })
}

function ago(days: number): string {
  if (days === 0) return tr('shopStats.today')
  if (days === 1) return tr('shopStats.yesterday')
  return tr('shopStats.daysAgo', { count: days })
}

/** Zmiana kwoty względem poprzedniego okresu (null = wcześniej nie kupowałeś). */
function trend(r: ShopStatsRow): number | null {
  return r.previous.total ? (r.total - r.previous.total) / r.previous.total : null
}

function TrendBadge({ r }: { r: ShopStatsRow }) {
  const t = trend(r)
  if (t === null) return null
  const flat = Math.abs(t) < 0.05
  return (
    <span className={`trend-badge ${flat ? '' : t > 0 ? 'up' : 'down'}`} title={tr('shopStats.prevPeriodTitle', { count: r.previous.count, amount: money(r.previous.total) })}>
      {flat ? '≈' : t > 0 ? '▲' : '▼'} {pct(Math.abs(t), 0)}
    </span>
  )
}

function sorted(rows: ShopStatsRow[], sort: Sort): ShopStatsRow[] {
  const val = (r: ShopStatsRow) =>
    sort === 'recent' ? -r.days_since_last : sort === 'trend' ? (trend(r) ?? (r.previous.total ? 0 : Infinity)) : r[sort]
  return [...rows].sort((a, b) => val(b) - val(a) || b.count - a.count || a.name.localeCompare(b.name, locale()))
}

/** Podsumowanie nad listą: ile sklepów, ulubiony, zmiana względem poprzedniego okresu. */
function Summary({ d }: { d: ShopStats }) {
  const rows = d.shops
  const fresh = rows.filter((r) => r.first_ever >= d.date_from)
  const fav = rows[0]
  const priciest = [...rows].filter((r) => r.count >= 2).sort((a, b) => b.avg - a.avg)[0]
  const change = d.previous_total ? (d.with_shop_total - d.previous_total) / d.previous_total : null
  const top3 = rows.length > 3 ? [...rows].sort((a, b) => b.total - a.total).slice(0, 3).reduce((s, r) => s + r.share, 0) : null
  return (
    <div className="shop-summary">
      <div>
        <span className="tiny muted">{tr('shopStats.shops')}</span>
        <strong>{rows.length}</strong>
        <span className="tiny muted">{fresh.length ? tr('shopStats.newCount', { count: fresh.length }) : tr('shopStats.noNew')}</span>
      </div>
      {fav && (
        <div>
          <span className="tiny muted">{tr('shopStats.mostOften')}</span>
          <strong className="truncate">
            {fav.icon ?? '🏪'} {fav.name}
          </strong>
          <span className="tiny muted">
            {fav.count}× · {often(fav)}
          </span>
        </div>
      )}
      {priciest && (
        <div>
          <span className="tiny muted">{tr('shopStats.priciest')}</span>
          <strong className="truncate">
            {priciest.icon ?? '🏪'} {priciest.name}
          </strong>
          <span className="tiny muted">{tr('shopStats.avg', { amount: money(priciest.avg) })}</span>
        </div>
      )}
      <div>
        <span className="tiny muted">{tr('shopStats.vsPrev')}</span>
        <strong className={change === null ? '' : change > 0 ? 'neg' : 'pos'}>
          {change === null ? '—' : `${change > 0 ? '+' : change < 0 ? '−' : ''}${pct(Math.abs(change), 0)}`}
        </strong>
        <span className="tiny muted">{top3 !== null ? tr('shopStats.top3', { pct: pct(top3, 0) }) : tr('shopStats.before', { amount: money(d.previous_total) })}</span>
      </div>
    </div>
  )
}

function Detail({ r, from }: { r: ShopStatsRow; from: string }) {
  const wdMax = Math.max(1, ...r.weekdays)
  const topDay = r.weekdays.indexOf(Math.max(...r.weekdays))
  const mMax = Math.max(1, ...r.months.map((m) => m.total))
  const t = trend(r)
  return (
    <div className="shop-stat-detail">
      <div className="shop-facts">
        <div>
          <span className="tiny muted">{tr('shopStats.min')}</span>
          <strong>{money(r.min)}</strong>
        </div>
        <div>
          <span className="tiny muted">{tr('shopStats.median')}</span>
          <strong>{money(r.median)}</strong>
        </div>
        <div>
          <span className="tiny muted">{tr('shopStats.max')}</span>
          <strong>{money(r.max)}</strong>
        </div>
        <div>
          <span className="tiny muted">{tr('shopStats.last')}</span>
          <strong>{ago(r.days_since_last)}</strong>
        </div>
        <div>
          <span className="tiny muted">{tr('shopStats.perMonth')}</span>
          <strong>{num1(r.per_month)}×</strong>
        </div>
        <div>
          <span className="tiny muted">{tr('shopStats.prevPeriod')}</span>
          <strong>
            {r.previous.count ? `${r.previous.count}× · ${money(r.previous.total)}` : '—'}
            {t !== null && <span className={`tiny ${t > 0 ? 'neg' : 'pos'}`}> ({t > 0 ? '+' : '−'}{pct(Math.abs(t), 0)})</span>}
          </strong>
        </div>
      </div>
      <div className="tiny muted">
        {r.first_ever >= from ? tr('shopStats.newShop', { date: fmtDate(r.first_ever) }) : tr('shopStats.since', { date: fmtDate(r.first_ever) })}
        {r.count > 1 && tr('shopStats.mostlyOn', { day: tr(`shopStats.on.${WEEKDAYS_ON[topDay]}`) })}
      </div>

      <div className="shop-charts">
        <div>
          <div className="label">{tr('shopStats.weekdays')}</div>
          <div className="mini-bars" role="img" aria-label={tr('shopStats.weekdaysAria')}>
            {r.weekdays.map((n, i) => (
              <span key={i} className="mini-bar" title={`${weekdayLabel(i, true)}: ${n}×`}>
                <span className="mini-bar-fill" style={{ height: `${(n / wdMax) * 100}%`, background: r.color ?? 'var(--accent)', opacity: n ? 1 : 0.25 }} />
                <span className="mini-bar-label">{weekdayLabel(i)}</span>
              </span>
            ))}
          </div>
        </div>
        {r.months.length > 1 && (
          <div>
            <div className="label">{tr('shopStats.months')}</div>
            <div className="mini-bars" role="img" aria-label={tr('shopStats.monthsAria')}>
              {r.months.map((m) => (
                <span key={m.month} className="mini-bar" title={`${monthLabel(m.month, true)}: ${m.count}× · ${money(m.total)}`}>
                  <span className="mini-bar-fill" style={{ height: `${(m.total / mMax) * 100}%`, background: r.color ?? 'var(--accent)', opacity: m.total ? 1 : 0.25 }} />
                  <span className="mini-bar-label">{monthLabel(m.month).slice(0, 3)}</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="label">{tr('common.categories')}</div>
      <ul className="bar-list bar-list-wide">
        {r.categories.map((c) => (
          <li key={String(c.category_id)}>
            <span className="bl-label truncate" title={c.name}>
              {c.icon ?? '●'} {c.name}
            </span>
            <span className="bl-bar">
              <span style={{ width: `${(c.count / r.categories[0].count) * 100}%`, background: c.color }} />
            </span>
            <span className="bl-val" title={tr('shopStats.categoryShareTitle', { pct: pct(c.category_share, 0), name: c.name })}>
              {c.count}× · {money(c.total)}
              <span className="tiny muted">{tr('shopStats.categoryShare', { pct: pct(c.category_share, 0) })}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Zestawienie sklepów: ile razy, za ile, jak często i na jakie kategorie (wydatki po zwrotach). */
export function ShopStatsCard() {
  const { period } = usePeriod()
  const { version } = useData()
  const [sort, setSort] = useState<Sort>('count')
  const [open, setOpen] = useState<number | null>(null)
  const st = useLoad(
    () => api.shopStats({ date_from: period.date_from, date_to: period.date_to, account_id: period.account_id }),
    [period.date_from, period.date_to, period.account_id, version],
  )
  const d = st.data
  const rows = sorted(d?.shops ?? [], sort)
  const barKey: 'count' | 'total' | 'avg' = sort === 'total' || sort === 'avg' ? sort : sort === 'count' ? 'count' : 'total'
  const max = Math.max(1, ...rows.map((r) => r[barKey]))

  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h3>{tr('shopStats.title')}</h3>
          <div className="sub">
            {d && d.count
              ? tr('shopStats.withShop', { withShop: d.with_shop_count, count: d.count, shopTotal: money(d.with_shop_total), total: money(d.total) })
              : tr('shopStats.subtitle')}
          </div>
        </div>
      </div>
      <ErrorBox error={st.error} />
      {!d ? (
        <Loading />
      ) : rows.length === 0 ? (
        <Empty title={tr('shopStats.empty')}>
          {tr('shopStats.emptyHint')}
        </Empty>
      ) : (
        <>
          <Summary d={d} />
          <div className="segmented segmented-sm shop-sort" role="radiogroup" aria-label={tr('shopStats.sortAria')}>
            {SORTS.map((k) => (
              <button key={k} role="radio" aria-checked={sort === k} className={`seg ${sort === k ? 'active' : ''}`} onClick={() => setSort(k)}>
                {tr(`shopStats.sort.${k}`)}
              </button>
            ))}
          </div>
          <ul className="shop-stats">
            {rows.map((r) => {
              const isOpen = open === r.shop_id
              return (
                <li key={r.shop_id} className={`shop-stat ${isOpen ? 'open' : ''}`}>
                  <button type="button" className="shop-stat-row" onClick={() => setOpen(isOpen ? null : r.shop_id)} aria-expanded={isOpen}>
                    <span className="shop-stat-main">
                      <span className="shop-stat-name">
                        <ShopBadge name={r.name} color={r.color} icon={r.icon} />
                        {r.first_ever >= d.date_from && <span className="tx-tag new-tag">{tr('shopStats.newTag')}</span>}
                        <TrendBadge r={r} />
                      </span>
                      <span className="tiny muted">
                        {r.count}× · {often(r)}
                        {r.count > 1 && tr('shopStats.lastAgo', { ago: ago(r.days_since_last) })}
                      </span>
                      {/* jeden pasek: długość = wartość sortowania, odcinki = kategorie (wg kwot) */}
                      <span className="cat-mix-track">
                        <span className="cat-mix" style={{ width: `${(r[barKey] / max) * 100}%` }}>
                          {r.categories.map((c) => (
                            <span key={String(c.category_id)} style={{ flex: Math.max(c.total, 1), background: c.color }} title={`${c.name}: ${money(c.total)}`} />
                          ))}
                        </span>
                      </span>
                    </span>
                    <span className="num">
                      <span className="strong">{money(r.total)}</span>
                      <span className="tiny muted">
                        {tr('shopStats.avgShare', { amount: money(r.avg), pct: pct(r.share) })}
                      </span>
                    </span>
                    <span className={`chev ${isOpen ? 'up' : ''}`} aria-hidden>
                      ▾
                    </span>
                  </button>
                  {isOpen && <Detail r={r} from={d.date_from} />}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
}
