import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { Trans } from 'react-i18next'
import { api } from '../api'
import { useData, useToast } from '../context'
import { fmtDate, money } from '../format'
import { t } from '../i18n'
import { RULE_FIELD } from '../i18n/reasons'
import type { RuleProposal } from '../types'
import { Modal } from './ui'

const FIELD = RULE_FIELD

const Ctx = createContext<((list: RuleProposal[]) => void) | null>(null)

export function useProposals() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useProposals poza ProposalProvider')
  return { show: ctx }
}

function RuleBadge({ p, target }: { p: RuleProposal; target?: string }) {
  return (
    <div className="rule-card">
      <div className="tiny muted">
        {t('proposals.badge', {
          field: FIELD[p.field],
          direction: p.direction === 'expense' ? t('proposals.dirExpense') : p.direction === 'income' ? t('proposals.dirIncome') : t('proposals.dirAll'),
        })}
      </div>
      <div className="rule-line">
        <code>{p.pattern}</code>
        <span className="muted">→</span>
        <strong>{target ?? p.target_label}</strong>
      </div>
      {p.exclude_pattern && <div className="tiny muted">{t('proposals.except', { pattern: p.exclude_pattern })}</div>}
    </div>
  )
}

function ProposalDialog({ p, onDone }: { p: RuleProposal; onDone: () => void }) {
  const { bump } = useData()
  const toast = useToast()
  const [checked, setChecked] = useState<Set<number>>(() => new Set(p.matches.map((m) => m.id)))
  const [busy, setBusy] = useState(false)
  const all = checked.size === p.matches.length

  async function run(fn: () => Promise<unknown>, message: string) {
    setBusy(true)
    try {
      await fn()
      toast(message)
      bump()
      onDone()
    } catch (e) {
      toast((e as Error).message)
      setBusy(false)
    }
  }

  if (p.kind === 'conflict') {
    return (
      <Modal title={t('proposals.conflictTitle')} onClose={onDone}>
        <div className="form">
          <RuleBadge p={p} />
          <p className="small">
            <Trans i18nKey="proposals.conflictText" values={{ target: p.target_label, newTarget: p.new_target_label }} components={{ b: <strong /> }} />
          </p>
          <div className="choice-list">
            <button
              className="choice"
              disabled={busy}
              onClick={() => run(() => api.exceptRule(p.rule_id, p.transaction_id!), t('proposals.exceptionAdded'))}
            >
              <strong>{t('proposals.exceptionOnly')}</strong>
              <span className="small muted">{t('proposals.exceptionHint', { target: p.new_target_label })}</span>
            </button>
            <button
              className="choice"
              disabled={busy}
              onClick={() => run(() => api.retargetRule(p.rule_id, p.transaction_id!), t('proposals.retargeted', { target: p.new_target_label }))}
            >
              <strong>{t('proposals.retarget', { target: p.new_target_label })}</strong>
              <span className="small muted">{t('proposals.retargetHint')}</span>
            </button>
          </div>
        </div>
      </Modal>
    )
  }

  const toggle = (id: number) =>
    setChecked((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const excluded = p.matches.filter((m) => !checked.has(m.id)).map((m) => m.id)

  return (
    <Modal title={t('proposals.fillTitle')} onClose={onDone}>
      <div className="form">
        <RuleBadge p={p} />
        <p className="small">
          <Trans i18nKey="proposals.fillText" count={p.match_count} components={{ b: <strong /> }} />
        </p>
        <div className="match-list">
          <label className="match-row match-all">
            <input type="checkbox" checked={all} onChange={() => setChecked(all ? new Set() : new Set(p.matches.map((m) => m.id)))} />
            <span className="small strong">{t('proposals.selectAll')}</span>
            <span className="spacer" />
            <span className="tiny muted">
              {checked.size} / {p.matches.length}
            </span>
          </label>
          {p.matches.map((m) => (
            <label key={m.id} className={`match-row ${checked.has(m.id) ? '' : 'off'}`}>
              <input type="checkbox" checked={checked.has(m.id)} onChange={() => toggle(m.id)} />
              <span className="list-main">
                <span className="list-title small">{m.description}</span>
                <span className="list-sub">
                  {fmtDate(m.date)}
                  {m.account_name ? ` · ${m.account_name}` : ''}
                  {!checked.has(m.id) && t('proposals.exception')}
                </span>
              </span>
              <span className={`amount small ${m.type === 'income' ? 'pos' : 'neg'}`}>{money(m.amount)}</span>
            </label>
          ))}
          {p.match_count > p.matches.length && <div className="tiny muted" style={{ padding: 8 }}>{t('proposals.andMore', { count: p.match_count - p.matches.length })}</div>}
        </div>
        <div className="sheet-actions stack-actions">
          <button
            className="btn btn-primary btn-lg"
            disabled={busy || checked.size === 0}
            onClick={() =>
              run(
                () => api.applyRule(p.rule_id, p.match_count > p.matches.length && all ? null : [...checked], excluded),
                `${t('proposals.filled', { count: checked.size })}${excluded.length ? t('proposals.exceptions', { count: excluded.length }) : ''}`,
              )
            }
          >
            {t('proposals.fillSelected', { count: checked.size })}
          </button>
          <div className="row">
            <button className="btn btn-ghost" style={{ flex: 1 }} disabled={busy} onClick={onDone}>
              {t('proposals.justRemember')}
            </button>
            <button className="btn btn-danger" style={{ flex: 1 }} disabled={busy} onClick={() => run(() => api.deleteRule(p.rule_id), t('proposals.notSaved'))}>
              {t('proposals.dontCreate')}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

export function ProposalProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<RuleProposal[]>([])
  const toast = useToast()
  const { bump } = useData()
  const show = useCallback(
    (list: RuleProposal[]) => {
      const ask: RuleProposal[] = []
      for (const p of list) {
        if (p.kind === 'new_rule' && p.match_count === 0) {
          toast(t('proposals.remembered', { pattern: p.pattern, target: p.target_label }), {
            label: t('common.undo'),
            run: () => {
              api.deleteRule(p.rule_id).then(bump)
            },
          })
        } else ask.push(p)
      }
      if (ask.length) setQueue((q) => [...q, ...ask])
    },
    [toast, bump],
  )
  const current = queue[0]
  return (
    <Ctx.Provider value={show}>
      {children}
      {current && <ProposalDialog key={`${current.rule_id}-${current.kind}-${queue.length}`} p={current} onDone={() => setQueue((q) => q.slice(1))} />}
    </Ctx.Provider>
  )
}
