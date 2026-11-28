import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Loader2, SlidersHorizontal } from 'lucide-react'
import { discover, getGenres } from '../lib/tmdb'
import type { MediaSummary, MediaType } from '../lib/types'
import { MediaCard } from '../components/MediaCard'
import { Spinner } from '../components/Feedback'
import { TmdbNotice } from '../components/TmdbNotice'

const SORTS: { value: string; label: string }[] = [
  { value: 'popularity.desc', label: 'Most popular' },
  { value: 'vote_average.desc', label: 'Highest rated' },
  { value: 'vote_count.desc', label: 'Most watched' },
]

export function BrowsePage() {
  const [params, setParams] = useSearchParams()
  const type = (params.get('type') === 'tv' ? 'tv' : 'movie') as MediaType
  const genreParam = params.get('genre')
  const genre = genreParam ? Number(genreParam) : undefined
  const sort = params.get('sort') ?? 'popularity.desc'

  const [genres, setGenres] = useState<{ id: number; name: string }[]>([])
  const [items, setItems] = useState<MediaSummary[] | null>(null)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [loadingMore, setLoadingMore] = useState(false)
  const requestId = useRef(0)

  useEffect(() => {
    getGenres(type).then(setGenres)
  }, [type])

  useEffect(() => {
    const id = ++requestId.current
    setItems(null)
    setPage(1)
    discover({ type, genre, sort, page: 1 }).then(({ items: first, totalPages: total }) => {
      if (requestId.current !== id) return
      setItems(first)
      setTotalPages(total)
    })
  }, [type, genre, sort])

  const loadMore = async () => {
    if (loadingMore || page >= totalPages) return
    const nextPage = page + 1
    setLoadingMore(true)
    const id = requestId.current
    try {
      const { items: more } = await discover({ type, genre, sort, page: nextPage })
      if (requestId.current !== id) return
      setItems((current) => [...(current ?? []), ...more])
      setPage(nextPage)
    } finally {
      setLoadingMore(false)
    }
  }

  const update = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace: true })
  }

  return (
    <div className="mx-auto max-w-[1800px] px-4 pb-24 pt-28 md:px-10 md:pt-32">
      <div className="flex flex-col gap-6">
        <div>
          <p className="text-[11px] uppercase tracking-[0.28em] text-accent">Library</p>
          <h1 className="mt-2 font-display text-4xl tracking-tight text-white md:text-5xl">
            {type === 'movie' ? 'Films' : 'Series'}
          </h1>
        </div>

        <TmdbNotice />

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-full border border-white/10 bg-white/[0.04] p-1">
            {(['movie', 'tv'] as MediaType[]).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => update({ type: value, genre: undefined })}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  type === value ? 'bg-white text-black' : 'text-white/55 hover:text-white'
                }`}
              >
                {value === 'movie' ? 'Films' : 'Series'}
              </button>
            ))}
          </div>

          <div className="relative ml-auto">
            <SlidersHorizontal
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/35"
            />
            <select
              value={sort}
              onChange={(event) => update({ sort: event.target.value })}
              className="appearance-none rounded-full border border-white/10 bg-ink-850 py-2 pl-8 pr-8 text-xs font-semibold text-white/70 outline-none focus:border-accent/50"
            >
              {SORTS.map((option) => (
                <option key={option.value} value={option.value} className="bg-ink-850">
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
          <button
            type="button"
            onClick={() => update({ genre: undefined })}
            className={`whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
              !genre
                ? 'border-accent bg-accent text-white'
                : 'border-white/10 text-white/55 hover:border-white/25 hover:text-white'
            }`}
          >
            All
          </button>
          {genres.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => update({ genre: String(item.id) })}
              className={`whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                genre === item.id
                  ? 'border-accent bg-accent text-white'
                  : 'border-white/10 text-white/55 hover:border-white/25 hover:text-white'
              }`}
            >
              {item.name}
            </button>
          ))}
        </div>
      </div>

      {!items ? (
        <Spinner label="Fetching the catalogue" />
      ) : items.length === 0 ? (
        <div className="py-24 text-center text-sm text-white/40">
          Nothing in this corner of the library yet.
        </div>
      ) : (
        <>
          <div className="mt-10 grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 md:grid-cols-4 md:gap-x-4 lg:grid-cols-6 xl:grid-cols-7">
            {items.map((item) => (
              <MediaCard key={`${item.media_type}_${item.id}`} item={item} showMeta />
            ))}
          </div>

          {page < totalPages ? (
            <div className="mt-12 flex justify-center">
              <button type="button" onClick={loadMore} disabled={loadingMore} className="btn-ghost px-8">
                {loadingMore ? <Loader2 size={16} className="animate-spin" /> : null}
                {loadingMore ? 'Loading' : 'Load more'}
              </button>
            </div>
          ) : null}
        </>
      )}
    </div>
  )
}
