import { useState, type FormEvent } from 'react'
import { Trans } from 'react-i18next'
import { api } from '../api'
import { Empty, ErrorBox, Modal, Progress } from '../components/ui'
import { useAdd, useData } from '../context'
import { fmtDate, iso, money, PALETTE, pct } from '../format'
import { currentLang, t as tr } from '../i18n'

const dec = (v: number) => (currentLang() === 'pl' ? String(v).replace('.', ',') : String(v))
import type { SavingsGoal } from '../types'

function GoalForm({ initial, onClose }: { initial: Partial<SavingsGoal>; onClose: () => void }) {
  const { bump } = useData()
  const [name, setName] = useState(initial.name ?? '')
  const [target, setTarget] = useState(initial.target_amount ? dec(initial.target_amount) : '')
  const [targetDate, setTargetDate] = useState(initial.target_date ?? '')
  const [color, setColor] = useState(initial.color ?? '#0ea5e9')
  const [anchor, setAnchor] = useState(
    initial.balance_anchor !== null && initial.balance_anchor !== undefined ? dec(initial.balance_anchor) : '',
  )
  const [anchorDate, setAnchorDate] = useState(() => initial.balance_anchor_date ?? iso(new Date()))
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const t = target.trim() ? Number(target.replace(/\s/g, '').replace(',', '.')) : null
    if (t !== null && (!Number.isFinite(t) || t < 0)) return setError(tr('goals.invalidTarget'))
    const bal = anchor.trim() ? Number(anchor.replace(/\s/g, '').replace(',', '.')) : null
    if (bal !== null && !Number.isFinite(bal)) return setError(tr('goals.invalidBalance'))
    const data = {
      name,
      target_amount: t,
      target_date: targetDate || null,
      color,
      archived: initial.archived ?? false,
      balance_anchor: bal,
      balance_anchor_date: bal === null ? null : anchorDate || null,
    }
    try {
      if (initial.id) await api.updateGoal(initial.id, data)
      else await api.createGoal(data)
      bump()
      onClose()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  return (
    <Modal title={initial.id ? tr('goals.edit') : tr('goals.new')} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>
          {tr('newCategory.name')}
          <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus placeholder={tr('goals.namePlaceholder')} />
        </label>
        <div className="grid-2">
          <label>
            {tr('goals.target')} <span className="muted">{tr('goals.optShort')}</span>
            <input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder={tr('goals.targetPlaceholder')} />
          </label>
          <label>
            {tr('goals.deadline')} <span className="muted">{tr('goals.optShort')}</span>
            <input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
          </label>
        </div>
        <div className="balance-box">
          <div className="label">{tr('goals.balanceOn')}</div>
          {initial.id && (
            <div className="small" style={{ marginBottom: 8 }}>
              {tr('goals.currently')} <strong>{money(initial.balance ?? 0)}</strong>{' '}
              <span className="muted">
                {initial.balance_anchor_date ? tr('goals.fromAnchor', { date: fmtDate(initial.balance_anchor_date) }) : tr('goals.fromOps')}
              </span>
            </div>
          )}
          <div className="grid-2">
            <label>
              {tr('goals.savedPln')} <span className="muted">{tr('txForm.optional')}</span>
              <span className="money-input">
                <input inputMode="decimal" value={anchor} onChange={(e) => setAnchor(e.target.value)} placeholder={tr('goals.anchorPlaceholder')} aria-label={tr('goals.anchorAria')} />
                <span className="money-suffix" aria-hidden>
                  PLN
                </span>
              </span>
            </label>
            <label>
              {tr('goals.endOfDay')}
              <input type="date" value={anchorDate} onChange={(e) => setAnchorDate(e.target.value)} disabled={!anchor.trim()} aria-label={tr('goals.anchorDateAria')} />
            </label>
          </div>
          <p className="hint" style={{ margin: '8px 0 0' }}>
            <Trans i18nKey="goals.anchorNote" components={{ b: <strong /> }} />
          </p>
        </div>
        <div>
          <div className="label">{tr('categories.color')}</div>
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
            {tr('common.cancel')}
          </button>
          <button className="btn btn-primary">{tr('common.save')}</button>
        </div>
      </form>
    </Modal>
  )
}

export function GoalsSection() {
  const { goals, bump } = useData()
  const add = useAdd()
  const [editing, setEditing] = useState<Partial<SavingsGoal> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const total = goals.reduce((s, g) => s + g.balance, 0)
  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h3>{tr('goals.title')}</h3>
          <div className="sub">{tr('goals.totalSaved', { amount: money(total) })}</div>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setEditing({})}>
          {tr('goals.add')}
        </button>
      </div>
      <ErrorBox error={error} />
      {goals.length === 0 ? (
        <Empty title={tr('goals.none')} />
      ) : (
        <div className="goal-grid">
          {goals.map((g) => (
            <div key={g.id} className="card goal-card" style={{ background: 'var(--surface-2)', opacity: g.archived ? 0.55 : 1 }}>
              <div className="goal-top">
                <div>
                  <div className="goal-name">
                    <span className="dot" style={{ background: g.color }} /> {g.name}
                  </div>
                  {g.target_date && <div className="tiny muted">{tr('goals.by', { date: fmtDate(g.target_date) })}</div>}
                </div>
                <div className="goal-balance" title={g.balance_anchor_date ? tr('goals.anchorTitle', { amount: money(g.balance_anchor ?? 0), date: fmtDate(g.balance_anchor_date) }) : undefined}>
                  {money(g.balance)}
                  {g.balance_anchor_date && <div className="tiny muted goal-anchor">{tr('goals.fromAnchorShort', { date: fmtDate(g.balance_anchor_date) })}</div>}
                </div>
              </div>
              {g.target_amount ? (
                <>
                  <Progress value={g.progress ?? 0} color={g.color} />
                  <div className="goal-meta">
                    <span>
                      {tr('goals.ofTarget', { pct: pct(g.progress ?? 0, 0), amount: money(g.target_amount) })}
                    </span>
                    {g.monthly_needed ? <span>{tr('goals.perMonth', { amount: money(g.monthly_needed) })}</span> : g.monthly_needed === 0 ? <span className="pos">{tr('goals.reached')}</span> : null}
                  </div>
                </>
              ) : (
                <div className="goal-meta">{tr('goals.noTarget')}</div>
              )}
              <div className="goal-actions">
                {!g.archived && (
                  <>
                    <button className="btn btn-primary btn-sm" onClick={() => add.open({ initial: { type: 'saving_deposit', savings_goal_id: g.id } })}>
                      {tr('goals.deposit')}
                    </button>
                    <button className="btn btn-ghost btn-sm" onClick={() => add.open({ initial: { type: 'saving_withdrawal', savings_goal_id: g.id } })}>
                      {tr('goals.withdraw')}
                    </button>
                  </>
                )}
                <span className="spacer" />
                <button className="icon-btn" title={tr('common.edit')} aria-label={tr('common.edit')} onClick={() => setEditing(g)}>
                  ✎
                </button>
                <button
                  className="icon-btn"
                  title={g.archived ? tr('goals.restore') : tr('goals.archive')}
                  aria-label={g.archived ? tr('goals.restore') : tr('goals.archive')}
                  onClick={async () => {
                    await api.updateGoal(g.id, { ...g, archived: !g.archived })
                    bump()
                  }}
                >
                  {g.archived ? '↺' : '⌫'}
                </button>
                <button
                  className="icon-btn"
                  aria-label={tr('common.delete')}
                  onClick={async () => {
                    if (!confirm(tr('goals.deleteConfirm', { name: g.name }))) return
                    try {
                      await api.deleteGoal(g.id)
                      bump()
                    } catch (e) {
                      setError((e as Error).message)
                    }
                  }}
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      {editing && <GoalForm initial={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
