import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Trans } from 'react-i18next'
import { api, type RowText } from '../api'
import { Amount, Empty, ErrorBox, Modal, shopLabel, useLoad } from '../components/ui'
import { useData } from '../context'
import { useProposals } from '../components/RuleProposals'
import { TransferOptions } from '../components/AccountOptions'
import { fmtDate, money, translated } from '../format'
import { t as tr } from '../i18n'
import { fuzzyMatch } from '../fuzzy'
import { groupRules } from '../ruleGroups'
import type { Rule, RuleDirection, RuleField, RuleInput, RuleTest } from '../types'

const FIELD_IDS = ['title', 'counterparty', 'counterparty_account', 'description'] as const satisfies readonly RuleField[]
const FIELDS = FIELD_IDS.map((id) => ({
  id,
  get label() {
    return tr(`ruleForm.field.${id}`)
  },
  get hint() {
    return tr(`ruleForm.fieldHint.${id}`)
  },
  get example() {
    return tr(`ruleForm.fieldExample.${id}`)
  },
}))

const FIELD_SHORT: Record<RuleField, string> = translated(FIELD_IDS, (k) => tr(`ruleForm.fieldShort.${k}`))

const DIRECTION_LABEL: Record<RuleDirection, string> = translated(['any', 'expense', 'income'] as const, (k) => tr(`ruleForm.direction.${k}`))

const EMPTY: RuleInput = {
  pattern: '',
  field: 'description',
  direction: 'any',
  category_id: null,
  savings_goal_id: null,
  mark_transfer: false,
  transfer_account_id: null,
  priority: 0,
}

function targetValue(r: RuleInput): string {
  if (r.mark_transfer) return `t:${r.transfer_account_id ?? ''}`
  if (r.savings_goal_id) return `g:${r.savings_goal_id}`
  if (r.category_id) return `c:${r.category_id}`
  return ''
}

export function RuleForm({
  initial,
  onClose,
  onSaved,
  title,
  importRows,
  onDraft,
}: {
  initial: Partial<Rule>
  onClose: () => void
  onSaved?: (rule: Rule) => void
  title?: string
  /** wiersze przeglądanego importu — podgląd, które z nich zmieni reguła */
  importRows?: RowText[]
  /** szkic bez zapisu (reguła zapamiętywana przy imporcie) — dostaje dane formularza zamiast zapisu na serwerze */
  onDraft?: (rule: RuleInput) => void
}) {
  const { categories, goals, accounts, shops, bump, refresh } = useData()
  const [rule, setRule] = useState<RuleInput>({ ...EMPTY, ...initial })
  // sklep reguły: wybór z listy albo nowy (wpisany); puste = reguła bez sklepu
  const [shopSel, setShopSel] = useState<string>(initial.shop_id ? String(initial.shop_id) : initial.shop_name ? 'new' : '')
  const [shopName, setShopName] = useState(initial.shop_id ? '' : (initial.shop_name ?? ''))
  const [test, setTest] = useState<RuleTest | null>(null)
  const [error, setError] = useState<string | null>(null)
  // wzorce reguły: pierwszy to wzorzec główny, kolejne — dodatkowe (każdy z własnym polem)
  const [pats, setPats] = useState<{ pattern: string; field: RuleField }[]>(() => [
    { pattern: initial.pattern ?? '', field: initial.field ?? EMPTY.field },
    ...(initial.extra_patterns ?? []),
  ])
  const set = (patch: Partial<RuleInput>) => setRule((r) => ({ ...r, ...patch }))
  const setPat = (i: number, patch: Partial<{ pattern: string; field: RuleField }>) => setPats((ps) => ps.map((p, j) => (j === i ? { ...p, ...patch } : p)))
  const hasWildcard = pats.some((p) => /[*?]/.test(p.pattern))
  const target = targetValue(rule)
  const usable = (p: string) => !!p.trim() && !/^[*?\s]+$/.test(p)
  // wzorce do zapisu: pierwszy niepusty jest główny
  const filled = pats.filter((p) => p.pattern.trim())
  // wydatek stały tylko dla reguły z kategorią wydatków
  const recurringOk = !!rule.category_id && categories.find((c) => c.id === rule.category_id)?.kind === 'expense' && rule.direction !== 'income'
  const body: RuleInput = {
    ...rule,
    mark_recurring: recurringOk && !!rule.mark_recurring,
    pattern: filled[0]?.pattern ?? '',
    field: filled[0]?.field ?? pats[0].field,
    extra_patterns: filled.slice(1),
  }
  const patsKey = JSON.stringify(filled)

  // podgląd na żywo w oknie importu: które pozycje tego importu pasują
  const [importHits, setImportHits] = useState<number[] | null>(null)
  useEffect(() => {
    if (!importRows) return
    if (!filled.length || !filled.every((p) => usable(p.pattern))) {
      setImportHits(null)
      return
    }
    const t = setTimeout(() => {
      api
        .ruleProbeRows(body, importRows)
        .then((r) => setImportHits(r.indices))
        .catch(() => setImportHits(null))
    }, 250)
    return () => clearTimeout(t)
  }, [patsKey, rule.direction, rule.exclude_pattern, importRows]) // eslint-disable-line react-hooks/exhaustive-deps

  // podgląd na żywo: które istniejące transakcje pasują
  useEffect(() => {
    if (!filled.length || !filled.every((p) => usable(p.pattern))) {
      setTest(null)
      return
    }
    const t = setTimeout(() => {
      api
        .testRule(body)
        .then(setTest)
        .catch(() => setTest(null))
    }, 350)
    return () => clearTimeout(t)
  }, [patsKey, rule.direction, rule.exclude_pattern]) // eslint-disable-line react-hooks/exhaustive-deps

  function setTarget(v: string) {
    const [k, id] = v.split(':')
    set({
      category_id: k === 'c' ? Number(id) : null,
      savings_goal_id: k === 'g' ? Number(id) : null,
      mark_transfer: k === 't',
      transfer_account_id: k === 't' && id ? Number(id) : null,
    })
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!target) return setError(tr('ruleForm.errTarget'))
    if (!filled.length) return setError(tr('ruleForm.errPattern'))
    if (!filled.every((p) => usable(p.pattern))) return setError(tr('ruleForm.errWildcard'))
    try {
      // sklep po nazwie: istniejący albo nowy; puste pole = reguła bez sklepu
      const payload =
        shopSel === 'new'
          ? { ...body, shop_id: null, shop_name: shopName.trim() || null }
          : { ...body, shop_id: shopSel ? Number(shopSel) : null, shop_name: null }
      if (onDraft) {
        onDraft(payload)
        onClose()
        return
      }
      const saved = initial.id ? await api.updateRule(initial.id, payload) : await api.createRule(payload)
      await refresh()
      bump()
      onSaved?.(saved)
      onClose()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const expCats = categories.filter((c) => c.kind === 'expense')
  const incCats = categories.filter((c) => c.kind === 'income')

  return (
    <Modal title={title ?? (initial.id ? tr('ruleForm.edit') : tr('ruleForm.new'))} onClose={onClose} wide>
      <form className="form" onSubmit={submit}>
        <label>
          {tr('ruleForm.appliesTo')}
          <select value={rule.direction} onChange={(e) => set({ direction: e.target.value as RuleDirection })}>
            <option value="any">{tr('ruleForm.dirAny')}</option>
            <option value="income">{tr('ruleForm.dirIncome')}</option>
            <option value="expense">{tr('ruleForm.dirExpense')}</option>
          </select>
        </label>
        <div className="rule-patterns">
          <div className="label">
            {pats.length > 1 ? tr('ruleForm.patterns') : tr('ruleForm.pattern')}
            {pats.length > 1 && <span className="muted small">{tr('ruleForm.anyMatches')}</span>}
          </div>
          {pats.map((p, i) => {
            const f = FIELDS.find((x) => x.id === p.field)!
            return (
              <div key={i} className="rule-pattern-row">
                <select value={p.field} onChange={(e) => setPat(i, { field: e.target.value as RuleField })} aria-label={tr('ruleForm.fieldAria', { n: i + 1 })} title={f.hint}>
                  {FIELDS.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.label}
                    </option>
                  ))}
                </select>
                <input
                  value={p.pattern}
                  onChange={(e) => setPat(i, { pattern: e.target.value })}
                  placeholder={tr('ruleForm.examplePlaceholder', { example: f.example })}
                  required={i === 0}
                  autoFocus={i === pats.length - 1}
                  className="mono"
                  aria-label={tr('ruleForm.patternAria', { n: i + 1 })}
                />
                {pats.length > 1 && (
                  <button type="button" className="icon-btn" aria-label={tr('ruleForm.removePattern', { n: i + 1 })} onClick={() => setPats((ps) => ps.filter((_, j) => j !== i))}>
                    ✕
                  </button>
                )}
              </div>
            )
          })}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPats((ps) => [...ps, { pattern: '', field: ps[ps.length - 1]?.field ?? 'description' }])}>
            {tr('ruleForm.addPattern')}
          </button>
          <span className="muted small">{tr('ruleForm.multiHint')}</span>
          <span className="muted small">
            <Trans i18nKey={hasWildcard ? 'ruleForm.wildcardHint' : 'ruleForm.containsHint'} components={{ b: <strong />, c: <code /> }} />
          </span>
        </div>
        {importRows && (
          <div className="rule-test rule-test-import">
            <div className="rule-test-head">
              <strong>{tr('ruleForm.inImport')}</strong>
              <span className="muted small">
                {importHits === null
                  ? tr('ruleForm.enterPattern')
                  : importHits.length === 0
                    ? tr('ruleForm.noImportMatch')
                    : tr('ruleForm.willChange', { count: importHits.length })}
              </span>
            </div>
            {importHits && importHits.length > 0 && (
              <table className="table compact">
                <tbody>
                  {importHits.slice(0, 8).map((i) => (
                    <tr key={i}>
                      <td className="truncate" title={importRows[i].description}>
                        {importRows[i].description}
                      </td>
                      <td className="num">{money(importRows[i].amount, importRows[i].currency)}</td>
                    </tr>
                  ))}
                  {importHits.length > 8 && (
                    <tr>
                      <td colSpan={2} className="muted small">
                        {tr('ruleForm.andMore', { count: importHits.length - 8 })}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        )}
        <label>
          {tr('ruleForm.exception')} <span className="muted">{tr('txForm.optional')}</span>
          <input
            value={rule.exclude_pattern ?? ''}
            onChange={(e) => set({ exclude_pattern: e.target.value || null })}
            placeholder={tr('ruleForm.exceptionPlaceholder')}
            className="mono"
          />
          <span className="field-hint">{tr('ruleForm.exceptionHint')}</span>
        </label>
        {initial.id && (initial.excluded_count ?? 0) > 0 && (
          <div className="row small">
            <span className="muted">{tr('ruleForm.singleExceptions', { count: initial.excluded_count })}</span>
            <button
              type="button"
              className="btn btn-text btn-sm"
              onClick={async () => {
                await api.clearRuleExceptions(initial.id!)
                bump()
                onClose()
              }}
            >
              {tr('common.clear')}
            </button>
          </div>
        )}
        <div className="grid-2">
          <label>
            {tr('ruleForm.assign')}
            <select value={target} onChange={(e) => setTarget(e.target.value)} required>
              <option value="">{tr('txForm.pick')}</option>
              {rule.direction !== 'income' && (
                <optgroup label={tr('ruleForm.expenseCategory')}>
                  {expCats.map((c) => (
                    <option key={c.id} value={`c:${c.id}`}>
                      {c.icon ? `${c.icon} ` : ''}
                      {c.name}
                    </option>
                  ))}
                </optgroup>
              )}
              {rule.direction !== 'expense' && (
                <optgroup label={tr('ruleForm.incomeCategory')}>
                  {incCats.map((c) => (
                    <option key={c.id} value={`c:${c.id}`}>
                      {c.icon ? `${c.icon} ` : ''}
                      {c.name}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label={tr('common.savings')}>
                {goals.map((g) => (
                  <option key={g.id} value={`g:${g.id}`}>
                    ◎ {g.name}
                  </option>
                ))}
              </optgroup>
              <TransferOptions accounts={accounts} />
            </select>
          </label>
          <label>
            {tr('ruleForm.priority')}
            <input type="number" value={rule.priority} onChange={(e) => set({ priority: Number(e.target.value) || 0 })} />
            <span className="muted small">{tr('ruleForm.priorityHint')}</span>
          </label>
        </div>

        <label className={`rule-recurring ${recurringOk ? '' : 'disabled'}`}>
          <input type="checkbox" checked={recurringOk && !!rule.mark_recurring} disabled={!recurringOk} onChange={(e) => set({ mark_recurring: e.target.checked })} />
          <span>
            <span className="strong">{tr('ruleForm.markRecurring')}</span>
            <span className="field-hint">
              {recurringOk
                ? tr('ruleForm.recurringOn')
                : tr('ruleForm.recurringOff')}
            </span>
          </span>
        </label>

        <label>
          {tr('txForm.shop')} <span className="muted">{tr('txForm.optional')}</span>
          <select value={shopSel} onChange={(e) => setShopSel(e.target.value)} aria-label={tr('ruleForm.shopAria')}>
            <option value="">{tr('ruleForm.noShop')}</option>
            {shops.map((s) => (
              <option key={s.id} value={s.id}>
                {shopLabel(s)}
              </option>
            ))}
            <option value="new">{tr('ruleForm.newShop')}</option>
          </select>
          {shopSel === 'new' && (
            <input value={shopName} onChange={(e) => setShopName(e.target.value)} maxLength={80} placeholder={tr('ruleForm.newShopPlaceholder')} autoFocus aria-label={tr('ruleForm.newShopAria')} style={{ marginTop: 6 }} />
          )}
          <span className="field-hint">
            {tr('ruleForm.shopHint')}
          </span>
        </label>

        <div className="rule-test">
          <div className="rule-test-head">
            <strong>{importRows ? tr('ruleForm.savedTx') : tr('ruleForm.preview')}</strong>
            <span className="muted small">
              {test === null ? tr('ruleForm.enterPattern') : test.count === 0 ? tr('ruleForm.noExisting') : tr('ruleForm.matchesExisting', { count: test.count })}
            </span>
          </div>
          {test && test.samples.length > 0 && (
            <table className="table compact">
              <tbody>
                {test.samples.map((s) => (
                  <tr key={s.id}>
                    <td className="nowrap muted">{fmtDate(s.date)}</td>
                    <td className="truncate" title={s.description}>
                      {s.description}
                    </td>
                    <td className="muted small nowrap">{s.category_name ?? ''}</td>
                    <td className="num">
                      <Amount value={s.amount} type={s.type} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <ErrorBox error={error} />
        <div className="form-actions">
          <span className="spacer" />
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {tr('common.cancel')}
          </button>
          <button className="btn btn-primary">{onDraft ? tr('ruleForm.done') : tr('ruleForm.save')}</button>
        </div>
      </form>
    </Modal>
  )
}

function Suggestions() {
  const { version, bump } = useData()
  const proposals = useProposals()
  const sug = useLoad(() => api.ruleSuggestions(), [version])
  const [busy, setBusy] = useState<string | null>(null)
  if (!sug.data?.length) return null
  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h3>{tr('rules.suggestions')}</h3>
          <div className="sub">{tr('rules.suggestionsHint')}</div>
        </div>
      </div>
      <ul className="list-rows">
        {sug.data.map((s) => (
          <li key={s.key} className="list-row">
            <div className="list-main">
              <div className="row" style={{ gap: 8, minWidth: 0, flexWrap: 'wrap' }}>
                <code>{s.pattern}</code>
                <span className="muted">→</span>
                <strong className="small">{s.target_label}</strong>
              </div>
              <div className="list-sub">
                {tr('rules.assigned', { count: s.based_on })}
                {/*{s.would_fill ? tr('rules.wouldFill', { count: s.would_fill }) : ''}
                {tr('rules.example', { example: s.examples[0] })}*/}
              </div>
            </div>
            <button
              className="btn btn-primary btn-sm"
              disabled={busy === s.key}
              onClick={async () => {
                setBusy(s.key)
                const r = await api.createRule({
                  pattern: s.pattern,
                  field: s.field,
                  direction: s.direction,
                  category_id: s.category_id,
                  savings_goal_id: null,
                  mark_transfer: false,
                  transfer_account_id: null,
                  priority: 0,
                  auto: true,
                })
                const p = await api.ruleMatches(r.id)
                proposals.show([p])
                bump()
                setBusy(null)
              }}
            >
              {tr('common.add')}
            </button>
            <button
              className="icon-btn"
              title={tr('rules.ignore')}
              aria-label={tr('rules.ignoreAria')}
              onClick={async () => {
                await api.dismissSuggestion(s.key)
                sug.reload()
              }}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function RulesSection() {
  return (
    <>
      <Suggestions />
      <RulesList />
    </>
  )
}

interface RuleFilters {
  q: string
  target: string
  field: '' | RuleField
  direction: '' | RuleDirection
  shop: string
  exceptions: boolean
  recurring: boolean
}

const NO_FILTERS: RuleFilters = { q: '', target: '', field: '', direction: '', shop: '', exceptions: false, recurring: false }

function RulesList() {
  const { version, bump, shops, categories, goals } = useData()
  const rules = useLoad(() => api.rules(), [version])
  const [editing, setEditing] = useState<Partial<Rule> | null>(null)
  const [show, setShow] = useState<'all' | 'auto' | 'mine'>('all')
  const [info, setInfo] = useState<string | null>(null)
  const [f, setF] = useState<RuleFilters>(NO_FILTERS)
  const setFilter = (patch: Partial<RuleFilters>) => setF((x) => ({ ...x, ...patch }))
  const filtered = f.target || f.field || f.direction || f.shop || f.exceptions || f.recurring || f.q.trim()
  const list = useMemo(
    () =>
      (rules.data ?? []).filter((r) => {
        if (show !== 'all' && (show === 'auto' ? !r.auto : r.auto)) return false
        if (f.target) {
          const t = r.mark_transfer ? 't' : r.savings_goal_id ? `g:${r.savings_goal_id}` : `c:${r.category_id}`
          if (f.target === 'g' ? !r.savings_goal_id : f.target !== t) return false
        }
        if (f.field && r.field !== f.field && !(r.extra_patterns ?? []).some((x) => x.field === f.field)) return false
        if (f.direction && r.direction !== f.direction) return false
        if (f.shop && (f.shop === 'none' ? r.shop_id : f.shop === 'any' ? !r.shop_id : String(r.shop_id) !== f.shop)) return false
        if (f.exceptions && !r.exclude_pattern && !r.excluded_count) return false
        if (f.recurring && !r.mark_recurring) return false
        if (
          f.q.trim() &&
          !fuzzyMatch(
            f.q,
            r.pattern,
            ...(r.extra_patterns ?? []).map((x) => x.pattern),
            r.exclude_pattern,
            r.category_name,
            r.savings_goal_name,
            r.transfer_account_name,
            r.shop_name,
          )
        )
          return false
        return true
      }),
    [rules.data, show, f],
  )
  const autoCount = (rules.data ?? []).filter((r) => r.auto).length
  // kategorie, które występują w regułach (do filtra „Przypisuje”)
  const used = new Set((rules.data ?? []).map((r) => r.category_id).filter(Boolean))
  const usedCats = categories.filter((c) => used.has(c.id))
  const usedShops = shops.filter((s) => (rules.data ?? []).some((r) => r.shop_id === s.id))
  // grupowanie podobnych reguł (próg podobieństwa wzorców; 0 = bez grupowania)
  const [threshold, setThreshold] = useState(() => {
    try {
      return Number(localStorage.getItem('finanse_rule_groups') ?? '0.6')
    } catch {
      return 0.6
    }
  })
  const groups = useMemo(() => (threshold > 0 ? groupRules(list, threshold) : []), [list, threshold])
  const targetKey = (r: Rule) => (r.mark_transfer ? `t${r.transfer_account_id}` : r.savings_goal_id ? `g${r.savings_goal_id}` : `c${r.category_id}`)

  function row(r: Rule, similarity?: number) {
    return (
      <li key={r.id} className="list-row clickable" onClick={() => setEditing(r)}>
        <div className="list-main">
          <div className="row" style={{ gap: 8, minWidth: 0 }}>
            <code className="truncate" title={[r.pattern, ...(r.extra_patterns ?? []).map((x) => x.pattern)].join(' · ')}>
              {r.pattern}
            </code>
            {(r.extra_patterns?.length ?? 0) > 0 && <span className="badge">{tr('rules.extraPatterns', { count: r.extra_patterns!.length })}</span>}
            {r.auto ? (
              <span className="badge badge-accent">
                {tr('rules.learned')}
                {r.hits > 1 ? ` ×${r.hits}` : ''}
              </span>
            ) : (
              <span className="badge">{tr('rules.mine')}</span>
            )}
            {r.mark_recurring && (
              <span className="badge badge-accent" title={tr('rules.recurringTitle')}>
                {tr('rules.recurringBadge')}
              </span>
            )}
            {similarity !== undefined && similarity < 1 && (
              <span className="badge" title={tr('rules.similarityTitle')}>
                {Math.round(similarity * 100)}%
              </span>
            )}
          </div>
          <div className="list-sub">
            {FIELD_SHORT[r.field]} · {DIRECTION_LABEL[r.direction]}
            {r.exclude_pattern ? tr('rules.except', { pattern: r.exclude_pattern }) : ''}
            {r.excluded_count ? tr('rules.exceptions', { count: r.excluded_count }) : ''}
            {r.shop_name ? ` · ${shopLabel({ name: r.shop_name, icon: shops.find((s) => s.id === r.shop_id)?.icon })}` : ''}
          </div>
        </div>
        {target(r)}
        <button
          className="icon-btn"
          aria-label={tr('rules.deleteAria')}
          onClick={async (e) => {
            e.stopPropagation()
            if (!confirm(tr('rules.deleteConfirm', { pattern: r.pattern }))) return
            await api.deleteRule(r.id)
            bump()
          }}
        >
          ✕
        </button>
      </li>
    )
  }

  function target(r: Rule) {
    if (r.mark_transfer) return <span className="chip chip-transfer">⇄ {r.transfer_account_name ?? tr('rules.ownTransfer')}</span>
    if (r.savings_goal_name) return <span className="chip chip-saving">◎ {r.savings_goal_name}</span>
    return <span className="chip">{r.category_name}</span>
  }

  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h3>{tr('rules.title')}</h3>
          <div className="sub">{tr('rules.subtitle')}</div>
        </div>
        <div className="row">
          <button
            className="btn btn-ghost btn-sm"
            onClick={async () => {
              const r = await api.applyRules()
              setInfo(tr('rules.applied', { count: r.updated }))
              bump()
            }}
          >
            {tr('rules.applyOld')}
          </button>
          <button className="btn btn-primary btn-sm" onClick={() => setEditing({})}>
            {tr('rules.add')}
          </button>
        </div>
      </div>
      {info && <div className="alert alert-info" style={{ marginBottom: 12 }}>{info}</div>}
      <div className="rules-toolbar">
      <div className="chips">
        {(
          [
            ['all', tr('rules.showAll', { count: rules.data?.length ?? 0 })],
            ['auto', tr('rules.showAuto', { count: autoCount })],
            ['mine', tr('rules.showMine', { count: (rules.data?.length ?? 0) - autoCount })],
          ] as const
        ).map(([id, label]) => (
          <button key={id} className={`chip-btn ${show === id ? 'active' : ''}`} onClick={() => setShow(id)}>
            {label}
          </button>
        ))}
      </div>
        <label className="rules-group-select">
          <span className="small muted">{tr('rules.groupSimilar')}</span>
          <select
            value={threshold}
            onChange={(e) => {
              setThreshold(Number(e.target.value))
              try {
                localStorage.setItem('finanse_rule_groups', e.target.value)
              } catch {
                /* ignorujemy */
              }
            }}
            aria-label={tr('rules.groupAria')}
          >
            <option value={0}>{tr('rules.noGroup')}</option>
            {[0.5, 0.6, 0.7, 0.8, 0.9].map((t) => (
              <option key={t} value={t}>
                {tr('rules.similarity', { pct: Math.round(t * 100) })}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="rules-filters">
        <input
          type="search"
          placeholder={tr('rules.searchPlaceholder')}
          value={f.q}
          onChange={(e) => setFilter({ q: e.target.value })}
          aria-label={tr('rules.searchAria')}
          className="rules-search"
        />
        <select value={f.target} onChange={(e) => setFilter({ target: e.target.value })} aria-label={tr('rules.filterTarget')}>
          <option value="">{tr('rules.anyCategory')}</option>
          {usedCats.filter((c) => c.kind === 'expense').length > 0 && (
            <optgroup label={tr('rules.expenseCategories')}>
              {usedCats
                .filter((c) => c.kind === 'expense')
                .map((c) => (
                  <option key={c.id} value={`c:${c.id}`}>
                    {c.icon ? `${c.icon} ` : ''}
                    {c.name}
                  </option>
                ))}
            </optgroup>
          )}
          {usedCats.filter((c) => c.kind === 'income').length > 0 && (
            <optgroup label={tr('rules.incomeCategories')}>
              {usedCats
                .filter((c) => c.kind === 'income')
                .map((c) => (
                  <option key={c.id} value={`c:${c.id}`}>
                    {c.icon ? `${c.icon} ` : ''}
                    {c.name}
                  </option>
                ))}
            </optgroup>
          )}
          <optgroup label={tr('rules.other')}>
            <option value="g">{tr('rules.savingsGoals')}</option>
            {goals
              .filter((g) => (rules.data ?? []).some((r) => r.savings_goal_id === g.id))
              .map((g) => (
                <option key={g.id} value={`g:${g.id}`}>
                  ◎ {g.name}
                </option>
              ))}
            <option value="t">{tr('rules.ownTransferOpt')}</option>
          </optgroup>
        </select>
        <select value={f.field} onChange={(e) => setFilter({ field: e.target.value as RuleFilters['field'] })} aria-label={tr('rules.filterField')}>
          <option value="">{tr('rules.anyField')}</option>
          {FIELDS.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
        <select value={f.direction} onChange={(e) => setFilter({ direction: e.target.value as RuleFilters['direction'] })} aria-label={tr('rules.filterDirection')}>
          <option value="">{tr('rules.anyDirection')}</option>
          <option value="expense">{tr('rules.onlyExpenses')}</option>
          <option value="income">{tr('rules.onlyIncome')}</option>
          <option value="any">{tr('rules.both')}</option>
        </select>
        <select value={f.shop} onChange={(e) => setFilter({ shop: e.target.value })} aria-label={tr('rules.filterShop')}>
          <option value="">{tr('rules.anyShop')}</option>
          <option value="any">{tr('rules.withShop')}</option>
          <option value="none">{tr('rules.withoutShop')}</option>
          {usedShops.map((s) => (
            <option key={s.id} value={s.id}>
              {shopLabel(s)}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={`chip-btn chip-toggle ${f.exceptions ? 'active' : ''}`}
          aria-pressed={f.exceptions}
          onClick={() => setFilter({ exceptions: !f.exceptions })}
        >
          {tr('rules.withExceptions')}
        </button>
        <button
          type="button"
          className={`chip-btn chip-toggle ${f.recurring ? 'active' : ''}`}
          aria-pressed={f.recurring}
          onClick={() => setFilter({ recurring: !f.recurring })}
        >
          {tr('rules.recurring')}
        </button>
      </div>
      {filtered && (
        <div className="row small muted" style={{ marginBottom: 8, justifyContent: 'space-between' }}>
          <span>{tr('rules.matching', { count: list.length, total: rules.data?.length ?? 0 })}</span>
          <button type="button" className="btn btn-text btn-sm" onClick={() => setF(NO_FILTERS)}>
            {tr('rules.clearFilters')}
          </button>
        </div>
      )}
      {list.length === 0 ? (
        filtered || show !== 'all' ? (
          <Empty title={tr('rules.noMatch')} />
        ) : (
          <Empty title={tr('rules.none')}>{tr('rules.noneHint')}</Empty>
        )
      ) : threshold <= 0 ? (
        <ul className="list-rows">{list.map((r) => row(r))}</ul>
      ) : (
        <div className="rule-groups">
          {groups.filter((g) => g.items.length > 1).map((g) => {
            const mixed = new Set(g.items.map((x) => targetKey(x.rule))).size > 1
            return (
              <details key={g.items[0].rule.id} className="rule-group" open={g.items.length <= 6}>
                <summary>
                  <code className="truncate">{g.items[0].rule.pattern}</code>
                  <span className="badge badge-accent">
                    {tr('rules.rulesCount', { count: g.items.length })}
                  </span>
                  <span className="small muted">{tr('rules.minSimilarity', { pct: Math.round(g.minSimilarity * 100) })}</span>
                  {mixed && (
                    <span className="badge badge-warn" title={tr('rules.mixedTitle')}>
                      {tr('rules.mixed')}
                    </span>
                  )}
                </summary>
                <ul className="list-rows">{g.items.map((x) => row(x.rule, x.similarity))}</ul>
              </details>
            )
          })}
          {groups.some((g) => g.items.length === 1) && (
            <>
              <div className="small muted rule-group-rest">{tr('rules.noSimilar')}</div>
              <ul className="list-rows">{groups.filter((g) => g.items.length === 1).map((g) => row(g.items[0].rule))}</ul>
            </>
          )}
        </div>
      )}
      <p className="tiny muted" style={{ marginTop: 12 }}>
        <Trans i18nKey="rules.footer" components={{ c: <code /> }} />
      </p>
      {editing && <RuleForm initial={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
