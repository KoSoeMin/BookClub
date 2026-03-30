import { Link, NavLink, Outlet } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { LanguageSwitcher } from './LanguageSwitcher'

export function Layout() {
  const { t } = useTranslation()
  const { profile, signOut, user } = useAuth()

  return (
    <div className="shell">
      <header className="top">
        <Link to="/" className="brand">
          <span className="brand-mark" aria-hidden="true" />
          <span className="brand-text">{t('layout.brand')}</span>
        </Link>
        <nav className="nav" aria-label="Main">
          <LanguageSwitcher />
          {user ? (
            <>
              <NavLink to="/" end className="nav-link">
                {t('layout.navMySessions')}
              </NavLink>
              <NavLink to="/explore" className="nav-link">
                {t('layout.navExplore')}
              </NavLink>
              <NavLink to="/sessions/new" className="nav-link">
                {t('layout.navNewRead')}
              </NavLink>
              <NavLink to="/settings" className="nav-link">
                {t('layout.navProfile')}
              </NavLink>
              <span className="nav-user" title={user.email ?? ''}>
                {profile?.display_name ?? t('common.reader')}
              </span>
              <button type="button" className="btn ghost sm" onClick={() => void signOut()}>
                {t('layout.signOut')}
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login" className="nav-link">
                {t('layout.signIn')}
              </NavLink>
              <NavLink to="/register" className="nav-link chip-link">
                {t('layout.join')}
              </NavLink>
            </>
          )}
        </nav>
      </header>
      <main className="main">
        <Outlet />
      </main>
      <footer className="foot">
        <span>{t('layout.footer')}</span>
      </footer>
    </div>
  )
}
