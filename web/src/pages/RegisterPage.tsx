import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'

export function RegisterPage() {
  const { t } = useTranslation()
  const { user, signUp, loading } = useAuth()
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  if (loading) {
    return (
      <div className="center-state">
        <p className="muted">{t('common.loading')}</p>
      </div>
    )
  }

  if (user) {
    return <Navigate to="/" replace />
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setNotice(null)
    setPending(true)
    const { error: err } = await signUp(email.trim(), password, displayName.trim())
    setPending(false)
    if (err) {
      setError(err.message)
      return
    }
    setNotice(t('register.emailConfirmNotice'))
  }

  return (
    <div className="auth-panel narrow">
      <h1 className="h1">{t('register.title')}</h1>
      <p className="lede muted">{t('register.lede')}</p>
      <form className="form-stack" onSubmit={handleSubmit}>
        <label className="label">
          {t('register.displayName')}
          <input
            className="input"
            type="text"
            autoComplete="nickname"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            required
            minLength={2}
          />
        </label>
        <label className="label">
          {t('register.email')}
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
          {t('register.password')}
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
          />
        </label>
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p className="form-notice" role="status">
            {notice}
          </p>
        ) : null}
        <button type="submit" className="btn primary full" disabled={pending}>
          {pending ? t('register.creating') : t('register.createAccount')}
        </button>
      </form>
      <p className="auth-alt">
        {t('register.alreadyHave')} <Link to="/login">{t('register.signIn')}</Link>
      </p>
    </div>
  )
}
