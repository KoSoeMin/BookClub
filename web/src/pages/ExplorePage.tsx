import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import type { SessionRow } from '../types'

const PAGE_SIZE = 25

export function ExplorePage() {
  const { t, i18n } = useTranslation()
  const [sessions, setSessions] = useState<SessionRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    const { data, error: err } = await supabase
      .from('sessions')
      .select('id, created_by, title, author, created_at')
      .order('created_at', { ascending: false })
      .limit(PAGE_SIZE + 1)

    if (err) {
      setError(err.message)
      setSessions([])
      setHasMore(false)
    } else {
      const rows = (data ?? []) as SessionRow[]
      const more = rows.length > PAGE_SIZE
      setSessions(more ? rows.slice(0, PAGE_SIZE) : rows)
      setHasMore(more)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const dateLocale = i18n.language.startsWith('my') ? 'my-MM' : undefined

  return (
    <div className="page">
      <section className="hero-block">
        <h1 className="h1">{t('explore.title')}</h1>
        <p className="lede muted">{t('explore.lede')}</p>
      </section>

      {loading ? (
        <p className="muted">{t('explore.loading')}</p>
      ) : error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : sessions.length === 0 ? (
        <p className="muted">{t('explore.noSessions')}</p>
      ) : (
        <>
          <ul className="session-grid">
            {sessions.map((s) => (
              <li key={s.id}>
                <Link to={`/sessions/${s.id}`} className="session-card">
                  <span className="session-card-title">{s.title}</span>
                  <span className="session-card-author">{s.author}</span>
                  <span className="session-card-meta">
                    {new Date(s.created_at).toLocaleDateString(dateLocale)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {hasMore ? (
            <p className="small muted" style={{ marginTop: '1rem' }}>
              {t('explore.hasMore', { count: PAGE_SIZE })}
            </p>
          ) : null}
        </>
      )}
    </div>
  )
}
