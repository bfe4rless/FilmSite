import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ChevronDown, Loader2, LogOut, Search, Settings2, Users, X } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { SITE_NAME } from '../lib/config'
import { searchMulti, yearOf } from '../lib/tmdb'
import type { MediaSummary } from '../lib/types'
import { ProfileAvatar } from './ProfileAvatar'
import { Poster } from './Poster'
import { Logo } from './Logo'

const links = [
  { to: '/', label: 'Home' },
  { to: '/browse?type=movie', label: 'Films' },
  { to: '/browse?type=tv', label: 'Series' },
  { to: '/my-list', label: 'My List' },
]

function SearchBox({ autoFocus = false, onNavigate }: { autoFocus?: boolean; onNavigate?: () => void }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [query, setQuery] = useState(
    () => new URLSearchParams(location.search).get('q') ?? '',
  )
  const [results, setResults] = useState<MediaSummary[]>([])
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const inputRef = useRef<HTMLInputElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) {
      setResults([])
      setLoading(false)
      return
    }
    setLoading(true)
    const timer = window.setTimeout(async () => {
      const items = await searchMulti(q)
      setResults(items.slice(0, 6))
      setLoading(false)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    setOpen(false)
  }, [location.pathname, location.search])

  useEffect(() => {
    if (!open) return
    const onClick = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [open])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        inputRef.current?.focus()
        setOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const submit = (event?: React.FormEvent) => {
    event?.preventDefault()
    const value = query.trim()
    if (!value) return
    navigate(`/search?q=${encodeURIComponent(value)}`)
    setOpen(false)
    inputRef.current?.blur()
    onNavigate?.()
  }

  const goTo = (item: MediaSummary) => {
    navigate(`/title/${item.media_type}/${item.id}`)
    setOpen(false)
    setQuery('')
    onNavigate?.()
  }

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      setOpen(false)
      inputRef.current?.blur()
      return
    }
    if (!open || results.length === 0) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((current) => (current + 1) % results.length)
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((current) => (current <= 0 ? results.length - 1 : current - 1))
    }
    if (event.key === 'Enter' && active >= 0) {
      event.preventDefault()
      goTo(results[active])
    }
  }

  const showPanel = open && query.trim().length >= 2

  return (
    <div ref={wrapRef} className="relative w-full">
      <form onSubmit={submit} className="relative">
        <Search
          size={16}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40"
        />
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setOpen(true)
            setActive(-1)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          autoFocus={autoFocus}
          placeholder="Search films and series"
          aria-label="Search films and series"
          spellCheck={false}
          className="h-10 w-full rounded-full border border-white/10 bg-white/[0.05] pl-10 pr-9 text-sm text-white placeholder-white/35 outline-none transition focus:border-accent/60 focus:bg-ink-850 focus:ring-2 focus:ring-accent/20"
        />
        {query ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery('')
              setResults([])
              inputRef.current?.focus()
            }}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white"
          >
            <X size={14} />
          </button>
        ) : (
          <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-white/15 px-1.5 py-0.5 text-[10px] font-medium text-white/30 lg:block">
            ⌘K
          </kbd>
        )}
      </form>

      {showPanel ? (
        <div className="absolute left-0 right-0 top-12 z-50 overflow-hidden rounded-2xl border border-white/10 bg-ink-850/95 shadow-2xl backdrop-blur-xl">
          {loading && results.length === 0 ? (
            <div className="flex items-center gap-2 px-4 py-5 text-xs text-white/40">
              <Loader2 size={14} className="animate-spin" /> Searching
            </div>
          ) : results.length === 0 ? (
            <p className="px-4 py-5 text-xs text-white/40">No matches for “{query.trim()}”.</p>
          ) : (
            <>
              <ul className="max-h-[70vh] overflow-y-auto py-1.5">
                {results.map((item, index) => (
                  <li key={`${item.media_type}_${item.id}`}>
                    <button
                      type="button"
                      onMouseEnter={() => setActive(index)}
                      onClick={() => goTo(item)}
                      className={`flex w-full items-center gap-3 px-3 py-2 text-left transition ${
                        active === index ? 'bg-white/[0.07]' : 'hover:bg-white/[0.05]'
                      }`}
                    >
                      <span className="h-14 w-10 shrink-0 overflow-hidden rounded-md bg-ink-750">
                        <Poster item={item} size="w92" rounded="rounded-md" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-white">{item.title}</span>
                        <span className="block truncate text-[11px] text-white/40">
                          {yearOf(item) || '—'} · {item.media_type === 'movie' ? 'Film' : 'Series'}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => submit()}
                className="flex w-full items-center justify-between border-t border-white/[0.06] px-4 py-2.5 text-[11px] font-semibold uppercase tracking-widest text-accent transition hover:bg-white/[0.04]"
              >
                See all results <span className="text-white/30">↵</span>
              </button>
            </>
          )}
        </div>
      ) : null}
    </div>
  )
}

export function Navbar() {
  const { activeProfile, selectProfile, logout } = useApp()
  const navigate = useNavigate()
  const location = useLocation()
  const [scrolled, setScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [mobileSearch, setMobileSearch] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    setMenuOpen(false)
    setMobileSearch(false)
  }, [location.pathname, location.search])

  useEffect(() => {
    if (!menuOpen) return
    const onClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [menuOpen])

  const typeParam = new URLSearchParams(location.search).get('type') ?? 'movie'

  const isLinkActive = (to: string) => {
    const [path, query] = to.split('?')
    if (path !== location.pathname) return false
    if (!query) return true
    const wanted = new URLSearchParams(query).get('type')
    const current = path === '/browse' ? typeParam : null
    return wanted === current
  }

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-colors duration-300 ${
        scrolled
          ? 'border-b border-white/[0.06] bg-ink-950/85 backdrop-blur-xl'
          : 'bg-gradient-to-b from-black/80 to-transparent'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-[1800px] items-center gap-4 px-4 md:h-[72px] md:px-10">
        <Link to="/" className="group flex shrink-0 items-center gap-2.5">
          <Logo size={38} />
          <span className="mt-0.5 font-display text-2xl tracking-tight text-white md:text-[26px]">
            {SITE_NAME}
          </span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {links.map((link) => (
            <Link
              key={link.label}
              to={link.to}
              className={`rounded-full px-3 py-1.5 text-[13px] font-semibold transition ${
                isLinkActive(link.to) ? 'bg-white/10 text-white' : 'text-white/55 hover:text-white'
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2.5">
          <div className="hidden w-[240px] lg:block xl:w-[330px]">
            <SearchBox />
          </div>

          <button
            type="button"
            aria-label="Search"
            aria-expanded={mobileSearch}
            className={`icon-btn lg:hidden ${mobileSearch ? 'border-accent/60 text-accent' : ''}`}
            onClick={() => setMobileSearch((value) => !value)}
          >
            {mobileSearch ? <X size={17} /> : <Search size={17} />}
          </button>

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((value) => !value)}
              className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 py-1 pl-1 pr-2.5 transition hover:border-white/25 hover:bg-white/10"
            >
              {activeProfile ? <ProfileAvatar profile={activeProfile} size={28} /> : null}
              <ChevronDown
                size={14}
                className={`text-white/60 transition ${menuOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {menuOpen ? (
              <div className="absolute right-0 top-12 w-60 overflow-hidden rounded-2xl border border-white/10 bg-ink-850/95 shadow-2xl backdrop-blur-xl">
                <div className="border-b border-white/[0.06] px-4 py-3">
                  <p className="text-[11px] uppercase tracking-widest text-white/35">Watching as</p>
                  <p className="mt-0.5 truncate text-sm font-semibold text-white">
                    {activeProfile?.name ?? 'No profile'}
                  </p>
                </div>
                <div className="p-1.5">
                  <Link
                    to="/profiles"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-white/75 transition hover:bg-white/5 hover:text-white"
                  >
                    <Users size={15} /> Switch profile
                  </Link>
                  <Link
                    to="/profiles?manage=1"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-white/75 transition hover:bg-white/5 hover:text-white"
                  >
                    <Settings2 size={15} /> Manage profiles
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      selectProfile(null)
                      setMenuOpen(false)
                      navigate('/profiles')
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-white/75 transition hover:bg-white/5 hover:text-white"
                  >
                    <Users size={15} /> Profile picker
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setMenuOpen(false)
                      await logout()
                      navigate('/login')
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-rose-300/90 transition hover:bg-rose-500/10"
                  >
                    <LogOut size={15} /> Sign out
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {mobileSearch ? (
        <div className="border-t border-white/[0.06] bg-ink-950/95 px-4 py-3 lg:hidden">
          <SearchBox autoFocus onNavigate={() => setMobileSearch(false)} />
        </div>
      ) : null}

      <nav className="no-scrollbar flex gap-1 overflow-x-auto border-t border-white/[0.06] px-3 py-2 md:hidden">
        {links.map((link) => (
          <Link
            key={link.label}
            to={link.to}
            className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              isLinkActive(link.to) ? 'bg-white/10 text-white' : 'text-white/55'
            }`}
          >
            {link.label}
          </Link>
        ))}
      </nav>
    </header>
  )
}
