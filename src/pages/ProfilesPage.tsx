import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { SITE_NAME } from '../lib/config'
import { PROFILE_COLOR_CHOICES } from '../lib/store'
import { AVATARS, randomDefaultAvatar, isTintable } from '../lib/avatars'
import type { Profile } from '../lib/types'
import { ProfileAvatar } from '../components/ProfileAvatar'
import { Logo } from '../components/Logo'

type Modal = { kind: 'create' } | { kind: 'edit'; profile: Profile } | null

export function ProfilesPage() {
  const { profiles, activeProfile, selectProfile, addProfile, editProfile, removeProfile, logout, toast } =
    useApp()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [manage, setManage] = useState(params.get('manage') === '1')
  const [modal, setModal] = useState<Modal>(null)
  const [name, setName] = useState('')
  const [color, setColor] = useState(PROFILE_COLOR_CHOICES[0])
  const [avatar, setAvatar] = useState<string | undefined>(undefined)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)

  const canAdd = profiles.length < 5

  const openCreate = () => {
    setName('')
    setColor(PROFILE_COLOR_CHOICES[Math.floor(Math.random() * PROFILE_COLOR_CHOICES.length)])
    setAvatar(randomDefaultAvatar())
    setConfirmDelete(false)
    setModal({ kind: 'create' })
  }

  const openEdit = (profile: Profile) => {
    setName(profile.name)
    setColor(profile.color)
    setAvatar(profile.avatar ?? undefined)
    setConfirmDelete(false)
    setModal({ kind: 'edit', profile })
  }

  const close = () => {
    setModal(null)
    setBusy(false)
    setConfirmDelete(false)
  }

  const choose = (profile: Profile) => {
    if (manage) {
      openEdit(profile)
      return
    }
    selectProfile(profile)
    navigate('/')
  }

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    const clean = name.trim()
    if (!clean) return
    setBusy(true)
    try {
      if (modal?.kind === 'create') {
        const created = await addProfile({ name: clean, color, avatar: avatar ?? null })
        if (profiles.length === 0) {
          selectProfile(created)
          close()
          navigate('/')
          return
        }
      } else if (modal?.kind === 'edit') {
        await editProfile(modal.profile.id, { name: clean, color, avatar: avatar ?? null })
      }
      close()
    } catch (error) {
      toast((error as Error).message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const destroy = async () => {
    if (modal?.kind !== 'edit') return
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    setBusy(true)
    try {
      await removeProfile(modal.profile.id)
      close()
    } finally {
      setBusy(false)
    }
  }

  const preview = { name: name || '?', color, avatar }

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_60%_at_50%_-10%,rgba(57,140,255,0.14),transparent_65%)]" />

      <header className="relative flex items-center justify-between px-6 py-6 md:px-12">
        <div className="flex items-center gap-2">
          <Logo size={42} />
          <span className="font-display text-2xl text-white">{SITE_NAME}</span>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setManage((value) => !value)}
            className={`rounded-full px-4 py-2 text-xs font-semibold uppercase tracking-widest transition ${
              manage
                ? 'bg-accent text-white'
                : 'border border-white/15 text-white/60 hover:border-white/30 hover:text-white'
            }`}
          >
            {manage ? 'Done' : 'Manage'}
          </button>
          <button
            type="button"
            onClick={async () => {
              await logout()
              navigate('/login')
            }}
            className="text-xs font-semibold uppercase tracking-widest text-white/35 transition hover:text-white"
          >
            Sign out
          </button>
        </div>
      </header>

      <main className="relative flex flex-1 flex-col items-center justify-center px-6 pb-20">
        <div className="w-full max-w-4xl">
          <div className="mb-10 text-center">
            <h1 className="font-display text-4xl tracking-tight text-white md:text-6xl">
              {manage ? 'Manage profiles' : 'Who is watching?'}
            </h1>
            <p className="mt-3 text-sm text-white/40">
              {profiles.length === 0
                ? 'Make a profile to give your watchlist a home.'
                : manage
                  ? 'Rename, recolour, or swap the icon.'
                  : 'Each profile keeps its own list and its own place in every film.'}
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-4 md:gap-6">
            {profiles.map((profile) => (
              <button
                key={profile.id}
                type="button"
                onClick={() => choose(profile)}
                className="group flex flex-col items-center gap-3 rounded-2xl p-2 transition hover:bg-white/[0.04] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/70"
              >
                <span className="relative">
                  <ProfileAvatar
                    profile={profile}
                    size={112}
                    ring={!manage && activeProfile?.id === profile.id}
                  />
                  <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/55 opacity-0 transition group-hover:opacity-100">
                    {manage ? (
                      <Pencil size={26} className="text-white" />
                    ) : (
                      <span className="rounded-full border border-white/40 px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-white">
                        Watch
                      </span>
                    )}
                  </span>
                </span>
                <span className="max-w-[110px] truncate text-sm font-medium text-white/65 group-hover:text-white">
                  {profile.name}
                </span>
              </button>
            ))}

            {canAdd ? (
              <button
                type="button"
                onClick={openCreate}
                className="group flex flex-col items-center gap-3 rounded-2xl p-2 transition hover:bg-white/[0.04]"
              >
                <span className="flex h-[112px] w-[112px] items-center justify-center rounded-lg border border-dashed border-white/20 text-white/35 transition group-hover:border-accent/60 group-hover:text-accent">
                  <Plus size={34} />
                </span>
                <span className="text-sm font-medium text-white/45 group-hover:text-white">Add profile</span>
              </button>
            ) : null}
          </div>

          {profiles.length === 0 ? (
            <div className="mt-10 text-center">
              <button type="button" onClick={openCreate} className="btn-accent">
                <Plus size={16} /> Create your profile
              </button>
            </div>
          ) : null}
        </div>
      </main>

      {modal ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 px-4 py-8 backdrop-blur-sm">
          <form
            onSubmit={save}
            className="max-h-full w-full max-w-lg overflow-y-auto rounded-3xl border border-white/10 bg-ink-850 p-6 shadow-2xl animate-fade-up"
          >
            <div className="mb-5 flex items-start justify-between">
              <div>
                <h2 className="font-display text-2xl text-white">
                  {modal.kind === 'create' ? 'New profile' : 'Edit profile'}
                </h2>
                <p className="mt-1 text-xs text-white/40">
                  {modal.kind === 'create'
                    ? 'Pick an icon, pick a colour, done.'
                    : 'Changes apply the next time you switch to this profile.'}
                </p>
              </div>
              <button type="button" onClick={close} className="icon-btn">
                <X size={16} />
              </button>
            </div>

            <div className="mb-5 flex justify-center">
              <div className="rounded-2xl border border-white/[0.06] bg-black/30 p-3">
                <ProfileAvatar profile={preview} size={96} />
              </div>
            </div>

            <label className="label" htmlFor="profile-name">
              Name
            </label>
            <input
              id="profile-name"
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={20}
              placeholder="e.g. Night owl"
              className="field mb-5"
            />

            <p className="label">Icon</p>
            <div className="mb-5 grid grid-cols-6 gap-2">
              <button
                type="button"
                onClick={() => setAvatar(undefined)}
                title="Use the first letter"
                className={`flex aspect-square items-center justify-center rounded-lg border text-[10px] font-semibold uppercase tracking-wider transition ${
                  avatar === undefined
                    ? 'border-accent bg-accent/15 text-accent'
                    : 'border-white/10 bg-white/[0.03] text-white/40 hover:border-white/25'
                }`}
              >
                Aa
              </button>
              {AVATARS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setAvatar(item.id)}
                  title={item.label}
                  className={`relative aspect-square overflow-hidden rounded-lg border transition ${
                    avatar === item.id
                      ? 'border-accent ring-2 ring-accent/40'
                      : 'border-white/10 hover:border-white/35'
                  }`}
                >
                  <img
                    src={item.src}
                    alt={item.label}
                    className="h-full w-full object-cover"
                    draggable={false}
                  />
                </button>
              ))}
            </div>

            {isTintable(avatar) || avatar === undefined ? (
              <>
                <p className="label">Colour</p>
                <div className="mb-2 flex flex-wrap items-center gap-2.5">
                  {PROFILE_COLOR_CHOICES.map((choice) => (
                    <button
                      key={choice}
                      type="button"
                      aria-label={`Colour ${choice}`}
                      onClick={() => setColor(choice)}
                      className={`flex h-9 w-9 items-center justify-center rounded-lg transition hover:scale-110 ${
                        color === choice
                          ? 'ring-2 ring-white/80 ring-offset-2 ring-offset-ink-850'
                          : ''
                      }`}
                      style={{ background: choice }}
                    >
                      {color === choice ? <Check size={16} className="text-black/70" /> : null}
                    </button>
                  ))}
                </div>
                <p className="mb-5 text-[11px] leading-relaxed text-white/35">
                  {avatar === undefined
                    ? 'Used for the letter tile and the ring around your profile.'
                    : 'The colour replaces the red in the default icon.'}
                </p>
              </>
            ) : (
              <p className="mb-5 text-[11px] leading-relaxed text-white/35">
                This icon keeps its own colours.
              </p>
            )}

            <div className="flex items-center gap-2">
              <button type="submit" disabled={busy || !name.trim()} className="btn-accent flex-1">
                {modal.kind === 'create' ? 'Create profile' : 'Save changes'}
              </button>
              {modal.kind === 'edit' && profiles.length > 1 ? (
                <button
                  type="button"
                  onClick={destroy}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2.5 text-xs font-semibold transition ${
                    confirmDelete
                      ? 'border-rose-500/60 bg-rose-500/20 text-rose-100'
                      : 'border-white/10 text-white/50 hover:border-rose-400/40 hover:text-rose-200'
                  }`}
                >
                  <Trash2 size={14} />
                  {confirmDelete ? 'Sure?' : 'Delete'}
                </button>
              ) : null}
            </div>
          </form>
        </div>
      ) : null}
    </div>
  )
}
