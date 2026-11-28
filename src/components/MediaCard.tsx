import { Link } from 'react-router-dom'
import { Play, Plus, Check } from 'lucide-react'
import { yearOf } from '../lib/tmdb'
import type { MediaSummary } from '../lib/types'
import { Poster } from './Poster'

export function MediaCard({
  item,
  progress,
  rank,
  showMeta = false,
  className = '',
}: {
  item: MediaSummary
  progress?: number
  rank?: number
  showMeta?: boolean
  className?: string
}) {
  return (
    <div className={`group/card relative ${className}`}>
      <Link
        to={`/title/${item.media_type}/${item.id}`}
        className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/70"
      >
        <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-ink-800 ring-1 ring-white/[0.06] transition duration-300 group-hover/card:ring-white/25">
          {rank ? (
            <span className="pointer-events-none absolute -left-3 bottom-1 z-10 select-none font-display text-[92px] leading-none text-white/85 drop-shadow-[0_4px_18px_rgba(0,0,0,0.65)]">
              {rank}
            </span>
          ) : null}

          <Poster item={item} className="transition duration-500 group-hover/card:scale-[1.04]" />

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent opacity-0 transition group-hover/card:opacity-100" />

          <div className="absolute inset-x-0 bottom-0 translate-y-2 p-3 opacity-0 transition duration-300 group-hover/card:translate-y-0 group-hover/card:opacity-100">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-black">
                <Play size={14} fill="currentColor" />
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/30 bg-black/40 text-white">
                <Plus size={14} />
              </span>
            </div>
          </div>

          {typeof progress === 'number' && progress > 0 ? (
            <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/15">
              <div
                className="h-full bg-accent"
                style={{ width: `${Math.min(100, Math.max(2, progress))}%` }}
              />
            </div>
          ) : null}
        </div>
      </Link>

      {showMeta ? (
        <div className="mt-2 space-y-0.5">
          <p className="truncate text-sm font-medium text-white/85">{item.title}</p>
          <p className="text-xs text-white/40">
            {yearOf(item) || '—'} · {item.media_type === 'movie' ? 'Film' : 'Series'}
          </p>
        </div>
      ) : null}
    </div>
  )
}

export function ListToggle({
  active,
  onClick,
}: {
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-white transition hover:border-white/30 hover:bg-white/10"
    >
      {active ? <Check size={16} /> : <Plus size={16} />}
      {active ? 'In My List' : 'My List'}
    </button>
  )
}
