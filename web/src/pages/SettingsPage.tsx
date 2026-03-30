import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'

export function SettingsPage() {
  const { t } = useTranslation()
  const { profile, user, updateDisplayName, updateAvatarUrl } = useAuth()
  const [name, setName] = useState(profile?.display_name ?? '')
  const [namePending, setNamePending] = useState(false)
  const [nameMsg, setNameMsg] = useState<string | null>(null)
  const [avatarPending, setAvatarPending] = useState(false)
  const [avatarMsg, setAvatarMsg] = useState<string | null>(null)

  useEffect(() => {
    if (profile?.display_name) setName(profile.display_name)
  }, [profile?.display_name])

  async function saveName(e: React.FormEvent) {
    e.preventDefault()
    setNameMsg(null)
    setNamePending(true)
    const { error } = await updateDisplayName(name)
    setNamePending(false)
    if (error) setNameMsg(error.message)
    else setNameMsg(t('settings.saved'))
  }

  async function onAvatarFile(f: File | null) {
    if (!f || !user?.id) return
    setAvatarMsg(null)
    setAvatarPending(true)
    const ext = f.name.split('.').pop()?.toLowerCase()
    const safe =
      ext && ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext) ? ext : 'jpg'
    const path = `${user.id}/avatar-${Date.now()}.${safe}`

    const { error: upErr } = await supabase.storage.from('avatars').upload(path, f, {
      cacheControl: '3600',
      upsert: true,
    })

    if (upErr) {
      setAvatarPending(false)
      setAvatarMsg(upErr.message)
      return
    }

    const {
      data: { publicUrl },
    } = supabase.storage.from('avatars').getPublicUrl(path)

    const { error: profErr } = await updateAvatarUrl(publicUrl)
    setAvatarPending(false)
    if (profErr) setAvatarMsg(profErr.message)
    else setAvatarMsg(t('settings.photoUpdated'))
  }

  async function clearAvatar() {
    setAvatarMsg(null)
    setAvatarPending(true)
    const { error } = await updateAvatarUrl(null)
    setAvatarPending(false)
    if (error) setAvatarMsg(error.message)
    else setAvatarMsg(t('settings.photoRemoved'))
  }

  return (
    <div className="page narrow-page">
      <h1 className="h1">{t('settings.title')}</h1>
      <p className="lede muted">{t('settings.lede')}</p>

      <section className="card" style={{ marginTop: '1.25rem' }}>
        <h2 className="h2">{t('settings.displayNameSection')}</h2>
        <form className="form-stack" onSubmit={saveName} style={{ marginTop: '0.75rem' }}>
          <label className="label">
            {t('settings.name')}
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              minLength={2}
            />
          </label>
          {nameMsg ? <p className="form-notice">{nameMsg}</p> : null}
          <button type="submit" className="btn primary" disabled={namePending}>
            {namePending ? t('settings.saving') : t('settings.saveName')}
          </button>
        </form>
      </section>

      <section className="card" style={{ marginTop: '1rem' }}>
        <h2 className="h2">{t('settings.photo')}</h2>
        <div className="settings-avatar-row">
          {profile?.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt=""
              className="settings-avatar-preview"
              width={72}
              height={72}
            />
          ) : (
            <div className="settings-avatar-placeholder" aria-hidden="true">
              {(profile?.display_name ?? '?').slice(0, 1)}
            </div>
          )}
          <div className="settings-avatar-actions">
            <label className="btn secondary sm">
              {avatarPending ? t('settings.uploading') : t('settings.uploadImage')}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="sr-only"
                disabled={avatarPending}
                onChange={(e) => void onAvatarFile(e.target.files?.[0] ?? null)}
              />
            </label>
            {profile?.avatar_url ? (
              <button type="button" className="btn ghost sm" onClick={() => void clearAvatar()}>
                {t('settings.removePhoto')}
              </button>
            ) : null}
          </div>
        </div>
        {avatarMsg ? <p className="form-notice">{avatarMsg}</p> : null}
      </section>

      <p className="small muted" style={{ marginTop: '1.5rem' }}>
        <Link to="/" className="inline-link">
          {t('settings.backToSessions')}
        </Link>
      </p>
    </div>
  )
}
