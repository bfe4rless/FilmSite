export type MediaType = 'movie' | 'tv'

export interface AppUser {
  uid: string
  username: string
}

export interface Profile {
  id: string
  name: string
  color: string
  avatar?: string | null
  tint?: boolean
  createdAt: number
}

export interface MediaSummary {
  id: number
  media_type: MediaType
  title: string
  poster_path: string | null
  backdrop_path: string | null
  overview: string
  vote_average: number
  release_date?: string
  first_air_date?: string
  genre_ids?: number[]
}

export interface ListItem extends MediaSummary {
  addedAt: number
}

export interface ProgressItem extends MediaSummary {
  season?: number
  episode?: number
  timestamp: number
  duration: number
  progress: number
  updatedAt: number
}

export interface CastMember {
  id: number
  name: string
  character?: string
  profile_path: string | null
}

export interface Episode {
  id: number
  episode_number: number
  name: string
  overview: string
  still_path: string | null
  runtime?: number
  air_date?: string
}

export interface Season {
  id: number
  season_number: number
  name: string
  episode_count: number
  episodes?: Episode[]
}

export interface MediaDetail extends MediaSummary {
  runtime?: number
  number_of_seasons?: number
  number_of_episodes?: number
  status?: string
  tagline?: string
  genres?: { id: number; name: string }[]
  credits?: { cast: CastMember[] }
  seasons?: Season[]
  similar?: MediaSummary[]
  imdb_id?: string | null
}

export interface RowData {
  key: string
  title: string
  items: MediaSummary[]
}
