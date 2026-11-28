import { ExternalLink } from 'lucide-react'
import { hasTmdb } from '../lib/config'

export function TmdbNotice() {
  if (hasTmdb) return null
  return (
    <div className="rounded-xl border border-accent/25 bg-accent/[0.07] px-4 py-3 text-xs leading-relaxed text-accent-soft">
      <p className="text-[13px] font-semibold text-accent">
        No TMDB key — showing a 28-title offline sample with real artwork.
      </p>
      <p className="mt-1">
        Add <code className="text-white/80">VITE_TMDB_API_KEY</code> to{' '}
        <code className="text-white/80">.env</code> and restart to swap the sample for the full
        catalogue — thousands of films and series, searchable, all playable.
      </p>
      <a
        href="https://www.themoviedb.org/settings/api"
        target="_blank"
        rel="noreferrer"
        className="mt-1.5 inline-flex items-center gap-1 font-semibold underline underline-offset-2 hover:text-accent"
      >
        Get a free key <ExternalLink size={11} />
      </a>
    </div>
  )
}
