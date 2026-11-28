import { ACCENT, SITE_NAME } from './config'
import type { MediaType } from './types'

export type PlayerServer = 'vidstuck' | 'vidy' | 'vidsrc' | 'vidlink' | 'vidsrcxyz'

export const PLAYER_SERVERS: { id: PlayerServer; label: string; host: string }[] = [
  { id: 'vidstuck', label: 'Main', host: 'vidstuck.cc' },
  { id: 'vidlink', label: 'Alt 1', host: 'vidlink.pro' },
  { id: 'vidsrcxyz', label: 'Alt 2', host: 'vidsrc.xyz' },
  { id: 'vidy', label: 'Alt 3', host: 'vidy.st' },
  { id: 'vidsrc', label: 'Backup', host: 'vidsrc.sh' },
]

export const PLAYER_ALLOW =
  'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen'

export interface PlayerOptions {
  server: PlayerServer
  type: MediaType
  id: number
  season?: number
  episode?: number
  startAt?: number
  branding?: string
  color?: string
}

export function buildPlayerUrl({
  server,
  type,
  id,
  season = 1,
  episode = 1,
  startAt = 0,
  branding = SITE_NAME,
  color = ACCENT,
}: PlayerOptions): string {
  const branded = encodeURIComponent(branding)
  const start = Math.max(0, Math.floor(startAt))

  if (server === 'vidlink') {
    const base =
      type === 'tv'
        ? `https://vidlink.pro/tv/${id}/${season}/${episode}`
        : `https://vidlink.pro/movie/${id}`
    const params = new URLSearchParams({
      primaryColor: color,
      autoplay: 'true',
      title: 'false',
      poster: 'false',
    })
    return `${base}?${params.toString()}`
  }

  if (server === 'vidsrcxyz') {
    const params = new URLSearchParams({ tmdb: String(id), color })
    if (type === 'tv') {
      params.set('season', String(season))
      params.set('episode', String(episode))
    }
    return `https://vidsrc.xyz/embed/${type}?${params.toString()}`
  }

  if (server === 'vidy') {
    const base = `https://vidy.st/${type}/${id}`
    const path = type === 'tv' ? `${base}/${season}/${episode}` : base
    const params = new URLSearchParams({ color })
    if (start > 0) params.set('start', String(start))
    return `${path}?${params.toString()}`
  }

  if (server === 'vidsrc') {
    const base = `https://vidsrc.sh/embed/${type}/${id}`
    const params = new URLSearchParams({ color: `#${color}` })
    if (type === 'tv') {
      params.set('season', String(season))
      params.set('episode', String(episode))
    }
    if (start > 0) params.set('t', String(start))
    return `${base}?${params.toString()}`
  }

  // vidstuck.cc — the documented embed format
  const base =
    type === 'tv'
      ? `https://vidstuck.cc/embed/tv/${id}/${season}/${episode}`
      : `https://vidstuck.cc/embed/movie/${id}`
  const params = new URLSearchParams({ branding: branded, color })
  if (start > 0) params.set('start', String(start))
  return `${base}?${params.toString()}`
}

export interface PlayerProgress {
  id: number
  type: MediaType
  progress: number
  timestamp: number
  duration: number
  season?: number
  episode?: number
}

/** The embed posts a JSON string with id/type/progress/timestamp/duration/season/episode. */
export function parsePlayerMessage(raw: unknown): PlayerProgress | null {
  let data: any = raw
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw)
    } catch {
      return null
    }
  }
  if (!data || typeof data !== 'object') return null
  if (data.key === 'player-config') return null

  const id = Number(data.id ?? data.tmdb_id ?? data.mediaId)
  const type = (data.type ?? data.media_type) as MediaType | undefined
  if (!Number.isFinite(id) || (type !== 'movie' && type !== 'tv')) return null
  if (data.timestamp === undefined && data.progress === undefined) return null

  const timestamp = Number(data.timestamp ?? data.currentTime ?? 0)
  const duration = Number(data.duration ?? 0)
  const progress =
    typeof data.progress === 'number'
      ? data.progress
      : duration > 0
        ? (timestamp / duration) * 100
        : 0

  return {
    id,
    type,
    progress,
    timestamp,
    duration,
    season: data.season !== undefined ? Number(data.season) : undefined,
    episode: data.episode !== undefined ? Number(data.episode) : undefined,
  }
}
