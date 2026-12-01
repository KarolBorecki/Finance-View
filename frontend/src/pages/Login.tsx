import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { BrandMark } from '../components/Layout'
import { ErrorBox } from '../components/ui'
import { useAuth } from '../context'
import { enableLocal } from '../mode'

export function LoginPage() {
  const { login, register } = useAuth()
  const { t } = useTranslation()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (mode === 'register' && password !== repeat) return setError(t('login.passwordsDiffer'))
    setBusy(true)
    try {
      if (mode === 'login') await login(username, password)
      else await register(username, password)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={submit}>
        <div className="login-brand">
          <BrandMark size={48} />
          <h1>{mode === 'login' ? 'Finance View' : t('login.newAccount')}</h1>
        </div>
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder={t('login.username')}
          aria-label={t('login.username')}
          autoComplete="username"
          autoCapitalize="none"
          autoFocus
          required
        />
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={t('login.password')}
          aria-label={t('login.password')}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          minLength={mode === 'register' ? 6 : undefined}
          required
        />
        {mode === 'register' && (
          <input
            type="password"
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
            placeholder={t('login.repeatPassword')}
            aria-label={t('login.repeatPassword')}
            autoComplete="new-password"
            required
          />
        )}
        <ErrorBox error={error} />
        <button className="btn btn-primary btn-lg btn-block" disabled={busy}>
          {busy ? t('common.wait') : mode === 'login' ? t('login.signIn') : t('login.createAccount')}
        </button>
        <div className="login-switch">
          {mode === 'login' ? t('login.noAccount') : t('login.haveAccount')}
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login')
              setError(null)
            }}
          >
            {mode === 'login' ? t('login.register') : t('login.signIn')}
          </button>
        </div>
        <div className="login-switch">
          <button
            type="button"
            onClick={async () => {
              await enableLocal()
              window.location.reload()
            }}
          >
            {t('login.useLocal')}
          </button>
        </div>
      </form>
    </div>
  )
}
