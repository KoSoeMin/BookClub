import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import type { SessionRow } from '../types'

type Row = {
  joined_at: string
  sessions: SessionRow | null
}

export function HomePage() {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const [rows, setRows] = useState<Row[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    if (!user?.id) return
    setLoading(true)
    setLoadError(null)
    const { data, error } = await supabase
      .from('session_members')
      .select('joined_at, sessions(id, created_by, title, author, created_at)')
      .eq('user_id', user.id)
      .order('joined_at', { ascending: false })

    if (error) {
      setLoadError(error.message)
      setRows([])
    } else {
      const raw = (data ?? []) as {
        joined_at: string
        sessions: SessionRow | SessionRow[] | null
      }[]
      setRows(
        raw.map((row) => ({
          joined_at: row.joined_at,
          sessions: Array.isArray(row.sessions) ? row.sessions[0] ?? null : row.sessions,
        })),
      )
    }
    setLoading(false)
  }, [user?.id])

  useEffect(() => {
    void load()
  }, [load])

  if (!user) return null

  const dateLocale = i18n.language.startsWith('my') ? 'my-MM' : undefined

  return (
    <div className="page">
      <section className="hero-block">
        <h1 className="h1">{t('home.title')}</h1>
        <p className="lede">
          {t('home.ledeBeforeRecent')}{' '}
          <Link to="/explore" className="inline-link">
            {t('home.ledeRecent')}
          </Link>
          {t('home.ledeMiddle')}{' '}
          <Link to="/sessions/new" className="inline-link">
            {t('home.ledeNewBook')}
          </Link>
          {t('home.ledeAfter')}
        </p>
      </section>

      {loading ? (
        <p className="muted">{t('home.loadingSessions')}</p>
      ) : loadError ? (
        <p className="form-error" role="alert">
          {loadError}
        </p>
      ) : rows.length === 0 ? (
        <div className="empty-card">
          <p>{t('home.noSessions')}</p>
          <Link to="/sessions/new" className="btn primary">
            {t('home.createFirst')}
          </Link>
        </div>
      ) : (
        <ul className="session-grid">
          {rows.map((r) => {
            const s = r.sessions
            if (!s) return null
            return (
              <li key={s.id}>
                <Link to={`/sessions/${s.id}`} className="session-card">
                  <span className="session-card-title">{s.title}</span>
                  <span className="session-card-author">{s.author}</span>
                  <span className="session-card-meta">
                    {t('home.joinedPrefix')} {new Date(r.joined_at).toLocaleDateString(dateLocale)}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
