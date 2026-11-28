import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ChevronDown,
  Clock,
  CalendarDays,
  Play,
  Star,
  Layers,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { getDetail, getSeasonEpisodes, imageUrl, ratingOf, yearOf } from '../lib/tmdb'
import type { Episode, MediaDetail, MediaType, Season } from '../lib/types'
import { ListToggle, MediaCard } from '../components/MediaCard'
import { Row } from '../components/Row'
import { Spinner } from '../components/Feedback'

export function TitlePage() {
  const { type: typeParam, id: idParam } = useParams()
  const type = (typeParam === 'tv' ? 'tv' : 'movie') as MediaType
  const id = Number(idParam)
  const navigate = useNavigate()
  const { inList, toggleList, progress, activeProfile } = useApp()

  const [detail, setDetail] = useState<MediaDetail | null>(null)
  const [error, setError] = useState(false)
  const [seasonNumber, setSeasonNumber] = useState(1)
  const [season, setSeason] = useState<Season | null>(null)
  const [openEpisode, setOpenEpisode] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    setDetail(null)
    setError(false)
    getDetail(type, id)
      .then((data) => {
        if (cancelled) return
        setDetail(data)
        if (type === 'tv') {
          const saved = activeProfile ? progress[`tv_${id}`] : undefined
          const seasons = data.seasons ?? []
          const preferred = saved?.season ?? seasons[0]?.season_number ?? 1
          setSeasonNumber(seasons.some((s) => s.season_number === preferred) ? preferred : (seasons[0]?.season_number ?? 1))
        }
      })
      .catch(() => !cancelled && setError(true))
    return () => {
      cancelled = true
    }
    // progress is intentionally read once per title load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, id])

  useEffect(() => {
    if (type !== 'tv') return
    let cancelled = false
    setSeason(null)
    getSeasonEpisodes('tv', id, seasonNumber)
      .then((data) => !cancelled && setSeason(data))
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [type, id, seasonNumber])

  const saved = progress[`${type}_${id}`]
  const resumeAt = saved && saved.progress < 96 ? saved.timestamp : 0

  const playHref = useMemo(() => {
    if (type === 'tv') {
      const s = saved?.season ?? seasonNumber
      const e = saved?.episode ?? 1
      return `/watch/tv/${id}?season=${s}&episode=${e}`
    }
    return `/watch/movie/${id}`
  }, [type, id, saved, seasonNumber])

  if (error) {
    return (
      <div className="mx-auto max-w-xl px-6 pb-24 pt-40 text-center">
        <h1 className="font-display text-4xl text-white">Title unavailable</h1>
        <p className="mt-3 text-sm text-white/45">
          TMDB did not return this entry. It may have been removed, or the id is wrong.
        </p>
        <Link to="/" className="btn-accent mt-6">
          Back home
        </Link>
      </div>
    )
  }

  if (!detail) return <Spinner label="Loading title" />

  const backdrop = imageUrl(detail.backdrop_path, 'original')
  const runtime =
    type === 'movie'
      ? detail.runtime
        ? `${Math.floor(detail.runtime / 60)}h ${detail.runtime % 60}m`
        : null
      : detail.number_of_seasons
        ? `${detail.number_of_seasons} season${detail.number_of_seasons > 1 ? 's' : ''}`
        : null

  return (
    <div className="pb-24">
      <section className="relative">
        <div className="absolute inset-0">
          {backdrop ? (
            <img src={backdrop} alt="" className="h-full w-full object-cover object-top opacity-55" />
          ) : detail.poster_path ? (
            <img
              src={imageUrl(detail.poster_path, 'w780')!}
              alt=""
              className="h-full w-full scale-110 object-cover object-top opacity-35 blur-2xl"
            />
          ) : (
            <div className="h-full w-full bg-[radial-gradient(110%_110%_at_25%_0%,#0d1b30,#08090c_60%)]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-ink-950 via-ink-950/75 to-ink-950/20" />
          <div className="absolute inset-0 fade-bottom" />
        </div>

        <div className="relative mx-auto flex max-w-[1500px] flex-col gap-8 px-4 pb-20 pt-32 md:flex-row md:items-end md:gap-12 md:px-10 md:pt-44">
          <div className="hidden w-[240px] shrink-0 md:block">
            <div className="aspect-[2/3] overflow-hidden rounded-2xl ring-1 ring-white/10">
              {imageUrl(detail.poster_path, 'w500') ? (
                <img src={imageUrl(detail.poster_path, 'w500')!} alt={detail.title} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-ink-800 p-4 text-center font-display text-2xl text-white/60">
                  {detail.title}
                </div>
              )}
            </div>
          </div>

          <div className="max-w-3xl animate-fade-up">
            <p className="mb-3 text-[11px] uppercase tracking-[0.28em] text-accent">
              {type === 'movie' ? 'Film' : 'Series'}
            </p>
            <h1 className="text-balance font-display text-5xl leading-[0.95] tracking-tight text-white md:text-7xl">
              {detail.title}
            </h1>

            {detail.tagline ? (
              <p className="mt-3 font-display text-lg italic text-white/45">{detail.tagline}</p>
            ) : null}

            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-white/55">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold text-white">
                <Star size={12} className="text-accent" fill="currentColor" />
                {ratingOf(detail)}
              </span>
              {yearOf(detail) ? (
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays size={14} className="text-white/35" /> {yearOf(detail)}
                </span>
              ) : null}
              {runtime ? (
                <span className="inline-flex items-center gap-1.5">
                  <Clock size={14} className="text-white/35" /> {runtime}
                </span>
              ) : null}
              {detail.number_of_episodes && type === 'tv' ? (
                <span className="inline-flex items-center gap-1.5">
                  <Layers size={14} className="text-white/35" /> {detail.number_of_episodes} episodes
                </span>
              ) : null}
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => navigate(playHref)}
                className="btn-primary px-7"
              >
                <Play size={17} fill="currentColor" />
                {resumeAt > 30 ? `Resume Â· ${formatTime(resumeAt)}` : 'Play'}
              </button>
              <ListToggle active={inList(detail)} onClick={() => void toggleList(detail)} />
            </div>

            <p className="mt-7 max-w-2xl text-sm leading-relaxed text-white/70">
              {detail.overview || 'No synopsis yet.'}
            </p>

            {detail.genres?.length ? (
              <div className="mt-5 flex flex-wrap gap-2">
                {detail.genres.map((genre) => (
                  <Link
                    key={genre.id}
                    to={`/browse?type=${type}&genre=${genre.id}`}
                    className="rounded-full border border-white/10 px-3 py-1 text-xs text-white/55 transition hover:border-white/30 hover:text-white"
                  >
                    {genre.name}
                  </Link>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {type === 'tv' ? (
        <section className="mx-auto mt-4 max-w-[1500px] px-4 md:px-10">
          <div className="surface overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
              <h2 className="font-display text-2xl text-white">Episodes</h2>
              <div className="relative">
                <select
                  value={seasonNumber}
                  onChange={(event) => setSeasonNumber(Number(event.target.value))}
                  className="appearance-none rounded-full border border-white/10 bg-ink-800 py-2 pl-4 pr-9 text-xs font-semibold text-white/75 outline-none focus:border-accent/50"
                >
                  {(detail.seasons ?? []).map((item) => (
                    <option key={item.id} value={item.season_number} className="bg-ink-800">
                      {item.name || `Season ${item.season_number}`}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-white/40" />
              </div>
            </div>

            {!season ? (
              <div className="px-5 py-10 text-sm text-white/35">Loading episodesâ€¦</div>
            ) : (
              <ul className="divide-y divide-white/[0.05]">
                {(season.episodes ?? []).map((episode: Episode) => {
                  const open = openEpisode === episode.episode_number
                  return (
                    <li key={episode.id}>
                      <button
                        type="button"
                        onClick={() => setOpenEpisode(open ? null : episode.episode_number)}
                        className="flex w-full items-start gap-4 px-5 py-4 text-left transition hover:bg-white/[0.02]"
                      >
                        <span className="mt-0.5 w-6 shrink-0 text-center font-display text-xl text-white/35">
                          {episode.episode_number}
                        </span>
                        <span className="hidden w-40 shrink-0 overflow-hidden rounded-lg sm:block">
                          {imageUrl(episode.still_path, 'w300') ? (
                            <img src={imageUrl(episode.still_path, 'w300')!} alt="" className="aspect-video w-full object-cover" />
                          ) : (
                            <span className="flex aspect-video w-full items-center justify-center bg-ink-750 text-[10px] uppercase tracking-widest text-white/25">
                              No still
                            </span>
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline gap-2">
                            <span className="truncate text-sm font-semibold text-white">{episode.name}</span>
                            {episode.runtime ? (
                              <span className="shrink-0 text-xs text-white/30">{episode.runtime}m</span>
                            ) : null}
                          </span>
                          <span className={`mt-1 block text-xs leading-relaxed text-white/45 ${open ? '' : 'line-clamp-2'}`}>
                            {episode.overview || 'No synopsis yet.'}
                          </span>
                        </span>
                        <span className="ml-2 hidden shrink-0 items-center gap-1 text-xs font-semibold text-accent sm:flex">
                          <Play size={13} fill="currentColor" /> Play
                        </span>
                      </button>
                      <div className="flex justify-end px-5 pb-4 sm:hidden">
                        <Link
                          to={`/watch/tv/${id}?season=${seasonNumber}&episode=${episode.episode_number}`}
                          className="btn-ghost px-4 py-1.5 text-xs"
                        >
                          <Play size={12} fill="currentColor" /> Play
                        </Link>
                      </div>
                      {open ? (
                        <div className="px-5 pb-4 pl-16">
                          <Link
                            to={`/watch/tv/${id}?season=${seasonNumber}&episode=${episode.episode_number}`}
                            className="btn-accent"
                          >
                            <Play size={15} fill="currentColor" /> Play episode {episode.episode_number}
                          </Link>
                        </div>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </section>
      ) : null}

      {detail.credits?.cast?.length ? (
        <section className="mx-auto mt-12 max-w-[1500px] px-4 md:px-10">
          <h2 className="mb-4 font-display text-2xl text-white">Cast</h2>
          <div className="no-scrollbar flex gap-4 overflow-x-auto pb-2">
            {detail.credits.cast.map((person) => (
              <div key={`${person.id}-${person.character}`} className="w-24 shrink-0">
                <div className="aspect-square overflow-hidden rounded-full bg-ink-800 ring-1 ring-white/10">
                  {imageUrl(person.profile_path, 'w185') ? (
                    <img src={imageUrl(person.profile_path, 'w185')!} alt={person.name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center font-display text-xl text-white/30">
                      {person.name.charAt(0)}
                    </div>
                  )}
                </div>
                <p className="mt-2 truncate text-xs font-medium text-white/80">{person.name}</p>
                <p className="truncate text-[11px] text-white/35">{person.character}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {detail.similar?.length ? (
        <div className="mt-12">
          <Row title="More like this">
            {detail.similar.map((item) => (
              <div
                key={`${item.media_type}_${item.id}`}
                className="w-[42%] shrink-0 sm:w-[28%] md:w-[18%] lg:w-[calc((100%-7rem)/8)]"
              >
                <MediaCard item={{ ...item, media_type: type }} />
              </div>
            ))}
          </Row>
        </div>
      ) : null}
    </div>
  )
}

export function formatTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  return `${minutes}:${String(secs).padStart(2, '0')}`
}

