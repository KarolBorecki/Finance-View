import { useState } from 'react'
import { t } from '../i18n'
import { fmtDate, money } from '../format'
import type { RefundCandidate } from '../types'
import { useRefundCandidates, type RefundQuery } from './refunds'

const who = (c: RefundCandidate) => c.transaction.counterparty || c.transaction.description || '(brak opisu)'
const origAmount = (c: RefundCandidate) =>
  c.transaction.currency !== 'PLN' && c.transaction.amount_orig != null ? money(c.transaction.amount_orig, c.transaction.currency) : money(c.transaction.amount)


/** Panel wyboru wydatku, za który przyszedł zwrot — osadzony w formularzu transakcji. */
export function RefundPicker({ query, onPick, onClose }: { query: RefundQuery; onPick: (c: RefundCandidate) => void; onClose: () => void }) {
  const [q, setQ] = useState('')
  const { items, error } = useRefundCandidates(query, q.trim())
  return (
    <div className="refund-picker" role="group" aria-label={t('refund.pickAria')}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div className="strong small">{t('refund.which')}</div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label={t('refund.closeAria')}>
          ✕
        </button>
      </div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('refund.searchPlaceholder')} aria-label={t('refund.searchAria')} />
      <p className="tiny muted" style={{ margin: 0 }}>
        {q.trim()
          ? t('refund.searchNote')
          : t('refund.defaultNote')}
      </p>
      {error && <div className="small t-expense">{error}</div>}
      {items === null ? (
        <div className="small muted">{t('refund.searching')}</div>
      ) : items.length === 0 ? (
        <div className="small muted">{q.trim() ? t('refund.nothingFound') : t('refund.noMatches')}</div>
      ) : (
        <ul className="refund-list">
          {items.map((c) => (
            <li key={c.transaction.id}>
              <button type="button" className="refund-item" onClick={() => onPick(c)}>
                <span className="dupe-line">
                  <span className="tiny muted nowrap">{fmtDate(c.transaction.date)}</span>
                  <span className="truncate">{who(c)}</span>
                  <span className="amount small t-expense">{origAmount(c)}</span>
                </span>
                <span className="tiny muted">
                  {c.reason}
                  {c.transaction.category_name ? ` · ${c.transaction.category_name}` : ''}
                  {c.transaction.refunded ? t('refund.alreadyRefunded', { refunded: money(c.transaction.refunded), remaining: money(c.remaining) }) : ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
