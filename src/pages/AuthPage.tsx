import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, Loader2, Lock, UserRound } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { authMode, validatePassword, validateUsername } from '../lib/auth'
import { SITE_NAME } from '../lib/config'
import { Logo } from '../components/Logo'

export function AuthPage({ mode }: { mode: 'signin' | 'signup' }) {
  const { login, register } = useApp()
  const navigate = useNavigate()
  const location = useLocation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const isSignup = mode === 'signup'
  const destination = (location.state as { from?: string } | null)?.from || '/profiles'

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)

    const usernameError = validateUsername(username)
    if (usernameError) return setError(usernameError)
    const passwordError = validatePassword(password)
    if (passwordError) return setError(passwordError)
    if (isSignup && password !== confirm) return setError('Passwords do not match.')

    setBusy(true)
    try {
      if (isSignup) await register(username, password)
      else await login(username, password)
      navigate(destination, { replace: true })
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.15fr_1fr]">
      <aside className="relative hidden overflow-hidden border-r border-white/[0.06] lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(120%_100%_at_15%_0%,rgba(57,140,255,0.22),transparent_58%)]" />
        <div className="absolute inset-0 opacity-[0.16] [background-image:repeating-linear-gradient(0deg,transparent,transparent_3px,rgba(255,255,255,0.6)_4px)]" />
        <div className="relative flex h-full flex-col justify-between p-14">
          <Link to="/" className="flex items-center gap-2">
            <Logo size={42} />
            <span className="font-display text-2xl text-white">{SITE_NAME}</span>
          </Link>

          <div className="max-w-lg">
            <p className="mb-4 text-[11px] uppercase tracking-[0.3em] text-accent">Personal cinema</p>
            <h1 className="font-display text-6xl leading-[1.05] tracking-tight text-white">
              Every film you meant to watch, in one quiet place.
            </h1>
            <p className="mt-6 max-w-md text-sm leading-relaxed text-white/50">
              No algorithms shouting at you. Just profiles, a watchlist, and a player that remembers
              where you stopped.
            </p>
          </div>

          <div className="flex items-center gap-6 text-[11px] uppercase tracking-widest text-white/30">
            <span>Films</span>
            <span className="h-px w-10 bg-white/15" />
            <span>Series</span>
            <span className="h-px w-10 bg-white/15" />
            <span>Anime</span>
          </div>
        </div>
      </aside>

      <main className="flex items-center justify-center px-6 py-14">
        <div className="w-full max-w-sm animate-fade-up">
          <div className="mb-10 lg:hidden">
            <Link to="/" className="flex items-center gap-2">
              <Logo size={42} />
              <span className="font-display text-2xl text-white">{SITE_NAME}</span>
            </Link>
          </div>

          <h2 className="font-display text-4xl tracking-tight text-white">
            {isSignup ? 'Create an account' : 'Welcome back'}
          </h2>
          <p className="mt-2 text-sm text-white/45">
            {isSignup
              ? 'A username and a password. That is the whole signup.'
              : 'Sign in with the username you picked.'}
          </p>

          <form onSubmit={submit} className="mt-8 space-y-4">
            <div>
              <label className="label" htmlFor="username">
                Username
              </label>
              <div className="relative">
                <UserRound size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/30" />
                <input
                  id="username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="yourname"
                  className="field pl-11"
                />
              </div>
            </div>

            <div>
              <label className="label" htmlFor="password">
                Password
              </label>
              <div className="relative">
                <Lock size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/30" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete={isSignup ? 'new-password' : 'current-password'}
                  placeholder="••••••"
                  className="field pl-11 pr-11"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-white/35 hover:text-white"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {isSignup ? (
              <div>
                <label className="label" htmlFor="confirm">
                  Confirm password
                </label>
                <div className="relative">
                  <Lock size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/30" />
                  <input
                    id="confirm"
                    type={showPassword ? 'text' : 'password'}
                    value={confirm}
                    onChange={(event) => setConfirm(event.target.value)}
                    autoComplete="new-password"
                    placeholder="••••••"
                    className="field pl-11"
                  />
                </div>
              </div>
            ) : null}

            {error ? (
              <p className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {error}
              </p>
            ) : null}

            <button type="submit" disabled={busy} className="btn-accent w-full py-3">
              {busy ? <Loader2 size={16} className="animate-spin" /> : null}
              {isSignup ? 'Create account' : 'Sign in'}
              {!busy ? <ArrowRight size={16} /> : null}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-white/45">
            {isSignup ? 'Already have an account? ' : 'New here? '}
            <Link
              to={isSignup ? '/login' : '/signup'}
              className="font-semibold text-accent hover:text-accent-soft"
            >
              {isSignup ? 'Sign in' : 'Create one'}
            </Link>
          </p>

          {authMode === 'local' ? (
            <p className="mt-8 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-[11px] leading-relaxed text-white/40">
              Local mode: Firebase keys are not set yet, so accounts are stored in this browser only.
              Add the <code className="text-white/60">VITE_FIREBASE_*</code> values and restart to use
              real accounts.
            </p>
          ) : null}
        </div>
      </main>
    </div>
  )
}
