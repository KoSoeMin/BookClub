import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import type {
  MessageReactionRow,
  MessageRow,
  ReadingProgressRow,
  SessionChapter,
  SessionRow,
} from '../types'

const REACTION_PICKS = ['👍', '❤️', '📚', '✨', '🤔', '😊', '🎉', '💭']
const MESSAGE_PAGE = 40

type RosterMember = {
  user_id: string
  joined_at: string
  display_name: string
  avatar_url: string | null
  /** -1 when the viewer is not a member (progress hidden by RLS). */
  chapters_completed: number
}

export function SessionPage() {
  const { t, i18n: i18nLocale } = useTranslation()
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user } = useAuth()

  const reactionTooltip = useCallback(
    (
      emoji: string,
      rows: MessageReactionRow[] | undefined,
      names: Record<string, string>,
    ): string => {
      const reader = t('common.reader')
      const users =
        rows?.filter((r) => r.emoji === emoji).map((r) => names[r.user_id] ?? reader) ?? []
      if (users.length === 0) return t('session.reactionTooltipEmpty', { emoji })
      const shown = users.slice(0, 12)
      const extra = users.length - shown.length
      const suffix = extra > 0 ? t('session.reactionTooltipMore', { count: extra }) : ''
      return `${emoji} · ${shown.join(', ')}${suffix}`
    },
    [t],
  )
  const [session, setSession] = useState<SessionRow | null>(null)
  const [chapters, setChapters] = useState<SessionChapter[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [membership, setMembership] = useState<{ joined_at: string } | null>(null)
  const [joining, setJoining] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  const [progress, setProgress] = useState<ReadingProgressRow | null>(null)
  const [roster, setRoster] = useState<RosterMember[]>([])
  const [messages, setMessages] = useState<MessageRow[]>([])
  const [nameByUser, setNameByUser] = useState<Record<string, string>>({})
  const [reactionsByMessage, setReactionsByMessage] = useState<
    Record<string, MessageReactionRow[]>
  >({})
  const [messageBody, setMessageBody] = useState('')
  const [sending, setSending] = useState(false)
  const [hasOlderMessages, setHasOlderMessages] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)

  const progressDebounce = useRef<ReturnType<typeof setTimeout> | null>(null)
  const messageIdsRef = useRef<Set<string>>(new Set())
  const messagesRef = useRef<MessageRow[]>([])

  const totalChapters = chapters.length
  const chaptersCompleted = progress?.chapters_completed ?? 0

  useEffect(() => {
    messagesRef.current = messages
  }, [messages])

  const mergeProfiles = useCallback(async (userIds: string[]) => {
    const unique = [...new Set(userIds)].filter(Boolean)
    if (unique.length === 0) return
    const { data } = await supabase
      .from('profiles')
      .select('id, display_name')
      .in('id', unique)
    setNameByUser((prev) => {
      const next = { ...prev }
      ;(data ?? []).forEach((p: { id: string; display_name: string }) => {
        next[p.id] = p.display_name
      })
      return next
    })
  }, [])

  const loadRoster = useCallback(async (withProgress: boolean) => {
    if (!id) return
    const { data: mem, error: e1 } = await supabase
      .from('session_members')
      .select('user_id, joined_at')
      .eq('session_id', id)
      .order('joined_at', { ascending: true })

    if (e1 || !mem?.length) {
      setRoster([])
      return
    }

    const userIds = mem.map((m) => m.user_id as string)
    const { data: profs } = await supabase
      .from('profiles')
      .select('id, display_name, avatar_url')
      .in('id', userIds)

    let progMap = new Map<string, number>()
    if (withProgress) {
      const { data: progRows } = await supabase
        .from('reading_progress')
        .select('user_id, chapters_completed')
        .eq('session_id', id)
      progMap = new Map(
        (progRows ?? []).map((r: { user_id: string; chapters_completed: number }) => [
          r.user_id,
          r.chapters_completed,
        ]),
      )
    }

    const profMap = new Map(
      (profs ?? []).map((p: { id: string; display_name: string; avatar_url: string | null }) => [
        p.id,
        p,
      ]),
    )

    const rows: RosterMember[] = mem.map((row) => {
      const uid = row.user_id as string
      const p = profMap.get(uid)
      return {
        user_id: uid,
        joined_at: row.joined_at as string,
        display_name: p?.display_name ?? t('common.reader'),
        avatar_url: p?.avatar_url ?? null,
        chapters_completed: withProgress ? (progMap.get(uid) ?? 0) : -1,
      }
    })
    setRoster(rows)
    setNameByUser((prev) => {
      const n = { ...prev }
      rows.forEach((r) => {
        n[r.user_id] = r.display_name
      })
      return n
    })
  }, [id, t])

  const applyReactions = useCallback(
    (msgs: MessageRow[], reacts: MessageReactionRow[] | null) => {
      const ids = msgs.map((m) => m.id)
      const byMsg: Record<string, MessageReactionRow[]> = {}
      ids.forEach((mid) => {
        byMsg[mid] = []
      })
      ;(reacts ?? []).forEach((r) => {
        if (!byMsg[r.message_id]) byMsg[r.message_id] = []
        byMsg[r.message_id].push(r)
      })
      setReactionsByMessage(byMsg)
      messageIdsRef.current = new Set(ids)
    },
    [],
  )

  const loadNewestMessagePage = useCallback(async () => {
    if (!id || !user?.id) return
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .eq('session_id', id)
      .order('created_at', { ascending: false })
      .limit(MESSAGE_PAGE + 1)

    if (error || data === null) {
      setMessages([])
      messagesRef.current = []
      setReactionsByMessage({})
      setHasOlderMessages(false)
      return
    }

    const rows = data as MessageRow[]
    const more = rows.length > MESSAGE_PAGE
    const page = more ? rows.slice(0, MESSAGE_PAGE) : rows
    const asc = [...page].reverse()

    const { data: reacts } = await supabase
      .from('message_reactions')
      .select('*')
      .in(
        'message_id',
        asc.map((m) => m.id),
      )

    const authorIds = [...new Set(asc.map((m) => m.user_id))]
    const reactorIds = [...new Set((reacts ?? []).map((r: MessageReactionRow) => r.user_id))]
    await mergeProfiles([...authorIds, ...reactorIds])

    setMessages(asc)
    messagesRef.current = asc
    applyReactions(asc, reacts ?? [])
    setHasOlderMessages(more)
  }, [id, user?.id, applyReactions, mergeProfiles])

  const loadOlderMessages = useCallback(async () => {
    if (!id || !user?.id || messages.length === 0 || loadingOlder || !hasOlderMessages) return
    const oldest = messages[0]?.created_at
    if (!oldest) return

    setLoadingOlder(true)
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .eq('session_id', id)
      .lt('created_at', oldest)
      .order('created_at', { ascending: false })
      .limit(MESSAGE_PAGE + 1)

    if (error || data === null) {
      setLoadingOlder(false)
      return
    }

    const rows = data as MessageRow[]
    const more = rows.length > MESSAGE_PAGE
    const page = more ? rows.slice(0, MESSAGE_PAGE) : rows
    const ascChunk = [...page].reverse()

    const merged = [...ascChunk, ...messages].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    )

    const { data: reacts } = await supabase
      .from('message_reactions')
      .select('*')
      .in(
        'message_id',
        merged.map((m) => m.id),
      )

    const authorIds = [...new Set(merged.map((m) => m.user_id))]
    const reactorIds = [...new Set((reacts ?? []).map((r: MessageReactionRow) => r.user_id))]
    await mergeProfiles([...authorIds, ...reactorIds])

    setMessages(merged)
    messagesRef.current = merged
    applyReactions(merged, reacts ?? [])
    setHasOlderMessages(more)
    setLoadingOlder(false)
  }, [
    id,
    user?.id,
    messages,
    loadingOlder,
    hasOlderMessages,
    applyReactions,
    mergeProfiles,
  ])

  const reloadMembershipAndProgress = useCallback(async () => {
    if (!id || !user?.id) return
    const { data: mem } = await supabase
      .from('session_members')
      .select('joined_at')
      .eq('session_id', id)
      .eq('user_id', user.id)
      .maybeSingle()

    setMembership(mem as { joined_at: string } | null)

    if (mem) {
      const { data: prog } = await supabase
        .from('reading_progress')
        .select('*')
        .eq('session_id', id)
        .eq('user_id', user.id)
        .maybeSingle()
      setProgress(prog as ReadingProgressRow | null)
    } else {
      setProgress(null)
    }
  }, [id, user?.id])

  const loadSessionBasics = useCallback(async () => {
    if (!id) return
    setLoadError(null)

    const { data: s, error: sErr } = await supabase
      .from('sessions')
      .select('*')
      .eq('id', id)
      .maybeSingle()

    if (sErr || !s) {
      setLoadError(sErr?.message ?? t('session.sessionNotFound'))
      setSession(null)
      setChapters([])
      return
    }

    const sessionRow = s as SessionRow
    setSession(sessionRow)
    void mergeProfiles([sessionRow.created_by])

    const { data: ch, error: cErr } = await supabase
      .from('session_chapters')
      .select('*')
      .eq('session_id', id)
      .order('position', { ascending: true })

    if (cErr) {
      setLoadError(cErr.message)
      setChapters([])
      return
    }
    setChapters((ch ?? []) as SessionChapter[])
  }, [id, mergeProfiles, t])

  useEffect(() => {
    void loadSessionBasics()
  }, [loadSessionBasics])

  useEffect(() => {
    void reloadMembershipAndProgress()
  }, [reloadMembershipAndProgress])

  useEffect(() => {
    if (!id) {
      setRoster([])
      return
    }
    void loadRoster(!!membership)
  }, [membership, id, loadRoster])

  useEffect(() => {
    if (membership) void loadNewestMessagePage()
    else {
      setMessages([])
      messagesRef.current = []
      setReactionsByMessage({})
      setHasOlderMessages(false)
    }
  }, [membership, loadNewestMessagePage])

  useEffect(() => {
    if (!id || !user?.id || !membership) return

    const channel = supabase
      .channel(`session-room:${id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `session_id=eq.${id}`,
        },
        async (payload) => {
          const row = payload.new as MessageRow
          let nextList: MessageRow[] = []
          setMessages((prev) => {
            if (prev.some((m) => m.id === row.id)) {
              nextList = prev
              return prev
            }
            nextList = [...prev, row].sort(
              (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
            )
            return nextList
          })
          messagesRef.current = nextList
          await mergeProfiles([row.user_id])
          const ids = nextList.map((m) => m.id)
          const { data: reacts } = await supabase.from('message_reactions').select('*').in('message_id', ids)
          const reactorIds = [...new Set((reacts ?? []).map((r: MessageReactionRow) => r.user_id))]
          await mergeProfiles(reactorIds)
          applyReactions(nextList, reacts ?? [])
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'message_reactions',
        },
        async (payload) => {
          const row = (payload.new ?? payload.old) as { message_id?: string } | undefined
          const mid = row?.message_id
          if (mid && messageIdsRef.current.has(mid)) {
            const latest = messagesRef.current
            const ids = latest.map((m) => m.id)
            const { data: reacts } = await supabase.from('message_reactions').select('*').in('message_id', ids)
            const reactorIds = [...new Set((reacts ?? []).map((r: MessageReactionRow) => r.user_id))]
            await mergeProfiles(reactorIds)
            applyReactions(latest, reacts ?? [])
          }
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'reading_progress',
          filter: `session_id=eq.${id}`,
        },
        () => {
          void loadRoster(true)
        },
      )

    channel.subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [id, user?.id, membership, mergeProfiles, applyReactions, loadRoster])

  async function handleJoin() {
    if (!id || !user?.id) return
    setJoining(true)
    setLoadError(null)
    const { error } = await supabase.from('session_members').insert({
      session_id: id,
      user_id: user.id,
    })
    setJoining(false)
    if (error) {
      if (error.code === '23505' || error.message.includes('duplicate')) {
        await reloadMembershipAndProgress()
      } else {
        setLoadError(error.message)
      }
      return
    }
    await reloadMembershipAndProgress()
  }

  async function handleLeave() {
    if (!id || !user?.id || !membership) return
    if (!window.confirm(t('session.leaveConfirm'))) return
    setLeaving(true)
    const { error } = await supabase.from('session_members').delete().eq('session_id', id).eq('user_id', user.id)
    setLeaving(false)
    if (error) {
      setLoadError(error.message)
      return
    }
    navigate('/')
  }

  async function copySessionLink() {
    if (!id) return
    const url = `${window.location.origin}/sessions/${id}`
    try {
      await navigator.clipboard.writeText(url)
      setCopyStatus('copied')
      setTimeout(() => setCopyStatus('idle'), 2000)
    } catch {
      setCopyStatus('failed')
      setTimeout(() => setCopyStatus('idle'), 2000)
    }
  }

  function scheduleProgressSave(next: number) {
    if (!id || !user?.id || !membership) return
    if (progressDebounce.current) clearTimeout(progressDebounce.current)
    progressDebounce.current = setTimeout(async () => {
      const capped = Math.max(0, Math.min(next, totalChapters))
      const { error } = await supabase.from('reading_progress').upsert(
        {
          session_id: id,
          user_id: user.id,
          chapters_completed: capped,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'session_id,user_id' },
      )
      if (error) console.error(error)
      else setProgress((p) => (p ? { ...p, chapters_completed: capped } : p))
      void loadRoster(true)
    }, 320)
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault()
    if (!id || !user?.id || !membership || !messageBody.trim()) return
    setSending(true)
    const { error } = await supabase.from('messages').insert({
      session_id: id,
      user_id: user.id,
      body: messageBody.trim(),
    })
    setSending(false)
    if (error) {
      setLoadError(error.message)
      return
    }
    setMessageBody('')
    void loadNewestMessagePage()
    void loadRoster(true)
  }

  async function handleDeleteMessage(messageId: string) {
    if (!user?.id) return
    if (!window.confirm(t('session.deleteMessageConfirm'))) return
    const { error } = await supabase.from('messages').delete().eq('id', messageId).eq('user_id', user.id)
    if (error) {
      setLoadError(error.message)
      return
    }
    const next = messagesRef.current.filter((m) => m.id !== messageId)
    messagesRef.current = next
    setMessages(next)
    messageIdsRef.current = new Set(next.map((m) => m.id))
    const { data: reacts } = await supabase.from('message_reactions').select('*').in('message_id', next.map((m) => m.id))
    applyReactions(next, reacts ?? [])
  }

  async function toggleReaction(messageId: string, emoji: string) {
    if (!user?.id || !membership) return
    const existing = reactionsByMessage[messageId]?.find(
      (r) => r.user_id === user.id && r.emoji === emoji,
    )
    if (existing) {
      const { error } = await supabase
        .from('message_reactions')
        .delete()
        .eq('message_id', messageId)
        .eq('user_id', user.id)
        .eq('emoji', emoji)
      if (error) console.error(error)
    } else {
      const { error } = await supabase.from('message_reactions').insert({
        message_id: messageId,
        user_id: user.id,
        emoji,
      })
      if (error) console.error(error)
    }
    const latest = messagesRef.current
    const ids = latest.map((m) => m.id)
    const { data: reacts } = await supabase.from('message_reactions').select('*').in('message_id', ids)
    const reactorIds = [...new Set((reacts ?? []).map((r: MessageReactionRow) => r.user_id))]
    await mergeProfiles(reactorIds)
    applyReactions(latest, reacts ?? [])
  }

  if (!user) {
    return (
      <div className="center-state">
        <p>
          <Link to="/login" className="inline-link">
            {t('session.signInPrompt')}
          </Link>{' '}
          {t('session.signInToView')}
        </p>
      </div>
    )
  }

  if (loadError && !session) {
    return (
      <div className="page">
        <p className="form-error" role="alert">
          {loadError}
        </p>
        <Link to="/" className="inline-link">
          {t('session.backToSessions')}
        </Link>
      </div>
    )
  }

  if (!session) {
    return (
      <div className="center-state">
        <p className="muted">{t('session.loadingSession')}</p>
      </div>
    )
  }

  const progressPct =
    totalChapters > 0 ? Math.round((Math.min(chaptersCompleted, totalChapters) / totalChapters) * 100) : 0

  const dateTimeLocale = i18nLocale.language.startsWith('my') ? 'my-MM' : undefined

  const copyLinkLabel =
    copyStatus === 'copied'
      ? t('session.copied')
      : copyStatus === 'failed'
        ? t('session.copyFailed')
        : t('session.copyLink')

  return (
    <div className="page session-page">
      <div className="session-panels">
        <div className="session-main">
          <div className="session-top">
            <Link to="/" className="back-link">
              {t('session.mySessions')}
            </Link>
            <header className="session-header">
              <h1 className="h1 session-title">{session.title}</h1>
              <p className="session-author">{session.author}</p>
              <div className="session-actions">
                <button type="button" className="btn secondary sm" onClick={() => void copySessionLink()}>
                  {copyLinkLabel}
                </button>
                {membership ? (
                  <button
                    type="button"
                    className="btn ghost sm"
                    onClick={() => void handleLeave()}
                    disabled={leaving}
                  >
                    {leaving ? t('session.leaving') : t('session.leaveSession')}
                  </button>
                ) : null}
              </div>
            </header>
          </div>

          {loadError ? (
            <p className="form-error soft" role="alert">
              {loadError}
            </p>
          ) : null}

          {!membership ? (
            <section className="card join-card">
              <h2 className="h2">{t('session.joinTitle')}</h2>
              <p className="muted">{t('session.joinDescription')}</p>
              <button type="button" className="btn primary" onClick={() => void handleJoin()} disabled={joining}>
                {joining ? t('session.joining') : t('session.joinSession')}
              </button>
            </section>
          ) : null}

          {membership && totalChapters > 0 ? (
            <section className="card progress-card" aria-labelledby="progress-heading">
              <h2 id="progress-heading" className="h2">
                {t('session.yourProgress')}
              </h2>
              <p className="small muted">
                {t('session.chaptersCompleted')}{' '}
                <strong>
                  {Math.min(chaptersCompleted, totalChapters)} / {totalChapters}
                </strong>
              </p>
              <div
                className="progress-track"
                role="progressbar"
                aria-valuenow={progressPct}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div className="progress-fill" style={{ width: `${progressPct}%` }} />
              </div>
              <label className="label inline-range">
                <span className="sr-only">{t('session.adjustProgress')}</span>
                <input
                  type="range"
                  min={0}
                  max={totalChapters}
                  value={Math.min(chaptersCompleted, totalChapters)}
                  onChange={(e) => {
                    const v = Number(e.target.value)
                    setProgress({
                      session_id: id!,
                      user_id: user.id,
                      chapters_completed: v,
                      updated_at: new Date().toISOString(),
                    })
                    scheduleProgressSave(v)
                  }}
                  className="range"
                />
              </label>
              <details className="chapter-details">
                <summary>{t('session.chapterList')}</summary>
                <ol className="chapter-outline">
                  {chapters.map((c) => (
                    <li key={c.id}>
                      <span className="mono">{c.position}.</span> {c.label}
                    </li>
                  ))}
                </ol>
              </details>
            </section>
          ) : null}

          {membership ? (
            <section className="card thread-card" aria-labelledby="thread-heading">
              <h2 id="thread-heading" className="h2">
                {t('session.discussion')}
              </h2>
              <p className="small muted">{t('session.threadHint')}</p>

              {hasOlderMessages ? (
                <div className="load-older-wrap">
                  <button
                    type="button"
                    className="btn secondary sm"
                    onClick={() => void loadOlderMessages()}
                    disabled={loadingOlder}
                  >
                    {loadingOlder ? t('session.loading') : t('session.loadOlder')}
                  </button>
                </div>
              ) : null}

              <ul className="message-list">
                {messages.length === 0 ? (
                  <li className="muted">{t('session.noMessages')}</li>
                ) : (
                  messages.map((m) => (
                    <li key={m.id} className="message">
                      <div className="message-meta">
                        <strong>{nameByUser[m.user_id] ?? t('common.reader')}</strong>
                        <time dateTime={m.created_at}>
                          {new Date(m.created_at).toLocaleString(dateTimeLocale, {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </time>
                        {m.user_id === user.id ? (
                          <button
                            type="button"
                            className="btn ghost sm message-delete"
                            onClick={() => void handleDeleteMessage(m.id)}
                          >
                            {t('session.delete')}
                          </button>
                        ) : null}
                      </div>
                      <p className="message-body">{m.body}</p>
                      <div className="reaction-bar">
                        {REACTION_PICKS.map((emoji) => {
                          const n =
                            reactionsByMessage[m.id]?.filter((r) => r.emoji === emoji).length ?? 0
                          const mine = reactionsByMessage[m.id]?.some(
                            (r) => r.emoji === emoji && r.user_id === user.id,
                          )
                          return (
                            <button
                              key={emoji}
                              type="button"
                              className={`reaction-chip${mine ? ' active' : ''}`}
                              onClick={() => void toggleReaction(m.id, emoji)}
                              title={reactionTooltip(emoji, reactionsByMessage[m.id], nameByUser)}
                            >
                              <span>{emoji}</span>
                              {n > 0 ? <span className="reaction-count">{n}</span> : null}
                            </button>
                          )
                        })}
                      </div>
                    </li>
                  ))
                )}
              </ul>

              <form className="composer" onSubmit={handleSendMessage}>
                <label className="label">
                  <span className="sr-only">{t('session.messageFieldLabel')}</span>
                  <textarea
                    className="input textarea"
                    rows={3}
                    value={messageBody}
                    onChange={(e) => setMessageBody(e.target.value)}
                    placeholder={t('session.messagePlaceholder')}
                  />
                </label>
                <button type="submit" className="btn primary" disabled={sending || !messageBody.trim()}>
                  {sending ? t('session.sending') : t('session.post')}
                </button>
              </form>
            </section>
          ) : null}
        </div>

        <aside className="session-aside card" aria-label={t('session.asideLabel')}>
          <h2 className="h2">{t('session.readersCount', { count: roster.length })}</h2>
          {session ? (
            <p className="small muted roster-started">
              {t('session.startedBy')}{' '}
              <strong>
                {nameByUser[session.created_by] ??
                  roster.find((r) => r.user_id === session.created_by)?.display_name ??
                  t('session.ellipsis')}
              </strong>
            </p>
          ) : null}
          {!membership ? (
            <p className="small muted">{t('session.joinToSeeProgress')}</p>
          ) : roster.length === 0 ? (
            <p className="small muted">{t('session.noMembersLoaded')}</p>
          ) : (
            <ul className="roster-list">
              {roster.map((r) => {
                const done =
                  r.chapters_completed >= 0
                    ? Math.min(r.chapters_completed, Math.max(totalChapters, 0))
                    : 0
                const pct =
                  r.chapters_completed >= 0 && totalChapters > 0
                    ? Math.round((done / totalChapters) * 100)
                    : 0
                return (
                  <li key={r.user_id} className="roster-item">
                    <div className="roster-avatar-wrap">
                      {r.avatar_url ? (
                        <img src={r.avatar_url} alt="" className="roster-avatar" width={36} height={36} />
                      ) : (
                        <span className="roster-avatar-fallback" aria-hidden="true">
                          {r.display_name.slice(0, 1)}
                        </span>
                      )}
                      <div>
                        <div className="roster-name">{r.display_name}</div>
                        {r.chapters_completed < 0 ? (
                          <p className="small muted roster-na">{t('session.progressAfterJoin')}</p>
                        ) : (
                          <div className="roster-progress">
                            <span className="roster-progress-bar">
                              <span style={{ width: `${pct}%` }} />
                            </span>
                            <span className="roster-progress-label">
                              {done} / {totalChapters || '—'}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </aside>
      </div>
    </div>
  )
}
