import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { api } from '../api'
import { Empty, ErrorBox, Modal } from '../components/ui'
import { useData } from '../context'
import { BANK_LABEL, fmtAccount, fmtDate, fmtIdentifier, fmtPhone, iso, money, orderAccounts, PALETTE } from '../format'
import { currentLang, t } from '../i18n'
import type { Account } from '../types'

const BANK_OPTIONS = [
  { id: 'ipko', label: 'PKO BP (iPKO)' },
  { id: 'ing', label: 'ING Bank Śląski' },
  { id: 'credit_agricole', label: 'Credit Agricole' },
  { id: 'millennium', label: 'Bank Millennium' },
  { id: 'revolut', label: 'Revolut' },
  {
    id: 'other',
    get label() {
      return t('bank.other')
    },
  },
]

/** Lista wartości jako „pigułki” z polem do dopisywania kolejnych. */
function ListEditor({
  values,
  onChange,
  draft,
  onDraft,
  placeholder,
  format,
  inputMode,
  label,
}: {
  values: string[]
  onChange: (v: string[]) => void
  draft: string
  onDraft: (v: string) => void
  placeholder: string
  format: (v: string) => string
  inputMode: 'numeric' | 'tel'
  label: string
}) {
  const add = () => {
    const v = draft.trim()
    if (v && !values.includes(v)) onChange([...values, v])
    onDraft('')
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      add()
    } else if (e.key === 'Backspace' && !draft && values.length) onChange(values.slice(0, -1))
  }
  return (
    <div className="list-editor">
      {values.map((v) => (
        <span key={v} className="id-chip">
          {format(v)}
          <button type="button" aria-label={t('accounts.removeItem', { item: format(v) })} onClick={() => onChange(values.filter((x) => x !== v))}>
            ×
          </button>
        </span>
      ))}
      <span className="list-editor-add">
        <input
          value={draft}
          onChange={(e) => onDraft(e.target.value)}
          onKeyDown={onKey}
          onBlur={add}
          placeholder={placeholder}
          inputMode={inputMode}
          aria-label={label}
        />
        {draft.trim() && (
          <button type="button" className="btn btn-ghost btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={add}>
            {t('common.add')}
          </button>
        )}
      </span>
    </div>
  )
}

/** Rachunek (waluta, numery, telefony BLIK, saldo — zawsze w jakimś banku) albo bank (grupa rachunków z formatem wyciągu). */
type AccountKind = 'account' | 'group'
const KIND_OPTIONS: AccountKind[] = ['account', 'group']

export function AccountForm({ initial, onClose, onSaved }: { initial: Partial<Account>; onClose: () => void; onSaved?: (a: Account) => void }) {
  const { goals, accounts, currencies, bump } = useData()
  const [kind, setKind] = useState<AccountKind>(initial.is_group ? 'group' : 'account')
  const [name, setName] = useState(initial.name ?? '')
  const [bank, setBank] = useState(initial.bank ?? 'ipko')
  const [numbers, setNumbers] = useState<string[]>(() =>
    (initial.numbers ?? (initial.number ? [initial.number] : [])).map((n) => (/^\d{4}$/.test(n) ? n : fmtAccount(n))),
  )
  const [numberDraft, setNumberDraft] = useState('')
  const [phones, setPhones] = useState<string[]>(() => (initial.phones ?? []).map(fmtPhone))
  const [phoneDraft, setPhoneDraft] = useState('')
  const [currency, setCurrency] = useState(initial.currency ?? 'PLN')
  // rachunek zawsze należy do banku (format wyciągu bierzemy z banku)
  const parents = accounts.filter((a) => a.is_group && a.id !== initial.id)
  const [parentId, setParentId] = useState(
    initial.parent_id ? String(initial.parent_id) : parents.length === 1 ? String(parents[0].id) : parents.length ? '' : 'new',
  )
  const [newBankName, setNewBankName] = useState('')
  const [product, setProduct] = useState(initial.product ?? '')
  const hasChildren = !!initial.id && accounts.some((a) => a.parent_id === initial.id)
  const parent = kind === 'account' && parentId && parentId !== 'new' ? accounts.find((a) => a.id === Number(parentId)) : undefined
  const creatingBank = kind === 'account' && parentId === 'new'
  const inBank = !!parent || creatingBank
  const bankFormat = parent?.bank ?? bank
  // waluty z zakładki „Waluty” (+ obecna waluta rachunku, gdyby ktoś usunął jej kurs)
  const currencyChoices = [...new Set([...currencies, ...(initial.currency ? [initial.currency] : [])])]
  const isGroup = kind === 'group'
  const [color, setColor] = useState(initial.color ?? '#0f766e')
  const [goalId, setGoalId] = useState(initial.savings_goal_id ? String(initial.savings_goal_id) : '')
  const [anchor, setAnchor] = useState(
    initial.balance_anchor !== null && initial.balance_anchor !== undefined ? currentLang() === 'pl'
        ? String(initial.balance_anchor).replace('.', ',')
        : String(initial.balance_anchor)
      : '',
  )
  const [anchorDate, setAnchorDate] = useState(() => initial.balance_anchor_date ?? iso(new Date()))
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const bal = anchor.trim() ? Number(anchor.replace(/\s/g, '').replace(',', '.')) : null
    if (bal !== null && !Number.isFinite(bal)) return setError(t('accounts.invalidBalance'))
    const cur = currency.trim().toUpperCase()
    // to, co zostało wpisane, ale nie zatwierdzone Enterem, też się liczy
    const allNumbers = [...numbers, ...(numberDraft.trim() ? [numberDraft.trim()] : [])]
    const allPhones = [...phones, ...(phoneDraft.trim() ? [phoneDraft.trim()] : [])]
    if (!isGroup && !parentId) return setError(t('accounts.pickBankErr'))
    if (creatingBank && !newBankName.trim()) return setError(t('accounts.newBankNameErr'))
    const data = isGroup
      ? { name, bank, color, archived: initial.archived ?? false, is_group: true }
      : {
          is_group: false,
          name,
          bank: bankFormat,
          numbers: allNumbers,
          phones: allPhones,
          currency: cur,
          parent_id: parent ? parent.id : null,
          product: bankFormat === 'revolut' && product.trim() ? product.trim() : null,
          color,
          savings_goal_id: goalId ? Number(goalId) : null,
          archived: initial.archived ?? false,
          balance_anchor: bal,
          balance_anchor_date: bal === null ? null : anchorDate || null,
        }
    try {
      if (creatingBank && !isGroup) {
        // nowy bank tworzymy razem z rachunkiem
        const b = await api.createAccount({ name: newBankName.trim(), bank, color, archived: false, is_group: true })
        Object.assign(data, { parent_id: b.id, bank: b.bank })
      }
      const saved = initial.id ? await api.updateAccount(initial.id, data) : await api.createAccount(data)
      bump()
      onSaved?.(saved)
      onClose()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  return (
    <Modal title={initial.id ? (initial.is_group ? t('accounts.editBank') : t('accounts.editAccount')) : t('accounts.new')} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        {!initial.id && (
          <div className="segmented" role="radiogroup" aria-label={t('txForm.kindAria')}>
            {KIND_OPTIONS.map((k) => (
              <button
                type="button"
                key={k}
                role="radio"
                aria-checked={kind === k}
                className={`seg ${kind === k ? 'active' : ''}`}
                onClick={() => setKind(k)}
              >
                {t(`accounts.kind.${k}`)}
              </button>
            ))}
          </div>
        )}
        <p className="hint" style={{ marginTop: initial.id ? 0 : -6 }}>
          {kind === 'group'
            ? t('accounts.groupHint')
            : t('accounts.accountHint')}
        </p>
        {hasChildren && <p className="hint">{t('accounts.hasChildren')}</p>}
        {isGroup ? (
          <div className="grid-2">
            <label>
              {t('accounts.bankName')}
              <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus placeholder={t('accounts.bankNamePlaceholder')} />
            </label>
            <label>
              {t('accounts.statementFormat')}
              <select value={bank} onChange={(e) => setBank(e.target.value)}>
                {BANK_OPTIONS.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : (
          <div className="grid-2">
            <label>
              {t('accounts.bank')}
              <select value={parentId} onChange={(e) => setParentId(e.target.value)} aria-label={t('accounts.bank')} required>
                <option value="" disabled>
                  {t('accounts.pickBank')}
                </option>
                {parents.map((a) => (
                  <option key={a.id} value={a.id}>
                    🏦 {a.name} · {BANK_LABEL[a.bank] ?? a.bank}
                  </option>
                ))}
                <option value="new">{t('accounts.newBank')}</option>
              </select>
            </label>
            <label>
              {t('accounts.accountName')}
              <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus={!creatingBank} placeholder={t('accounts.accountNamePlaceholder')} />
            </label>
          </div>
        )}
        {creatingBank && (
          <div className="grid-2 new-bank">
            <label>
              {t('accounts.newBankName')}
              <input value={newBankName} onChange={(e) => setNewBankName(e.target.value)} placeholder={t('accounts.bankNamePlaceholder')} autoFocus aria-label={t('accounts.newBankName')} />
            </label>
            <label>
              {t('accounts.newBankFormat')}
              <select value={bank} onChange={(e) => setBank(e.target.value)} aria-label={t('accounts.newBankFormat')}>
                {BANK_OPTIONS.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        {!isGroup && (
          <>
            <div className="grid-2">
              <label>
                {t('accounts.currency')}
                <select value={currency} onChange={(e) => setCurrency(e.target.value)} aria-label={t('accounts.currencyAria')}>
                  {currencyChoices.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              {bankFormat === 'revolut' && (
                <label>
                  {t('accounts.product')} <span className="muted">{t('txForm.optional')}</span>
                  <input value={product} onChange={(e) => setProduct(e.target.value)} placeholder={t('accounts.productPlaceholder')} maxLength={40} />
                </label>
              )}
            </div>
            <p className="hint">
              {inBank
                ? `${t('accounts.importHint', { bank: parent?.name ?? (newBankName || t('accounts.newBankFallback')), currency })}${bankFormat === 'revolut' ? t('accounts.revolutSavings') : ''}${t('accounts.sameNumber')}`
                : ''}{' '}
              {t('accounts.missingCurrency')}
            </p>
            <div>
              <div className="label">
                {t('accounts.numbers')} <span className="muted">{t('accounts.numbersHint')}</span>
              </div>
              <ListEditor
                values={numbers}
                onChange={setNumbers}
                draft={numberDraft}
                onDraft={setNumberDraft}
                placeholder={numbers.length ? t('accounts.nextNumber') : t('accounts.numberPlaceholder')}
                format={(v) => (/^\d{4}$/.test(v.replace(/\s/g, '')) ? t('format.card', { last4: v.replace(/\s/g, '') }) : v)}
                inputMode="numeric"
                label={t('accounts.addNumber')}
              />
            </div>
            <div>
              <div className="label">
                {t('accounts.phones')} <span className="muted">{t('accounts.phonesHint')}</span>
              </div>
              <ListEditor
                values={phones}
                onChange={setPhones}
                draft={phoneDraft}
                onDraft={setPhoneDraft}
                placeholder={phones.length ? t('accounts.nextPhone') : t('accounts.phonePlaceholder')}
                format={(v) => v}
                inputMode="tel"
                label={t('accounts.addPhone')}
              />
            </div>
            <label>
              {t('accounts.isSavings')} <span className="muted">{t('txForm.optional')}</span>
              <select value={goalId} onChange={(e) => setGoalId(e.target.value)}>
                <option value="">{t('accounts.notSavings')}</option>
                {goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {t('accounts.toGoal', { name: g.name })}
                  </option>
                ))}
              </select>
            </label>
            <p className="hint">
              {t('accounts.transfersHint')}
            </p>
            <div className="balance-box">
              <div className="label">{t('accounts.balance')}</div>
              {initial.id && (
                <div className="small" style={{ marginBottom: 8 }}>
                  {initial.balance_known ? (
                    <>
                      {t('accounts.balanceToday')} <strong>{money(initial.balance, initial.currency)}</strong>
                      {initial.currency && initial.currency !== 'PLN' && initial.balance_pln !== null && (
                        <span className="muted"> ≈ {money(initial.balance_pln)}</span>
                      )}{' '}
                      <span className="muted">
                        {t('accounts.balanceSource', {
                          source: initial.balance_source === 'manual' ? t('accounts.fromManual') : t('accounts.fromStatement'),
                          date: fmtDate(initial.balance_date),
                        })}
                      </span>
                    </>
                  ) : (
                    <span className="muted">{t('accounts.balanceUnknown')}</span>
                  )}
                </div>
              )}
              <div className="grid-2">
                <label>
                  {t('accounts.currentBalance', { currency: currency || 'PLN' })} <span className="muted">{t('txForm.optional')}</span>
                  <span className="money-input">
                    <input inputMode="decimal" value={anchor} onChange={(e) => setAnchor(e.target.value)} placeholder={t('accounts.balancePlaceholder')} aria-label={t('accounts.balanceAria', { currency: currency || 'PLN' })} />
                    <span className="money-suffix" aria-hidden>
                      {currency || 'PLN'}
                    </span>
                  </span>
                  {currency && currency !== 'PLN' && <span className="field-hint strong">{t('accounts.inAccountCurrency', { currency })}</span>}
                </label>
                <label>
                  {t('accounts.endOfDay')}
                  <input type="date" value={anchorDate} onChange={(e) => setAnchorDate(e.target.value)} disabled={!anchor.trim()} />
                </label>
              </div>
              <p className="hint">
                {t('accounts.balanceHint')}
              </p>
            </div>
          </>
        )}
        <div>
          <div className="label">{t('categories.color')}</div>
          <div className="swatches">
            {PALETTE.map((c) => (
              <button
                type="button"
                key={c}
                className={`swatch ${c === color ? 'active' : ''}`}
                style={{ background: c }}
                onClick={() => setColor(c)}
                aria-label={c}
              />
            ))}
          </div>
        </div>
        <ErrorBox error={error} />
        <div className="form-actions">
          <span className="spacer" />
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button className="btn btn-primary">{t('common.save')}</button>
        </div>
      </form>
    </Modal>
  )
}

export function AccountsSection() {
  const { accounts, bump } = useData()
  const [editing, setEditing] = useState<Partial<Account> | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h3>{t('accounts.title')}</h3>
          <div className="sub">{t('accounts.subtitle')}</div>
        </div>
        <div className="row">
          {accounts.length > 0 && (
            <button
              className="btn btn-ghost btn-sm"
              onClick={async () => {
                const r = await api.detectTransfers()
                const parts = [
                  r.updated ? t('accounts.marked', { count: r.updated }) : '',
                  r.paired ? t('accounts.paired', { count: r.paired }) : '',
                ].filter(Boolean)
                setInfo(parts.length ? `${parts.join(', ').replace(/^./, (c) => c.toUpperCase())}.` : t('accounts.noNewTransfers'))
                bump()
              }}
            >
              {t('accounts.detect')}
            </button>
          )}
          <button className="btn btn-primary btn-sm" onClick={() => setEditing({})}>
            {t('accounts.add')}
          </button>
        </div>
      </div>
      {info && (
        <div className="alert alert-info" style={{ marginBottom: 12 }}>
          {info}
        </div>
      )}
      {accounts.length === 0 ? (
        <Empty title={t('accounts.empty')}>{t('accounts.emptyHint')}</Empty>
      ) : (
        <ul className="list-rows">
          {orderAccounts(accounts).map((a) => {
            const ids = a.numbers?.length ? a.numbers : a.number ? [a.number] : []
            const sub = a.parent_id !== null
            return (
              <li key={a.id} className={`list-row clickable ${sub ? 'acc-sub' : ''}`} onClick={() => setEditing(a)} style={{ opacity: a.archived ? 0.5 : 1 }}>
                <span className="tx-ico" style={{ ['--c' as string]: a.color }}>
                  {a.is_group ? '🏦' : sub ? '↳' : '▭'}
                </span>
                <div className="list-main">
                  <div className="list-title">
                    {a.name}
                    {a.currency && a.currency !== 'PLN' && <span className="cur-badge">{a.currency}</span>}
                  </div>
                  <div className="list-sub">
                    {a.is_group ? (
                      t('accounts.bankRow', { format: BANK_LABEL[a.bank] ?? a.bank, count: accounts.filter((c) => c.parent_id === a.id).length })
                    ) : (
                      <>
                        {sub ? (a.product ? t('accounts.inBankProduct', { product: a.product }) : t('accounts.inBank')) : (BANK_LABEL[a.bank] ?? a.bank)}
                        {ids.length ? ` · ${fmtIdentifier(ids[0])}${ids.length > 1 ? ` +${ids.length - 1}` : ''}` : sub ? '' : t('accounts.noNumber')}
                        {a.phones?.length ? ` · ☎ ${fmtPhone(a.phones[0])}${a.phones.length > 1 ? ` +${a.phones.length - 1}` : ''}` : ''}
                        {a.savings_goal_name ? ` · ◎ ${a.savings_goal_name}` : ''}
                      </>
                    )}
                  </div>
                </div>
                <div className="num">
                  {a.is_group ? (
                    <div className="tiny muted">{a.balance_known ? t('accounts.bankTotal', { amount: money(a.balance) }) : t('accounts.balanceQ')}</div>
                  ) : a.balance_known ? (
                    <>
                      <div className={`amount small ${(a.balance ?? 0) < 0 ? 'expense' : ''}`}>{money(a.balance, a.currency)}</div>
                      {a.currency !== 'PLN' && a.balance_pln !== null && <div className="tiny muted">≈ {money(a.balance_pln)}</div>}
                    </>
                  ) : (
                    <div className="tiny muted">{t('accounts.balanceQ')}</div>
                  )}
                  {!a.is_group && (
                    <div className="tiny muted">
                      {t('accounts.ops', { count: a.transaction_count, date: fmtDate(a.last_date) })}
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {editing && <AccountForm initial={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
