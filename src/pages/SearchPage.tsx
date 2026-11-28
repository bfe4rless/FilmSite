import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { SearchX } from 'lucide-react'
import { searchMulti } from '../lib/tmdb'
import type { MediaSummary } from '../lib/types'
import { MediaCard } from '../components/MediaCard'
import { SkeletonRow } from '../components/Feedback'
import { TmdbNotice } from '../components/TmdbNotice'

export function SearchPage() {
  const [params] = useSearchParams()
  const query = params.get('q')?.trim() ?? ''
  const [results, setResults] = useState<MediaSummary[] | null>(null)

  useEffect(() => {
    if (!query) {
      setResults([])
      return
    }
    let cancelled = false
    setResults(null)
    const timer = window.setTimeout(() => {
      searchMulti(query).then((items) => !cancelled && setResults(items))
    }, 180)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [query])

  return (
    <div className="mx-auto max-w-[1800px] px-4 pb-24 pt-28 md:px-10 md:pt-32">
      <p className="text-[11px] uppercase tracking-[0.28em] text-accent">Search</p>
      <h1 className="mt-2 font-display text-3xl tracking-tight text-white md:text-5xl">
        {query ? `“${query}”` : 'Find something'}
      </h1>

      <div className="mt-6">
        <TmdbNotice />
      </div>

      {results === null ? (
        <div className="mt-10">
          <SkeletonRow />
        </div>
      ) : results.length === 0 ? (
        <div className="mt-24 flex flex-col items-center gap-3 text-center text-white/40">
          <SearchX size={30} className="text-white/25" />
          <p className="text-sm">
            {query ? 'Nothing matched. Try a shorter title.' : 'Type a title in the search field above.'}
          </p>
        </div>
      ) : (
        <>
          <p className="mt-4 text-xs text-white/35">{results.length} results</p>
          <div className="mt-6 grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 md:grid-cols-4 md:gap-x-4 lg:grid-cols-6 xl:grid-cols-7">
            {results.map((item) => (
              <MediaCard key={`${item.media_type}_${item.id}`} item={item} showMeta />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
