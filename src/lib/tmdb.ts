import { hasTmdb, tmdbKey, tmdbRegion, tmdbToken } from './config'
import { mockDetail, mockGenres, mockMovies, mockSummaries, mockTv } from './mock'
import type {
  MediaDetail,
  MediaSummary,
  MediaType,
  RowData,
  Season,
} from './types'

const BASE = 'https://api.themoviedb.org/3'

export const IMG_BASE = 'https://image.tmdb.org/t/p'

export function imageUrl(path: string | null | undefined, size = 'w500'): string | null {
  return path ? `${IMG_BASE}/${size}${path}` : null
}

type Params = Record<string, string | number | boolean | undefined>

const cache = new Map<string, unknown>()

async function request<T>(path: string, params: Params = {}): Promise<T> {
  const url = new URL(BASE + path)
  if (tmdbKey && !tmdbToken) url.searchParams.set('api_key', tmdbKey)
  url.searchParams.set('language', 'en-US')
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') url.searchParams.set(k, String(v))
  }
  const cacheKey = url.toString()
  if (cache.has(cacheKey)) return cache.get(cacheKey) as T

  const headers: Record<string, string> = { accept: 'application/json' }
  if (tmdbToken) headers.Authorization = `Bearer ${tmdbToken}`

  const res = await fetch(url.toString(), { headers })
  if (!res.ok) throw new Error(`TMDB ${res.status} on ${path}`)
  const data = (await res.json()) as T
  cache.set(cacheKey, data)
  return data
}

function normalise(raw: any, fallbackType: MediaType): MediaSummary {
  return {
    id: raw.id,
    media_type: (raw.media_type as MediaType) ?? fallbackType,
    title: raw.title ?? raw.name ?? 'Untitled',
    poster_path: raw.poster_path ?? null,
    backdrop_path: raw.backdrop_path ?? null,
    overview: raw.overview ?? '',
    vote_average: raw.vote_average ?? 0,
    release_date: raw.release_date,
    first_air_date: raw.first_air_date,
    genre_ids: raw.genre_ids ?? [],
  }
}

function clean(list: any[] | undefined, type: MediaType): MediaSummary[] {
  return (list ?? [])
    .filter((item) => item && item.id && (item.media_type ? item.media_type !== 'person' : true))
    .map((item) => normalise(item, type))
}

async function safe<T>(work: () => Promise<T>, fallback: T): Promise<T> {
  if (!hasTmdb) return fallback
  try {
    return await work()
  } catch (err) {
    console.warn('[tmdb]', err)
    return fallback
  }
}

export async function getTrending(): Promise<MediaSummary[]> {
  return safe(async () => {
    const data = await request<{ results: any[] }>('/trending/all/week', { region: tmdbRegion })
    return clean(data.results, 'movie')
  }, mockSummaries)
}

export async function getPopular(type: MediaType): Promise<MediaSummary[]> {
  return safe(async () => {
    const data = await request<{ results: any[] }>(`/${type}/popular`, { region: tmdbRegion })
    return clean(data.results, type)
  }, type === 'movie' ? mockMovies : mockTv)
}

export async function getTopRated(type: MediaType): Promise<MediaSummary[]> {
  const fallback = type === 'movie' ? [...mockMovies].reverse() : [...mockTv].reverse()
  return safe(async () => {
    const data = await request<{ results: any[] }>(`/${type}/top_rated`, { region: tmdbRegion })
    return clean(data.results, type)
  }, fallback)
}

export async function getNowPlaying(): Promise<MediaSummary[]> {
  return safe(async () => {
    const data = await request<{ results: any[] }>('/movie/now_playing', { region: tmdbRegion })
    return clean(data.results, 'movie')
  }, [...mockMovies].sort((a, b) => (yearOf(b) || '').localeCompare(yearOf(a) || '')))
}

export async function getAnime(): Promise<MediaSummary[]> {
  return safe(async () => {
    const data = await request<{ results: any[] }>('/discover/tv', {
      with_genres: '16',
      with_original_language: 'ja',
      sort_by: 'popularity.desc',
      without_keywords: '210024',
    })
    return clean(data.results, 'tv')
  }, mockTv.filter((t) => (t.genre_ids ?? []).includes(16)))
}

export async function discover(params: {
  type: MediaType
  genre?: number
  sort?: string
  page?: number
}): Promise<{ items: MediaSummary[]; totalPages: number }> {
  const { type, genre, sort = 'popularity.desc', page = 1 } = params
  const fallbackItems = (type === 'movie' ? mockMovies : mockTv).filter((m) =>
    genre ? (m.genre_ids ?? []).includes(genre) : true,
  )
  return safe(
    async () => {
      const data = await request<{ results: any[]; total_pages: number }>(`/discover/${type}`, {
        with_genres: genre,
        sort_by: sort,
        page,
        region: tmdbRegion,
        include_adult: false,
        'vote_count.gte': page === 1 ? 25 : 0,
      })
      return { items: clean(data.results, type), totalPages: data.total_pages ?? 1 }
    },
    { items: page === 1 ? fallbackItems : [], totalPages: 1 },
  )
}

export async function searchMulti(query: string): Promise<MediaSummary[]> {
  const q = query.trim()
  if (!q) return []
  return safe(
    async () => {
      const data = await request<{ results: any[] }>('/search/multi', {
        query: q,
        include_adult: false,
      })
      return clean(
        data.results.filter((r) => r.media_type === 'movie' || r.media_type === 'tv'),
        'movie',
      )
    },
    mockSummaries.filter((m) => m.title.toLowerCase().includes(q.toLowerCase())),
  )
}

const detailCache = new Map<string, MediaDetail>()

export async function getDetail(type: MediaType, id: number): Promise<MediaDetail> {
  const key = `${type}:${id}`
  if (detailCache.has(key)) return detailCache.get(key)!

  const result = await safe<MediaDetail>(
    async () => {
      const raw = await request<any>(`/${type}/${id}`, {
        append_to_response: 'credits,similar,external_ids',
      })
      const detail: MediaDetail = {
        ...normalise(raw, type),
        runtime: raw.runtime,
        number_of_seasons: raw.number_of_seasons,
        number_of_episodes: raw.number_of_episodes,
        status: raw.status,
        tagline: raw.tagline,
        genres: raw.genres ?? [],
        credits: { cast: (raw.credits?.cast ?? []).slice(0, 12) },
        seasons: (raw.seasons ?? [])
          .filter((s: any) => s.season_number > 0)
          .map((s: any) => ({
            id: s.id,
            season_number: s.season_number,
            name: s.name,
            episode_count: s.episode_count,
          })),
        similar: clean((raw.similar?.results ?? []).slice(0, 14), type),
        imdb_id: raw.external_ids?.imdb_id ?? raw.imdb_id ?? null,
      }
      return detail
    },
    mockDetail(type, id),
  )

  detailCache.set(key, result)
  return result
}

export async function getSeasonEpisodes(
  type: MediaType,
  id: number,
  seasonNumber: number,
): Promise<Season | null> {
  return safe<Season | null>(
    async () => {
      const raw = await request<any>(`/${type}/${id}/season/${seasonNumber}`)
      return {
        id: raw.id,
        season_number: raw.season_number,
        name: raw.name,
        episode_count: raw.episodes?.length ?? 0,
        episodes: (raw.episodes ?? []).map((e: any) => ({
          id: e.id,
          episode_number: e.episode_number,
          name: e.name ?? `Episode ${e.episode_number}`,
          overview: e.overview ?? '',
          still_path: e.still_path ?? null,
          runtime: e.runtime,
          air_date: e.air_date,
        })),
      }
    },
    mockDetail(type, id).seasons?.find((s) => s.season_number === seasonNumber) ?? null,
  )
}

export async function getGenres(type: MediaType): Promise<{ id: number; name: string }[]> {
  return safe(
    async () => {
      const data = await request<{ genres: { id: number; name: string }[] }>(`/genre/${type}/list`)
      return data.genres
    },
    mockGenres[type],
  )
}

export function yearOf(item: MediaSummary): string {
  const date = item.release_date || item.first_air_date
  return date ? date.slice(0, 4) : ''
}

export function ratingOf(item: MediaSummary): string {
  return item.vote_average ? item.vote_average.toFixed(1) : '—'
}

export async function getHomeRows(): Promise<RowData[]> {
  const [trending, popularMovies, topMovies, popularTv, anime, nowPlaying] = await Promise.all([
    getTrending(),
    getPopular('movie'),
    getTopRated('movie'),
    getPopular('tv'),
    getAnime(),
    getNowPlaying(),
  ])

  return [
    { key: 'trending', title: 'Trending this week', items: trending },
    { key: 'new', title: 'New in cinemas', items: nowPlaying },
    { key: 'movies', title: 'Popular films', items: popularMovies },
    { key: 'top', title: 'Top rated films', items: topMovies },
    { key: 'tv', title: 'Series to sink into', items: popularTv },
    { key: 'anime', title: 'Anime', items: anime },
  ].filter((row) => row.items.length > 0)
}

export function dedupeRows(rows: RowData[]): RowData[] {
  // Dedupe inside a row only. Deduping across rows emptied every row after the
  // first whenever the source lists overlapped (which they always do in fallback mode).
  return rows.map((row) => {
    const seen = new Set<string>()
    return {
      ...row,
      items: row.items.filter((item) => {
        const key = `${item.media_type}:${item.id}`
        if (seen.has(key)) return false
        seen.add(key)
        return true
      }),
    }
  })
}
