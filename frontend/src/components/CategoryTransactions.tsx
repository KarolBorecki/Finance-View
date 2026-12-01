import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import { AccountOptions } from './AccountOptions'
import { useData, usePeriod, useToast } from '../context'
import { fmtDate, money } from '../format'
import { locale } from '../i18n'
import type { CategoryKind, Transaction } from '../types'
import { useProposals } from './RuleProposals'
import { TransactionForm } from './TransactionForm'
import { ErrorBox, Loading, useLoad } from './ui'

const PAGE = 25

const SORTS = [
  ['-date', 'catTx.sort.newest'],
  ['date', 'catTx.sort.oldest'],
  ['-amount', 'catTx.sort.amountDesc'],
  ['amount', 'catTx.sort.amountAsc'],
  ['name', 'catTx.sort.nameAsc'],
  ['-name', 'catTx.sort.nameDesc'],
] as const
type Sort = (typeof SORTS)[number][0]

/** "12,50" / "12.5" / "" → liczba lub undefined (pomija śmieci). */
function parseAmount(v: string): number | undefined {
  const n = Number(v.replace(/\s/g, '').replace(',', '.'))
  return v.trim() && Number.isFinite(n) && n >= 0 ? n : undefined
}

function payload(t: Transaction, categoryId: number | null) {
  return {
    date: t.date,
    amount: t.amount_orig ?? t.amount, // w walucie transakcji
    type: t.type,
    category_id: categoryId,
    savings_goal_id: t.savings_goal_id,
    description: t.description,
    note: t.note,
    currency: t.currency,
    account_id: t.account_id,
    transfer_account_id: t.transfer_account_id,
    counterparty: t.counterparty,
  }
}

/** Lista transakcji kategorii (w wybranym okresie) z możliwością przeniesienia każdej do innej kategorii. */
export function CategoryTransactions({ categoryId, kind }: { categoryId: number | null; kind: CategoryKind }) {
  const { period } = usePeriod()
  const { categories, accounts, version, bump } = useData()
  const navigate = useNavigate()
  const toast = useToast()
  const proposals = useProposals()
  const { t } = useTranslation()
  const [busy, setBusy] = useState<number | null>(null)
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [sort, setSort] = useState<Sort>('-date')
  const [q, setQ] = useState('')
  const [debounced, setDebounced] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  // '' = jak w wybranym okresie (wszystkie konta albo konto z nagłówka)
  const [account, setAccount] = useState('')
  const [minRaw, setMinRaw] = useState('')
  const [maxRaw, setMaxRaw] = useState('')
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(q.trim()), 250)
    return () => window.clearTimeout(id)
  }, [q])
  const amountMin = parseAmount(minRaw)
  const amountMax = parseAmount(maxRaw)
  const accountId = account || period.account_id
  const activeFilters = (debounced ? 1 : 0) + (account ? 1 : 0) + (amountMin !== undefined ? 1 : 0) + (amountMax !== undefined ? 1 : 0)
  // nowe kryteria = lista od początku (licznik „pokaż więcej” pamiętany per zestaw kryteriów)
  const criteria = [sort, debounced, accountId, amountMin, amountMax].join('|')
  const [more, setMore] = useState({ criteria, limit: PAGE })
  const limit = more.criteria === criteria ? more.limit : PAGE
  const page = useLoad(
    () =>
      api.transactions({
        category_id: categoryId ?? 'none',
        type: kind,
        date_from: period.date_from,
        date_to: period.date_to,
        account_id: accountId,
        q: debounced || undefined,
        amount_min: amountMin,
        amount_max: amountMax,
        sort,
        limit,
      }),
    [categoryId, kind, period.date_from, period.date_to, accountId, debounced, amountMin, amountMax, sort, limit, version],
  )
  const clear = () => {
    setQ('')
    setDebounced('')
    setAccount('')
    setMinRaw('')
    setMaxRaw('')
  }
  const sum = page.data ? (kind === 'income' ? page.data.sum_income : page.data.sum_expense) : 0
  const options = categories.filter((c) => c.kind === kind).sort((a, b) => a.name.localeCompare(b.name, locale()))
  const label = (id: number | null) => {
    const c = categories.find((x) => x.id === id)
    return c ? `${c.icon ? `${c.icon} ` : ''}${c.name}` : t('common.uncategorized')
  }

  async function move(tx: Transaction, to: number | null) {
    if (to === tx.category_id) return
    setBusy(tx.id)
    try {
      const r = await api.updateTransaction(tx.id, payload(tx, to))
      bump()
      if (r.proposal) proposals.show([{ ...r.proposal, transaction_id: tx.id }])
      else {
        toast(t('catTx.movedTo', { label: label(to) }), {
          label: t('common.undo'),
          run: async () => {
            await api.updateTransaction(tx.id, payload({ ...tx, category_id: to }, tx.category_id), false)
            bump()
          },
        })
      }
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  const items = page.data?.items ?? []
  return (
    <div className="glass-sub span-2 cat-tx">
      <div className="card-head">
        <div>
          <h3>{t('common.transactions')} {page.data ? <span className="muted">({page.data.total})</span> : null}</h3>
          <div className="sub">{t('catTx.hint')}</div>
        </div>
        {categoryId !== null && (
          <button className="btn btn-text btn-sm" onClick={() => navigate(`/?kat=${categoryId}`)}>
            {t('catTx.allTransactions')}
          </button>
        )}
      </div>
      <div className="cat-tx-tools">
        <input type="search" className="cat-tx-search" placeholder={t('catTx.searchPlaceholder')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('catTx.searchAria')} />
        <select className="cat-tx-sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label={t('common.sort')}>
          {SORTS.map(([id, label]) => (
            <option key={id} value={id}>
              {t(label)}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={`chip-btn ${showFilters || activeFilters - (debounced ? 1 : 0) > 0 ? 'active' : ''}`}
          onClick={() => setShowFilters((v) => !v)}
          aria-expanded={showFilters}
        >
          {t('common.filters')}{activeFilters - (debounced ? 1 : 0) > 0 ? ` · ${activeFilters - (debounced ? 1 : 0)}` : ''}
        </button>
      </div>
      {showFilters && (
        <div className="cat-tx-filters">
          <label className="field">
            <span>{t('common.account')}</span>
            <select value={account} onChange={(e) => setAccount(e.target.value)}>
              <option value="">{period.account_id ? t('catTx.asInHeader') : t('common.allAccounts')}</option>
              <option value="none">{t('common.noAccount')}</option>
              <AccountOptions accounts={accounts.filter((a) => !a.archived || String(a.id) === account)} />
            </select>
          </label>
          <label className="field">
            <span>{t('catTx.amountFrom')}</span>
            <input inputMode="decimal" placeholder="0" value={minRaw} onChange={(e) => setMinRaw(e.target.value)} />
          </label>
          <label className="field">
            <span>{t('catTx.amountTo')}</span>
            <input inputMode="decimal" placeholder={t('catTx.noLimit')} value={maxRaw} onChange={(e) => setMaxRaw(e.target.value)} />
          </label>
          {activeFilters > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={clear}>
              {t('common.clear')}
            </button>
          )}
        </div>
      )}
      {page.data && activeFilters > 0 && (
        <div className="tiny muted">
          {t('catTx.matches', { count: page.data.total })} <strong className={`amount ${kind}`}>{money(sum)}</strong>
        </div>
      )}
      <ErrorBox error={page.error} />
      {!page.data ? (
        <Loading />
      ) : items.length === 0 ? (
        <div className="small muted">{activeFilters > 0 ? t('catTx.noMatches') : t('catTx.noTx')}</div>
      ) : (
        <ul className="cat-tx-list">
          {items.map((tx) => (
            <li key={tx.id} className={busy === tx.id ? 'busy' : ''}>
              <button type="button" className="cat-tx-main" onClick={() => setEditing(tx)}>
                <span className="cat-tx-desc truncate">{tx.counterparty || tx.description || t('common.noDescription')}</span>
                <span className="tiny muted truncate">
                  {fmtDate(tx.date)}
                  {tx.account_name ? ` · ${tx.account_name}` : ''}
                  {tx.counterparty && tx.title ? ` · ${tx.title}` : ''}
                </span>
              </button>
              <span className={`amount small ${kind}`}>
                {tx.currency !== 'PLN' && tx.amount_orig != null ? money(tx.amount_orig, tx.currency) : money(tx.amount)}
                {tx.currency !== 'PLN' && tx.amount_orig != null && <span className="amount-sub">≈ {money(tx.amount)}</span>}
              </span>
              <select
                className="cat-tx-select"
                value={tx.category_id ?? ''}
                disabled={busy === tx.id}
                onChange={(e) => move(tx, e.target.value ? Number(e.target.value) : null)}
                aria-label={t('catTx.categoryOf', { name: tx.description })}
              >
                <option value="">{t('common.uncategorized')}</option>
                {options.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon ? `${c.icon} ` : ''}
                    {c.name}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
      )}
      {page.data && page.data.total > items.length && (
        <button className="btn btn-ghost btn-sm btn-block" onClick={() => setMore({ criteria, limit: limit + PAGE * 2 })} disabled={page.loading}>
          {t('common.showMore', { count: page.data.total - items.length })}
        </button>
      )}
      {editing && (
        <TransactionForm
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
          }}
        />
      )}
    </div>
  )
}
