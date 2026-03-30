import { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'

export function LoginPage() {
  const { t } = useTranslation()
  const { user, signIn, loading } = useAuth()
  const location = useLocation()
  const from = (location.state as { from?: { pathname: string } })?.from?.pathname ?? '/'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  if (loading) {
    return (
      <div className="center-state">
        <p className="muted">{t('common.loading')}</p>
      </div>
    )
  }

  if (user) {
    return <Navigate to={from} replace />
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setPending(true)
    const { error: err } = await signIn(email.trim(), password)
    setPending(false)
    if (err) setError(err.message)
  }

  return (
    <div className="auth-panel narrow">
      <h1 className="h1">{t('login.title')}</h1>
      <p className="lede muted">{t('login.lede')}</p>
      <form className="form-stack" onSubmit={handleSubmit}>
        <label className="label">
          {t('login.email')}
          <input
            className="input"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>
        <label className="label">
          {t('login.password')}
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
        <button type="submit" className="btn primary full" disabled={pending}>
          {pending ? t('login.signingIn') : t('login.signIn')}
        </button>
      </form>
      <p className="auth-alt">
        {t('login.newHere')} <Link to="/register">{t('login.createAccount')}</Link>
      </p>
    </div>
  )
}
