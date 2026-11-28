import { useState } from 'react'
import { imageUrl } from '../lib/tmdb'
import type { MediaSummary } from '../lib/types'

function hue(id: number): number {
  return (id * 47) % 360
}

export function Poster({
  item,
  size = 'w342',
  className = '',
  rounded = 'rounded-xl',
}: {
  item: MediaSummary
  size?: string
  className?: string
  rounded?: string
}) {
  const [failed, setFailed] = useState(false)
  const src = imageUrl(item.poster_path, size)
  const words = item.title.split(/\s+/).filter(Boolean)
  const initials =
    words.length > 1 ? `${words[0][0]}${words[words.length - 1][0]}` : (words[0]?.[0] ?? '')

  if (!src || failed) {
    return (
      <div
        className={`relative flex h-full w-full items-center justify-center overflow-hidden ${rounded} ${className}`}
        style={{
          background: `linear-gradient(150deg, hsl(${hue(item.id)} 34% 22%), hsl(${(hue(item.id) + 40) % 360} 30% 11%))`,
        }}
      >
        <div className="absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_30%_20%,rgba(255,255,255,.35),transparent_55%)]" />
        <span className="relative px-3 text-center font-display text-2xl leading-none text-white/80">
          {initials || '—'}
        </span>
        <span className="absolute bottom-2 left-0 right-0 px-2 text-center text-[10px] font-medium leading-tight text-white/55">
          {item.title}
        </span>
      </div>
    )
  }

  return (
    <img
      src={src}
      alt={item.title}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={`h-full w-full object-cover ${rounded} ${className}`}
    />
  )
}
