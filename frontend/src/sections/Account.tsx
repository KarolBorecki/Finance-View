import { useState, type FormEvent } from 'react'
import { NavLink } from 'react-router-dom'
import { api } from '../api'
import { Avatar, AVATARS } from '../components/avatars'
import { ErrorBox } from '../components/ui'
import { useAuth, useToast } from '../context'
import { t } from '../i18n'

/** Ustawienia → Konto: nazwa, nazwa użytkownika (login), obrazek profilowy i wylogowanie. */
export function AccountSection() {
  const { user, local, logout, updateUser } = useAuth()
  const toast = useToast()
  const [name, setName] = useState(user?.name ?? '')
  const [username, setUsername] = useState(user?.username ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  if (!user) return null
  const changed = name.trim() !== user.name || (!local && username.trim().toLowerCase() !== user.username)

  async function save(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!name.trim()) return setError(t('profile.nameRequired'))
    setBusy(true)
    try {
      const body: { name?: string; username?: string } = { name: name.trim() }
      if (!local && username.trim().toLowerCase() !== user!.username) body.username = username.trim()
      const u = await api.updateMe(body)
      updateUser(u)
      setUsername(u.username)
      toast(body.username ? t('profile.savedUsername') : t('profile.saved'))
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function pick(avatar: string) {
    try {
      updateUser(await api.updateMe({ avatar }))
    } catch (err) {
      toast((err as Error).message)
    }
  }

  return (
    <>
      <div className="card">
        <div className="account-hero">
          <Avatar id={user.avatar} name={name || user.name} size={72} />
          <div style={{ minWidth: 0 }}>
            <div className="account-name truncate">{name.trim() || user.name}</div>
            <div className="small muted">{local ? t('profile.localMode') : `@${user.username}`}</div>
          </div>
        </div>
        <form className="form" onSubmit={save}>
          <label>
            {t('profile.name')}
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} placeholder={t('profile.namePlaceholder')} autoComplete="name" />
            <span className="field-hint">{t('profile.nameHint')}</span>
          </label>
          {!local && (
            <label>
              {t('profile.username')}
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                maxLength={64}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="username"
              />
              <span className="field-hint">{t('profile.usernameHint')}</span>
            </label>
          )}
          <ErrorBox error={error} />
          <div className="form-actions">
            <span className="spacer" />
            <button className="btn btn-primary" disabled={busy || !changed}>
              {busy ? t('common.saving') : t('common.save')}
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="card-head">
          <div>
            <h3>{t('profile.avatar')}</h3>
            <div className="sub">{t('profile.avatarHint')}</div>
          </div>
        </div>
        <div className="avatar-grid" role="radiogroup" aria-label={t('profile.avatar')}>
          <button
            type="button"
            role="radio"
            aria-checked={!user.avatar}
            className={`avatar-opt ${!user.avatar ? 'active' : ''}`}
            onClick={() => void pick('')}
            title={t('profile.noAvatarTitle')}
          >
            <Avatar name={user.name} size={56} />
            <span className="tiny">{t('profile.initial')}</span>
          </button>
          {AVATARS.map((a) => (
            <button
              type="button"
              role="radio"
              aria-checked={user.avatar === a.id}
              key={a.id}
              className={`avatar-opt ${user.avatar === a.id ? 'active' : ''}`}
              onClick={() => void pick(a.id)}
            >
              <Avatar id={a.id} size={56} />
              <span className="tiny">{a.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="card">
        {local ? (
          <div className="toggle-row">
            <div>
              <div className="strong">{t('profile.noLogin')}</div>
              <div className="small muted">{t('profile.noLoginHint')}</div>
            </div>
            <NavLink className="btn btn-ghost btn-sm" to="/ustawienia?s=dane">
              {t('profile.dataBackup')}
            </NavLink>
          </div>
        ) : (
          <div className="toggle-row">
            <div>
              <div className="strong">{t('profile.logoutTitle')}</div>
              <div className="small muted">{t('profile.loggedAs', { username: user.username })}</div>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={logout}>
              {t('profile.logout')}
            </button>
          </div>
        )}
      </div>
    </>
  )
}
