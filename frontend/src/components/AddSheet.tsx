import { useRef, useState, type DragEvent } from 'react'
import { api } from '../api'
import { AccountSelect } from './AccountSelect'
import { useData, usePeriod, type AddMode } from '../context'
import { BANK_LABEL } from '../format'
import { t } from '../i18n'
import type { ImportPreview, Transaction } from '../types'
import { isImage } from '../ocr/recognize'
import { ShotPicker } from './ShotPicker'
import { TransactionEditor } from './TransactionForm'
import { ErrorBox, Modal } from './ui'

export interface ImportStart {
  preview: ImportPreview
  files: File[]
  bank: string
  accountIds: (number | null)[]
}

const FORMATS = [
  { id: 'auto', get label() { return t('addSheet.autoDetect') } },
  { id: 'ipko', label: 'PKO BP (iPKO)' },
  { id: 'ing', label: 'ING Bank Śląski' },
  { id: 'credit_agricole', label: 'Credit Agricole' },
  { id: 'revolut', label: 'Revolut' },
]

function ImportPicker({ onStart, onImages }: { onStart: (s: ImportStart) => void; onImages: (files: File[]) => void }) {
  const { accounts } = useData()
  const { accountId: filterAccount } = usePeriod()
  const [accountId, setAccountId] = useState<number | null>(filterAccount ?? null)
  const [bank, setBank] = useState('auto')
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ref = useRef<HTMLInputElement>(null)

  async function handle(files: File[]) {
    if (!files.length) return
    // upuszczone screenshoty obsługuje osobna karta
    if (files.every(isImage)) return onImages(files)
    setBusy(true)
    setError(null)
    try {
      const ids = files.map(() => accountId)
      const preview = await api.importPreview(files, bank, ids)
      onStart({ preview, files, bank, accountIds: ids })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
      if (ref.current) ref.current.value = ''
    }
  }

  return (
    <div className="form">
      <div
        className={`dropzone ${drag ? 'drag' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setDrag(true)
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e: DragEvent) => {
          e.preventDefault()
          setDrag(false)
          handle(Array.from(e.dataTransfer.files))
        }}
        onClick={() => ref.current?.click()}
        role="button"
        tabIndex={0}
      >
        <div className="dropzone-icon">⇪</div>
        <strong>{busy ? t('addSheet.analyzing') : t('addSheet.pickCsv')}</strong>
        <div className="small muted" style={{ marginTop: 4 }}>
          {t('addSheet.dragHint')}
        </div>
        <div className="bank-logos">
          {['ipko', 'ing', 'credit_agricole', 'revolut'].map((b) => (
            <span key={b} className="badge">
              {BANK_LABEL[b]}
            </span>
          ))}
        </div>
        <input ref={ref} type="file" accept=".csv,.txt,text/csv" multiple hidden onChange={(e) => handle(Array.from(e.target.files ?? []))} />
      </div>
      <div className="grid-2">
        <label>
          {t('addSheet.whichAccount')}
          <AccountSelect value={accountId} onChange={setAccountId} emptyLabel={accounts.length ? t('addSheet.detectOrNone') : t('addSheet.noneCanAdd')} />
        </label>
        <label>
          {t('addSheet.fileFormat')}
          <select value={bank} onChange={(e) => setBank(e.target.value)}>
            {FORMATS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="small muted">{t('addSheet.accountNote')}</p>
      <p className="small muted">{t('addSheet.nothingSaved')}</p>
      <ErrorBox error={error} />
    </div>
  )
}

export function AddSheet({
  mode: initialMode,
  initial,
  onClose,
  onImport,
}: {
  mode: AddMode
  initial?: Partial<Transaction>
  onClose: () => void
  onImport: (s: ImportStart) => void
}) {
  const [mode, setMode] = useState<AddMode>(initialMode)
  const [images, setImages] = useState<File[]>([])
  return (
    <Modal title={t('addSheet.title')} onClose={onClose} guard>
      <div className="segmented" style={{ marginBottom: 18 }}>
        <button className={`seg ${mode === 'manual' ? 'active' : ''}`} onClick={() => setMode('manual')}>
          {t('addSheet.manual')}
        </button>
        <button className={`seg ${mode === 'import' ? 'active' : ''}`} onClick={() => setMode('import')}>
          {t('addSheet.fromBank')}
        </button>
        <button className={`seg ${mode === 'shot' ? 'active' : ''}`} onClick={() => setMode('shot')}>
          {t('addSheet.screenshot')}
        </button>
      </div>
      {mode === 'manual' && <TransactionEditor initial={initial} onDone={onClose} />}
      {mode === 'import' && (
        <ImportPicker
          onStart={onImport}
          onImages={(files) => {
            setImages(files)
            setMode('shot')
          }}
        />
      )}
      {mode === 'shot' && <ShotPicker initial={images} onStart={onImport} />}
    </Modal>
  )
}
