import { useEffect, useState } from 'react'
import { Trans } from 'react-i18next'
import { api } from '../api'
import { ErrorBox, Loading } from '../components/ui'
import { useData } from '../context'
import { money } from '../format'
import { currentLang, t } from '../i18n'
import type { CurrencyRates } from '../types'

interface Row {
  code: string
  value: string
}

const fmtRate = (v: number) => (currentLang() === 'pl' ? String(v).replace('.', ',') : String(v))
const parseRate = (v: string) => {
  const n = Number(v.replace(/\s/g, '').replace(',', '.'))
  return v.trim() && Number.isFinite(n) && n > 0 ? n : null
}

/** Globalne kursy walut: 1 jednostka = tyle złotych. Zmiana przelicza wszystkie kwoty w walutach obcych. */
export function CurrenciesSection() {
  const { bump, version } = useData()
  const [data, setData] = useState<CurrencyRates | null>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [adding, setAdding] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    api
      .currencies()
      .then((d) => {
        if (!alive) return
        setData(d)
        const codes = [...new Set([...d.used.filter((c) => c !== d.base), ...Object.keys(d.rates)])]
        setRows(codes.map((code) => ({ code, value: d.rates[code] !== undefined ? fmtRate(d.rates[code]) : '' })))
      })
      .catch((e: Error) => alive && setError(e.message))
    return () => {
      alive = false
    }
  }, [version])

  if (!data) return error ? <ErrorBox error={error} /> : <Loading />

  const present = new Set(rows.map((r) => r.code))
  const suggestions = data.common.filter((c) => !present.has(c) && c !== data.base)
  const dirty = rows.some((r) => (data.rates[r.code] === undefined ? r.value.trim() !== '' : parseRate(r.value) !== data.rates[r.code])) ||
    Object.keys(data.rates).some((c) => !present.has(c))

  const add = (raw: string) => {
    const code = raw.trim().toUpperCase()
    setError(null)
    if (!/^[A-Z]{3}$/.test(code)) return setError(t('currencies.codeInvalid'))
    if (code === data.base) return setError(t('currencies.baseCurrency'))
    if (!present.has(code)) setRows([...rows, { code, value: '' }])
    setAdding('')
  }

  async function save() {
    setError(null)
    setInfo(null)
    const rates: Record<string, number> = {}
    for (const r of rows) {
      if (!r.value.trim()) continue
      const v = parseRate(r.value)
      if (v === null) return setError(t('currencies.rateInvalid', { code: r.code }))
      rates[r.code] = v
    }
    setBusy(true)
    try {
      const d = await api.setCurrencies(rates)
      setData(d)
      setInfo(d.updated ? t('currencies.savedRecalc', { count: d.updated }) : t('currencies.saved'))
      bump()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h3>{t('currencies.title')}</h3>
          <div className="sub">{t('currencies.subtitle')}</div>
        </div>
      </div>
      {data.missing.length > 0 && (
        <div className="alert alert-warn" style={{ marginBottom: 12 }}>
          <Trans i18nKey="currencies.missing" values={{ list: data.missing.join(', ') }} components={{ b: <strong /> }} />
        </div>
      )}
      {rows.length === 0 ? (
        <p className="small muted">{t('currencies.noForeign')}</p>
      ) : (
        <ul className="rate-list">
          {rows.map((r, i) => {
            const v = parseRate(r.value)
            const used = data.used.includes(r.code)
            return (
              <li key={r.code} className="rate-row">
                <span className="rate-code">
                  1 {r.code}
                  {used && <span className="tiny muted">{t('currencies.inUse')}</span>}
                </span>
                <span className="rate-eq">=</span>
                <input
                  inputMode="decimal"
                  value={r.value}
                  onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
                  placeholder={t('currencies.ratePlaceholder')}
                  aria-label={t('currencies.rateAria', { code: r.code })}
                  className={r.value.trim() && v === null ? 'invalid' : ''}
                />
                <span className="rate-unit">{t('currencies.unit')}</span>
                <span className="rate-example tiny muted">{v !== null ? `100 ${r.code} ≈ ${money(100 * v)}` : t('currencies.noRate')}</span>
                <button type="button" className="icon-btn" aria-label={t('currencies.removeRate', { code: r.code })} onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                  ×
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <div className="rate-add">
        <input
          value={adding}
          onChange={(e) => setAdding(e.target.value.toUpperCase())}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add(adding)
            }
          }}
          list="rate-codes"
          maxLength={3}
          placeholder="GBP"
          aria-label={t('currencies.codeAria')}
        />
        <datalist id="rate-codes">
          {suggestions.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => add(adding)} disabled={!adding.trim()}>
          {t('currencies.addCurrency')}
        </button>
        <span className="spacer" />
        <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={busy || !dirty}>
          {busy ? t('currencies.saving') : t('currencies.saveRates')}
        </button>
      </div>
      <ErrorBox error={error} />
      {info && <div className="alert alert-info" style={{ marginTop: 10 }}>{info}</div>}
      <p className="hint" style={{ marginTop: 12 }}>
        {t('currencies.hint')}
      </p>
    </div>
  )
}
