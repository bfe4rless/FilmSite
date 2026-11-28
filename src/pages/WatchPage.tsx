import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ChevronDown, Loader2, Play, SkipForward } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { getDetail, getSeasonEpisodes, imageUrl, yearOf } from '../lib/tmdb'
import { PLAYER_SERVERS, type PlayerServer } from '../lib/player'
import type { MediaDetail, MediaType, Season } from '../lib/types'
import { PlayerFrame, StreamHint } from '../components/PlayerFrame'
import { Spinner } from '../components/Feedback'
import { formatTime } from './TitlePage'

const SERVER_KEY = 'troasfilms:v1:server'

export function WatchPage() {
  const { type: typeParam, id: idParam } = useParams()
  const [params, setParams] = useSearchParams()
  const type = (typeParam === 'tv' ? 'tv' : 'movie') as MediaType
  const id = Number(idParam)
  const navigate = useNavigate()
  const { progress, activeProfile } = useApp()

  const [detail, setDetail] = useState<MediaDetail | null>(null)
  const [season, setSeason] = useState(() => Number(params.get('season') ?? 1) || 1)
  const [episode, setEpisode] = useState(() => Number(params.get('episode') ?? 1) || 1)
  const [seasonData, setSeasonData] = useState<Season | null>(null)
  const [loadingEpisode, setLoadingEpisode] = useState(false)
  const [server, setServer] = useState<PlayerServer>(() => {
    const stored = localStorage.getItem(SERVER_KEY)
    return PLAYER_SERVERS.some((s) => s.id === stored) ? (stored as PlayerServer) : 'vidstuck'
  })
  const [stalled, setStalled] = useState(false)

  useEffect(() => {
    let cancelled = false
    getDetail(type, id)
      .then((data) => !cancelled && setDetail(data))
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [type, id])

  useEffect(() => {
    if (type !== 'tv') return
    let cancelled = false
    setLoadingEpisode(true)
    getSeasonEpisodes('tv', id, season)
      .then((data) => {
        if (cancelled) return
        setSeasonData(data)
        setLoadingEpisode(false)
      })
      .catch(() => !cancelled && setLoadingEpisode(false))
    return () => {
      cancelled = true
    }
  }, [type, id, season])

  const saved = progress[`${type}_${id}`]
  const startAt = useMemo(() => {
    const explicit = Number(params.get('start') ?? 0)
    if (explicit > 0) return explicit
    if (!saved || saved.progress >= 96) return 0
    if (type === 'tv' && (saved.season !== season || saved.episode !== episode)) return 0
    return saved.timestamp > 15 ? saved.timestamp : 0
  }, [params, saved, type, season, episode])

  useEffect(() => {
    if (type !== 'tv') return
    const savedSeason = saved?.season ?? 1
    const savedEpisode = saved?.episode ?? 1
    if (params.get('season') || params.get('episode')) return
    if (saved && saved.progress < 96) {
      setSeason(savedSeason)
      setEpisode(savedEpisode)
      setParams({ season: String(savedSeason), episode: String(savedEpisode) }, { replace: true })
    }
    // only on first load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const changeEpisode = (nextSeason: number, nextEpisode: number) => {
    setSeason(nextSeason)
    setEpisode(nextEpisode)
    setParams({ season: String(nextSeason), episode: String(nextEpisode) }, { replace: true })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const chooseServer = (value: PlayerServer) => {
    setServer(value)
    localStorage.setItem(SERVER_KEY, value)
  }


  const episodes = seasonData?.episodes ?? []
  const currentIndex = episodes.findIndex((item) => item.episode_number === episode)
  const nextEpisode = currentIndex >= 0 ? episodes[currentIndex + 1] : undefined

  if (!detail) return <Spinner label="Preparing the screen" />

  return (
    <div className="mx-auto max-w-[1500px] px-4 pb-24 pt-24 md:px-10 md:pt-28">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <button type="button" onClick={() => navigate(-1)} className="icon-btn shrink-0">
            <ArrowLeft size={16} />
          </button>
          <div className="min-w-0">
            <Link
              to={`/title/${type}/${id}`}
              className="block truncate font-display text-xl text-white hover:text-accent md:text-2xl"
            >
              {detail.title}
            </Link>
            <p className="truncate text-xs text-white/40">
              {yearOf(detail)}
              {type === 'tv' ? ` · Season ${season} · Episode ${episode}` : ''}
              {activeProfile ? ` · ${activeProfile.name}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <select
              value={server}
              onChange={(event) => chooseServer(event.target.value as PlayerServer)}
              className="appearance-none rounded-full border border-white/10 bg-ink-850 py-2 pl-4 pr-9 text-xs font-semibold text-white/75 outline-none focus:border-accent/50"
            >
              {PLAYER_SERVERS.map((option) => (
                <option key={option.id} value={option.id} className="bg-ink-850">
                  {option.label} · {option.host}
                </option>
              ))}
            </select>
            <ChevronDown size={13} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-white/40" />
          </div>
        </div>
      </div>

      <PlayerFrame
        media={detail}
        type={type}
        id={id}
        season={season}
        episode={episode}
        startAt={startAt}
        server={server}
        onBlocked={() => setStalled(true)}
      />

      {stalled ? <StreamHint onDismiss={() => setStalled(false)} /> : null}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-white/35">
        <p>
          {startAt > 0 ? `Resuming at ${formatTime(startAt)}` : 'Starting from the top'} · Player:{' '}
          <span className="text-white/55">{PLAYER_SERVERS.find((s) => s.id === server)?.host}</span>
        </p>
        <p>If a server stalls, switch to Secondary or Backup above.</p>
      </div>

      {type === 'tv' ? (
        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-2xl text-white">
                {seasonData?.name || `Season ${season}`}
              </h2>
              <div className="flex items-center gap-2">
                {nextEpisode ? (
                  <button
                    type="button"
                    onClick={() => changeEpisode(season, nextEpisode.episode_number)}
                    className="btn-ghost px-3 py-1.5 text-xs"
                  >
                    <SkipForward size={13} /> Next episode
                  </button>
                ) : null}
                <div className="relative">
                  <select
                    value={season}
                    onChange={(event) => changeEpisode(Number(event.target.value), 1)}
                    className="appearance-none rounded-full border border-white/10 bg-ink-850 py-1.5 pl-3 pr-8 text-xs font-semibold text-white/70 outline-none focus:border-accent/50"
                  >
                    {(detail.seasons ?? []).map((item) => (
                      <option key={item.id} value={item.season_number} className="bg-ink-850">
                        Season {item.season_number}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={12} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-white/40" />
                </div>
              </div>
            </div>

            {loadingEpisode && !seasonData ? (
              <div className="flex items-center gap-2 py-8 text-sm text-white/40">
                <Loader2 size={16} className="animate-spin" /> Loading episodes
              </div>
            ) : (
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {episodes.map((item) => {
                  const active = item.episode_number === episode
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => changeEpisode(season, item.episode_number)}
                      className={`flex items-center gap-3 rounded-xl border p-2 text-left transition ${
                        active
                          ? 'border-accent/60 bg-accent/10'
                          : 'border-white/[0.06] hover:border-white/20 hover:bg-white/[0.03]'
                      }`}
                    >
                      <span className="w-20 shrink-0 overflow-hidden rounded-md bg-ink-750">
                        {imageUrl(item.still_path, 'w185') ? (
                          <img src={imageUrl(item.still_path, 'w185')!} alt="" className="aspect-video w-full object-cover" />
                        ) : (
                          <span className="flex aspect-video w-full items-center justify-center text-[9px] uppercase tracking-widest text-white/25">
                            E{item.episode_number}
                          </span>
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold text-white/85">
                          {item.episode_number}. {item.name}
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] text-white/35">
                          {item.runtime ? `${item.runtime} min` : item.air_date || 'Ready to watch'}
                        </span>
                      </span>
                      {active ? <Play size={14} className="shrink-0 text-accent" fill="currentColor" /> : null}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <aside className="surface h-fit p-5">
            <h2 className="font-display text-xl text-white">About</h2>
            <p className="mt-3 line-clamp-6 text-xs leading-relaxed text-white/50">
              {detail.overview || 'No synopsis yet.'}
            </p>
            {detail.genres?.length ? (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {detail.genres.map((genre) => (
                  <span key={genre.id} className="rounded-full border border-white/10 px-2.5 py-0.5 text-[11px] text-white/45">
                    {genre.name}
                  </span>
                ))}
              </div>
            ) : null}
          </aside>
        </div>
      ) : null}
    </div>
  )
}
