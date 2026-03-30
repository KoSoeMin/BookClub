import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'

export function CreateSessionPage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [chapterInputs, setChapterInputs] = useState<string[]>(['', ''])
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  function addChapter() {
    setChapterInputs((c) => [...c, ''])
  }

  function updateChapter(i: number, value: string) {
    setChapterInputs((c) => c.map((v, j) => (j === i ? value : v)))
  }

  function removeChapter(i: number) {
    setChapterInputs((c) => (c.length <= 1 ? c : c.filter((_, j) => j !== i)))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!user?.id) return

    const chapters = chapterInputs
      .map((c) => c.trim())
      .filter((c) => c.length > 0)

    if (chapters.length === 0) {
      setError(t('create.atLeastOneChapter'))
      return
    }

    setError(null)
    setPending(true)

    const { data: sessionRow, error: sErr } = await supabase
      .from('sessions')
      .insert({
        title: title.trim(),
        author: author.trim(),
        created_by: user.id,
      })
      .select('id')
      .single()

    if (sErr || !sessionRow) {
      setPending(false)
      setError(sErr?.message ?? t('create.couldNotCreate'))
      return
    }

    const sessionId = sessionRow.id as string
    const chapterRows = chapters.map((label, idx) => ({
      session_id: sessionId,
      position: idx + 1,
      label,
    }))

    const { error: cErr } = await supabase.from('session_chapters').insert(chapterRows)

    setPending(false)
    if (cErr) {
      setError(cErr.message)
      return
    }

    navigate(`/sessions/${sessionId}`)
  }

  return (
    <div className="page narrow-page">
      <h1 className="h1">{t('create.title')}</h1>
      <p className="lede muted">{t('create.lede')}</p>

      <form className="form-stack session-form" onSubmit={handleSubmit}>
        <label className="label">
          {t('create.bookTitle')}
          <input
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            placeholder={t('create.bookTitlePlaceholder')}
          />
        </label>
        <label className="label">
          {t('create.author')}
          <input
            className="input"
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            required
            placeholder={t('create.authorPlaceholder')}
          />
        </label>

        <fieldset className="chapter-fieldset">
          <legend className="legend">{t('create.chaptersLegend')}</legend>
          <p className="small muted">{t('create.chaptersHint')}</p>
          <ol className="chapter-list">
            {chapterInputs.map((val, i) => (
              <li key={i} className="chapter-row">
                <span className="chapter-num">{i + 1}</span>
                <input
                  className="input"
                  value={val}
                  onChange={(e) => updateChapter(i, e.target.value)}
                  placeholder={t('create.chapterPlaceholder', { n: i + 1 })}
                  aria-label={t('create.chapterLabelAria', { n: i + 1 })}
                />
                <button
                  type="button"
                  className="btn ghost sm icon-only"
                  onClick={() => removeChapter(i)}
                  disabled={chapterInputs.length <= 1}
                  aria-label={t('create.removeChapterAria')}
                >
                  ×
                </button>
              </li>
            ))}
          </ol>
          <button type="button" className="btn secondary sm" onClick={addChapter}>
            {t('create.addChapterRow')}
          </button>
        </fieldset>

        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="form-actions">
          <button type="submit" className="btn primary" disabled={pending}>
            {pending ? t('create.creating') : t('create.createSession')}
          </button>
        </div>
      </form>
    </div>
  )
}
