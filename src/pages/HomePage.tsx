import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Info, Play, Star } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { hasTmdb, SITE_NAME } from '../lib/config'
import { dedupeRows, getHomeRows, imageUrl, ratingOf, yearOf } from '../lib/tmdb'
import type { MediaSummary, ProgressItem, RowData } from '../lib/types'
import { MediaCard } from '../components/MediaCard'
import { Row } from '../components/Row'
import { SkeletonRow } from '../components/Feedback'
import { TmdbNotice } from '../components/TmdbNotice'

export function HomePage() {
  const { activeProfile, progress } = useApp()
  const [rows, setRows] = useState<RowData[] | null>(null)
  const navigate = useNavigate()

  useEffect(() => {
    let cancelled = false
    getHomeRows().then((data) => {
      if (!cancelled) setRows(dedupeRows(data))
    })
    return () => {
      cancelled = true
    }
  }, [])

  const continueWatching = useMemo(() => {
    return Object.values(progress)
      .filter((item) => item.progress > 1 && item.progress < 96)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 12)
  }, [progress])

  const featured = rows?.[0]?.items?.[0] ?? null

  return (
    <div className="pb-24">
      <div className="pt-16 md:pt-[72px]">
        {featured ? <Hero item={featured} onPlay={() => navigate(`/watch/${featured.media_type}/${featured.id}`)} /> : <HeroSkeleton />}
      </div>

      <div className="relative z-10 -mt-16 space-y-10 md:-mt-24 md:space-y-12">
        {!hasTmdb ? (
          <div className="px-4 md:px-10">
            <TmdbNotice />
          </div>
        ) : null}

        {continueWatching.length > 0 ? (
          <Row title={`Continue watching`} href="/my-list">
            {continueWatching.map((item: ProgressItem) => (
              <div key={`${item.media_type}_${item.id}`} className="w-[42%] shrink-0 sm:w-[28%] md:w-[18%] lg:w-[calc((100%-7rem)/8)]">
                <MediaCard item={item} progress={item.progress} />
                <p className="mt-1.5 truncate text-[11px] text-white/35">
                  {item.media_type === 'tv' && item.season
                    ? `S${item.season} Â· E${item.episode ?? 1}`
                    : `${Math.round(item.progress)}% watched`}
                </p>
              </div>
            ))}
          </Row>
        ) : null}

        {rows
          ? rows.map((row) => (
              <Row
                key={row.key}
                title={row.title}
                href={
                  row.key === 'tv' || row.key === 'anime'
                    ? '/browse?type=tv'
                    : row.key === 'movies' || row.key === 'top' || row.key === 'new'
                      ? '/browse?type=movie'
                      : undefined
                }
              >
                {row.items.map((item) => (
                  <div
                    key={`${item.media_type}_${item.id}`}
                    className="w-[42%] shrink-0 sm:w-[28%] md:w-[18%] lg:w-[calc((100%-7rem)/8)]"
                  >
                    <MediaCard item={item} />
                  </div>
                ))}
              </Row>
            ))
          : Array.from({ length: 3 }).map((_, index) => <SkeletonRow key={index} />)}

        <section className="mx-auto max-w-[1800px] px-4 pt-6 md:px-10">
          <div className="surface flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-[0.25em] text-accent">Profile</p>
              <h3 className="mt-1 font-display text-2xl text-white">
                {activeProfile ? `${activeProfile.name}'s library` : 'Your library'}
              </h3>
              <p className="mt-1 text-sm text-white/40">
                Watch progress, saved titles and queue all live per profile.
              </p>
            </div>
            <div className="flex gap-2">
              <Link to="/my-list" className="btn-ghost">
                My list
              </Link>
              <Link to="/profiles" className="btn-accent">
                Switch profile
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}

function Hero({ item, onPlay }: { item: MediaSummary; onPlay: () => void }) {
  const backdrop = imageUrl(item.backdrop_path, 'original')
  const poster = imageUrl(item.poster_path, 'w780')
  const meta = [yearOf(item), item.media_type === 'movie' ? 'Film' : 'Series'].filter(Boolean)

  return (
    <section className="relative">
      <div className="absolute inset-0">
        {backdrop ? (
          <img src={backdrop} alt="" className="h-full w-full object-cover object-top opacity-70" />
        ) : poster ? (
          <img
            src={poster}
            alt=""
            className="h-full w-full scale-110 object-cover object-top opacity-45 blur-2xl"
          />
        ) : (
          <div
            className="h-full w-full"
            style={{
              background: `radial-gradient(120% 110% at 25% 0%, hsl(${(item.id * 47) % 360} 34% 20%), #08090c 62%)`,
            }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-ink-950 via-ink-950/70 to-transparent" />
        <div className="absolute inset-0 fade-bottom" />
      </div>

      <div className="relative mx-auto flex min-h-[62vh] max-w-[1800px] flex-col justify-end px-4 pb-24 pt-28 md:min-h-[76vh] md:px-10 md:pb-32">
        <div className="max-w-2xl animate-fade-up">
          <div className="mb-4 flex items-center gap-3 text-[11px] uppercase tracking-[0.25em] text-accent">
            <span className="h-px w-8 bg-accent/70" />
            Tonight on {SITE_NAME}
          </div>

          <h1 className="text-balance font-display text-[46px] leading-[0.95] tracking-tight text-white sm:text-6xl md:text-7xl">
            {item.title}
          </h1>

          <div className="mt-5 flex flex-wrap items-center gap-3 text-sm text-white/55">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold text-white">
              <Star size={12} className="text-accent" fill="currentColor" />
              {ratingOf(item)}
            </span>
            {meta.map((value) => (
              <span key={value}>{value}</span>
            ))}
            {item.genre_ids?.length ? (
              <span className="hidden text-white/35 sm:inline">
                {item.genre_ids.length > 0 ? 'Curated for the night' : ''}
              </span>
            ) : null}
          </div>

          <p className="mt-4 line-clamp-3 max-w-xl text-sm leading-relaxed text-white/65 md:text-[15px]">
            {item.overview || 'No synopsis available yet.'}
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button type="button" onClick={onPlay} className="btn-primary px-7">
              <Play size={17} fill="currentColor" /> Play
            </button>
            <Link to={`/title/${item.media_type}/${item.id}`} className="btn-ghost">
              <Info size={17} /> More info
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}

function HeroSkeleton() {
  return (
    <div className="mx-auto flex min-h-[62vh] max-w-[1800px] flex-col justify-end px-4 pb-24 pt-28 md:min-h-[76vh] md:px-10 md:pb-32">
      <div className="w-full max-w-2xl space-y-4">
        <div className="h-3 w-32 animate-pulse rounded bg-white/10" />
        <div className="h-14 w-3/4 animate-pulse rounded-lg bg-white/10" />
        <div className="h-4 w-1/2 animate-pulse rounded bg-white/10" />
        <div className="h-16 w-full animate-pulse rounded bg-white/[0.07]" />
        <div className="h-11 w-40 animate-pulse rounded-full bg-white/10" />
      </div>
    </div>
  )
}

