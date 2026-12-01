import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { AddProvider, useAuth, useData, useToast, type AddMode } from '../context'
import { useSettings } from '../settings'
import type { Transaction } from '../types'
import { AddSheet, type ImportStart } from './AddSheet'
import { ImportReview } from './ImportReview'
import { useProposals } from './RuleProposals'
import { Avatar } from './avatars'
import { scrollTopIfActive, useAutoHideNav, usePrivacyReveal, usePullToRefresh, useScrollFades, useShowToTop } from './mobile'

export function BrandMark({ size = 28 }: { size?: number }) {
  // ta sama grafika co ikona aplikacji (public/icon.svg): złota moneta z rosnącym wykresem
  return (
    <span className="brand-mark" aria-hidden>
      <svg viewBox="0 0 32 32" width={size} height={size}>
        <defs>
          <linearGradient id="bm-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#4338ca" />
            <stop offset="0.55" stopColor="#7c3aed" />
            <stop offset="1" stopColor="#c026d3" />
          </linearGradient>
          <linearGradient id="bm-coin" x1="0.2" y1="0" x2="0.8" y2="1">
            <stop offset="0" stopColor="#fff1b8" />
            <stop offset="0.45" stopColor="#fcd34d" />
            <stop offset="1" stopColor="#f59e0b" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="9" fill="url(#bm-bg)" />
        <circle cx="16" cy="16.8" r="11" fill="#c2700a" />
        <circle cx="16" cy="16" r="11" fill="url(#bm-coin)" />
        <path d="M10 20 L14 16 L17 18.5 L21.5 13.5" fill="none" stroke="#3b0764" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M18.6 12.6 L22.6 12.2 L22.2 16.2 Z" fill="#3b0764" stroke="#3b0764" strokeWidth="1" strokeLinejoin="round" />
      </svg>
    </span>
  )
}

const NAV: { to: string; label: 'nav.dashboard' | 'nav.stats' | 'nav.settings'; icon: string; end?: boolean }[] = [
  { to: '/', label: 'nav.dashboard', icon: '◧', end: true },
  { to: '/statystyki', label: 'nav.stats', icon: '▥' },
  { to: '/ustawienia', label: 'nav.settings', icon: '⚙' },
]

function UserMenu() {
  const { user, logout, local } = useAuth()
  const { resolvedTheme, update, settings } = useSettings()
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  return (
    <div className="menu" ref={ref}>
      <button className={`avatar ${user?.avatar ? 'avatar-pic' : ''}`} onClick={() => setOpen((o) => !o)} aria-label={t('nav.userMenu')}>
        {user?.avatar ? <Avatar id={user.avatar} name={user.name} size={36} /> : user?.name.slice(0, 1).toUpperCase()}
      </button>
      {open && (
        <div className="menu-pop">
          <NavLink className="menu-head menu-head-link" to="/ustawienia?s=konto" onClick={() => setOpen(false)}>
            <Avatar id={user?.avatar} name={user?.name} size={36} />
            <span style={{ minWidth: 0 }}>
              <span className="strong truncate" style={{ display: 'block' }}>
                {user?.name}
              </span>
              <span className="small muted">{local ? t('nav.localData') : `@${user?.username}`}</span>
            </span>
          </NavLink>
          <NavLink className="menu-item" to="/ustawienia?s=konto" onClick={() => setOpen(false)}>
            ☺ {t('nav.account')}
          </NavLink>
          <button className="menu-item" onClick={() => update({ theme: resolvedTheme === 'dark' ? 'light' : 'dark' })}>
            {resolvedTheme === 'dark' ? `☀ ${t('nav.themeLight')}` : `☾ ${t('nav.themeDark')}`}
          </button>
          <button className="menu-item" onClick={() => (update({ privacy: !settings.privacy }), setOpen(false))}>
            {settings.privacy ? `👁 ${t('nav.showAmounts')}` : `◌ ${t('nav.hideAmounts')}`}
          </button>
          <NavLink className="menu-item" to="/ustawienia?s=wyglad" onClick={() => setOpen(false)}>
            ✦ {t('nav.appearance')}
          </NavLink>
          {local ? (
            <NavLink className="menu-item" to="/ustawienia?s=dane" onClick={() => setOpen(false)}>
              ⛁ {t('nav.dataBackup')}
            </NavLink>
          ) : (
            <button className="menu-item" onClick={logout}>
              ⎋ {t('nav.logout')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export function Layout() {
  const { bump, refresh } = useData()
  const { settings } = useSettings()
  const navHidden = useAutoHideNav(settings.autoHideNav)
  const pull = usePullToRefresh(async () => {
    await refresh()
    bump()
  })
  const toTop = useShowToTop()
  useScrollFades()
  usePrivacyReveal(settings.privacy)
  const toast = useToast()
  const proposals = useProposals()
  const location = useLocation()
  const { t } = useTranslation()
  const [add, setAdd] = useState<{ mode: AddMode; initial?: Partial<Transaction> } | null>(null)
  const [review, setReview] = useState<ImportStart | null>(null)
  const addCtx = useMemo(() => ({ open: (o?: { mode?: AddMode; initial?: Partial<Transaction> }) => setAdd({ mode: o?.mode ?? 'manual', initial: o?.initial }) }), [])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])

  return (
    <AddProvider value={addCtx}>
      <header className="topbar">
        <NavLink to="/" className="brand">
          <BrandMark />
          <span>Finance View</span>
        </NavLink>
        <nav className="topnav">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => (isActive ? 'active' : '')}>
              {t(n.label)}
            </NavLink>
          ))}
        </nav>
        <span className="spacer" />
        <button className="btn btn-primary hide-mobile" onClick={() => addCtx.open()}>
          {t('nav.add')}
        </button>
        <UserMenu />
      </header>

      <main className="content">
        <Outlet />
      </main>

      {pull.state !== 'idle' && (
        <div className={`ptr ${pull.state}`} style={{ ['--ptr-y' as string]: `${pull.y - 40}px` }} aria-live="polite">
          <span className="ptr-ico">{pull.state === 'busy' ? '⟳' : '↓'}</span>
          {t(pull.state === 'busy' ? 'ptr.refreshing' : pull.state === 'ready' ? 'ptr.release' : 'ptr.pull')}
        </div>
      )}

      <nav className={`bottomnav ${navHidden ? 'nav-hidden' : ''}`} aria-label={t('nav.navigation')}>
        <NavLink to="/" end className={({ isActive }) => (isActive ? 'active' : '')} onClick={() => scrollTopIfActive(location.pathname === '/')} aria-label={t('nav.dashboard')}>
          <span className="nav-ico">◧</span>
          <span className="nav-label">{t('nav.dashboard')}</span>
        </NavLink>
        <NavLink
          to="/statystyki"
          className={({ isActive }) => (isActive ? 'active' : '')}
          onClick={() => scrollTopIfActive(location.pathname === '/statystyki')}
          aria-label={t('nav.stats')}
        >
          <span className="nav-ico">▥</span>
          <span className="nav-label">{t('nav.stats')}</span>
        </NavLink>
        <button className="fab" onClick={() => addCtx.open()} aria-label={t('nav.addAria')}>
          +
        </button>
        <button className="nav-plain" onClick={() => addCtx.open({ mode: 'import' })} aria-label={t('nav.import')}>
          <span className="nav-ico">⇪</span>
          <span className="nav-label">{t('nav.import')}</span>
        </button>
        <NavLink
          to="/ustawienia"
          className={({ isActive }) => (isActive ? 'active' : '')}
          onClick={() => scrollTopIfActive(location.pathname === '/ustawienia')}
          aria-label={t('nav.settings')}
        >
          <span className="nav-ico">⚙</span>
          <span className="nav-label">{t('nav.settings')}</span>
        </NavLink>
      </nav>
      {toTop && (
        <button className="to-top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label={t('nav.toTop')}>
          ↑
        </button>
      )}

      {add && (
        <AddSheet
          mode={add.mode}
          initial={add.initial}
          onClose={() => setAdd(null)}
          onImport={(s) => {
            setAdd(null)
            setReview(s)
          }}
        />
      )}
      {review && (
        <ImportReview
          files={review.files}
          bank={review.bank}
          initial={review.preview}
          accountIds={review.accountIds}
          onClose={() => setReview(null)}
          onDone={(r) => {
            setReview(null)
            bump()
            toast(
              `${t('nav.imported', { count: r.imported_count })}${r.skipped_count ? t('nav.importSkipped', { count: r.skipped_count }) : ''}${
                r.learned_rules ? t('nav.importLearned', { count: r.learned_rules }) : ''
              }${r.created_accounts?.length ? t('nav.importNewAccounts', { names: r.created_accounts.join(', ') }) : ''}.`,
            )
            // nowe reguły pasują do starszych transakcji bez kategorii — zapytaj, czy je uzupełnić
            if (r.proposals?.length) proposals.show(r.proposals)
          }}
        />
      )}
    </AddProvider>
  )
}
