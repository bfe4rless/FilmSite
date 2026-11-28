import type { MediaDetail, MediaSummary, Season } from './types'

/**
 * Offline fallback catalogue. Used only when no TMDB API key is configured, so the
 * interface is still clickable before the keys are dropped in. Every id is a real
 * TMDB id, which means the player works against these entries too.
 */
type Seed = {
  id: number
  type: 'movie' | 'tv'
  title: string
  year: number
  rating: number
  overview: string
  genres: number[]
}

const seeds: Seed[] = [
  {
    id: 550,
    type: 'movie',
    title: 'Fight Club',
    year: 1999,
    rating: 8.4,
    overview:
      'An office worker sleepwalking through his own life meets a soap salesman with a plan for waking the world up.',
    genres: [18, 53],
  },
  {
    id: 27205,
    type: 'movie',
    title: 'Inception',
    year: 2010,
    rating: 8.4,
    overview:
      'A thief who steals secrets from dreams is offered one last job: plant an idea instead of taking one.',
    genres: [28, 878, 12],
  },
  {
    id: 155,
    type: 'movie',
    title: 'The Dark Knight',
    year: 2008,
    rating: 8.5,
    overview:
      'A masked anarchist pushes a city and its guardian to the edge of what either is willing to become.',
    genres: [28, 80, 18],
  },
  {
    id: 680,
    type: 'movie',
    title: 'Pulp Fiction',
    year: 1994,
    rating: 8.5,
    overview:
      'Two hitmen, a boxer, a gangster and his wife collide across a day that refuses to stay in order.',
    genres: [80, 53],
  },
  {
    id: 13,
    type: 'movie',
    title: 'Forrest Gump',
    year: 1994,
    rating: 8.5,
    overview:
      'A kind man with no plan keeps walking straight through the middle of American history.',
    genres: [35, 18, 10749],
  },
  {
    id: 603,
    type: 'movie',
    title: 'The Matrix',
    year: 1999,
    rating: 8.2,
    overview:
      'A programmer discovers the world is a tenant agreement, and someone is about to break the lease.',
    genres: [28, 878],
  },
  {
    id: 238,
    type: 'movie',
    title: 'The Godfather',
    year: 1972,
    rating: 8.7,
    overview:
      'The youngest son of a crime family tries to stay out of the business, then discovers the business is the family.',
    genres: [18, 80],
  },
  {
    id: 424,
    type: 'movie',
    title: "Schindler's List",
    year: 1993,
    rating: 8.6,
    overview: 'A profiteer builds a factory and quietly turns it into a refuge.',
    genres: [18, 36, 10752],
  },
  {
    id: 129,
    type: 'movie',
    title: 'Spirited Away',
    year: 2001,
    rating: 8.5,
    overview: 'A girl takes a job in a bathhouse for spirits to buy back her parents.',
    genres: [16, 14, 10751],
  },
  {
    id: 157336,
    type: 'movie',
    title: 'Interstellar',
    year: 2014,
    rating: 8.4,
    overview:
      'A former pilot leaves his daughter on a dying world to look for another one.',
    genres: [12, 18, 878],
  },
  {
    id: 496243,
    type: 'movie',
    title: 'Parasite',
    year: 2019,
    rating: 8.5,
    overview:
      'A struggling family talks its way into the household of a wealthy one, one small lie at a time.',
    genres: [35, 53, 18],
  },
  {
    id: 872585,
    type: 'movie',
    title: 'Oppenheimer',
    year: 2023,
    rating: 8.1,
    overview: 'The man who built the bomb spends the rest of his life arguing about it.',
    genres: [18, 36],
  },
  {
    id: 76600,
    type: 'movie',
    title: 'Avatar: The Way of Water',
    year: 2022,
    rating: 7.6,
    overview:
      'A family that was built for the forest learns to breathe underwater and fight there too.',
    genres: [878, 12, 28],
  },
  {
    id: 872906,
    type: 'movie',
    title: 'Jawan',
    year: 2023,
    rating: 7.2,
    overview: 'A vigilante with a crew and a grudge takes on the machinery that made him.',
    genres: [28, 53, 80],
  },
  {
    id: 693134,
    type: 'movie',
    title: 'Dune: Part Two',
    year: 2024,
    rating: 8.2,
    overview:
      'An exile becomes a legend faster than he can decide whether he wants to be one.',
    genres: [878, 12],
  },
  {
    id: 1184918,
    type: 'movie',
    title: 'The Wild Robot',
    year: 2024,
    rating: 8.4,
    overview: 'A machine washes ashore, learns to be a parent, and refuses to stop being one.',
    genres: [16, 878, 10751],
  },
  {
    id: 1399,
    type: 'tv',
    title: 'Game of Thrones',
    year: 2011,
    rating: 8.4,
    overview:
      'Nine families argue over a chair while the actual problem walks south.',
    genres: [10765, 18, 10759],
  },
  {
    id: 1396,
    type: 'tv',
    title: 'Breaking Bad',
    year: 2008,
    rating: 8.9,
    overview:
      'A chemistry teacher gets a terminal diagnosis and an idea about how to pay for it.',
    genres: [18, 80],
  },
  {
    id: 66732,
    type: 'tv',
    title: 'Stranger Things',
    year: 2016,
    rating: 8.6,
    overview:
      'A missing boy, a girl with a shaved head, and a town with a very bad basement.',
    genres: [10765, 9648, 10759],
  },
  {
    id: 2316,
    type: 'tv',
    title: 'The Office',
    year: 2005,
    rating: 8.6,
    overview: 'A paper company in Scranton, documented one uncomfortable silence at a time.',
    genres: [35],
  },
  {
    id: 94605,
    type: 'tv',
    title: 'Arcane',
    year: 2021,
    rating: 8.7,
    overview: 'Two sisters end up on opposite sides of a city that was never fair to begin with.',
    genres: [16, 10765, 10759],
  },
  {
    id: 60059,
    type: 'tv',
    title: 'Better Call Saul',
    year: 2015,
    rating: 8.7,
    overview: 'A small-time lawyer with big plans slowly becomes the man nobody should call.',
    genres: [80, 18],
  },
  {
    id: 87108,
    type: 'tv',
    title: 'Chernobyl',
    year: 2019,
    rating: 8.7,
    overview: 'A reactor fails, a state lies, and a few people refuse to let the lie stand.',
    genres: [18, 10768],
  },
  {
    id: 60625,
    type: 'tv',
    title: 'Rick and Morty',
    year: 2013,
    rating: 8.7,
    overview:
      'A scientist drags his grandson across infinite universes, mostly to avoid therapy.',
    genres: [16, 35, 10765],
  },
  {
    id: 94997,
    type: 'tv',
    title: 'House of the Dragon',
    year: 2022,
    rating: 8.4,
    overview: 'Two hundred years earlier, the same family finds a new way to ruin everything.',
    genres: [10765, 18, 10759],
  },
  {
    id: 100088,
    type: 'tv',
    title: 'The Last of Us',
    year: 2023,
    rating: 8.6,
    overview: 'A smuggler escorts an immune girl across a country that has stopped being one.',
    genres: [18, 10765],
  },
  {
    id: 71446,
    type: 'tv',
    title: 'Money Heist',
    year: 2017,
    rating: 8.2,
    overview: 'A planner in a mask assembles eight strangers and one very long con.',
    genres: [80, 18],
  },
  {
    id: 95479,
    type: 'tv',
    title: 'Jujutsu Kaisen',
    year: 2020,
    rating: 8.6,
    overview: 'A student swallows something he should not have and becomes a problem for everyone.',
    genres: [16, 10759, 10765],
  },
]

/**
 * Real TMDB poster paths for the offline sample. These are public image paths, not API
 * responses, so the fallback catalogue looks like the real thing before a key is added.
 */
const POSTERS: Record<number, string> = {
  550: '/jSziioSwPVrOy9Yow3XhWIBDjq1.jpg',
  27205: '/xlaY2zyzMfkhk0HSC5VUwzoZPU1.jpg',
  155: '/qJ2tW6WMUDux911r6m7haRef0WH.jpg',
  680: '/vQWk5YBFWF4bZaofAbv0tShwBvQ.jpg',
  13: '/Cw4hIUIAmSYfK9QfaUW5igp9La.jpg',
  603: '/dXNAPwY7VrqMAo51EKhhCJfaGb5.jpg',
  238: '/3bhkrj58Vtu7enYsRolD1fZdja1.jpg',
  424: '/sF1U4EUQS8YHUYjNl3pMGNIQyr0.jpg',
  129: '/jUo8cNmU400WtZiJss45HNXlQ2e.jpg',
  157336: '/yQvGrMoipbRoddT0ZR8tPoR7NfX.jpg',
  496243: '/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg',
  872585: '/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg',
  76600: '/t6HIqrRAclMCA60NsSmeqe9RmNV.jpg',
  872906: '/jFt1gS4BGHlK8xt76Y81Alp4dbt.jpg',
  693134: '/6izwz7rsy95ARzTR3poZ8H6c5pp.jpg',
  1184918: '/wTnV3PCVW5O92JMrFvvrRcV39RU.jpg',
  1399: '/1XS1oqL89opfnbLl8WnZY1O1uJx.jpg',
  1396: '/anFx9aTOOYqgS3v7x3R84Kz67ly.jpg',
  66732: '/uOOtwVbSr4QDjAGIifLDwpb2Pdl.jpg',
  2316: '/7DJKHzAi83BmQrWLrYYOqcoKfhR.jpg',
  94605: '/87C0wecB8bHb1PsrKBI4kJiEkgV.jpg',
  60059: '/fC2HDm5t0kHl7mTm7jxMR31b7by.jpg',
  87108: '/hlLXt2tOPT6RRnjiUmoxyG1LTFi.jpg',
  60625: '/owhkU6KRqdXoUQpjV8uyZGPtX58.jpg',
  94997: '/7V0Ebks0GgpKvQ7QbLAIdX5dos4.jpg',
  100088: '/dmo6TYuuJgaYinXBPjrgG9mB5od.jpg',  71446: '/reEMJA1uzscCbkpeRJeTT2bjqUp.jpg',
  95479: '/fHpKWq9ayzSk8nSwqRuaAUemRKh.jpg',
}

const BACKDROPS: Record<number, string> = {
  550: '/c6OLXfKAk5BKeR6broC8pYiCquX.jpg',
  155: '/cfT29Im5VDvjE0RpyKOSdCKZal7.jpg',
  680: '/suaEOtk1N1sgg2MTM7oZd2cfVp3.jpg',
  603: '/tlm8UkiQsitc8rSuIAscQDCnP8d.jpg',
  238: '/ejdD20cdHNFAYAN2DlqPToXKyzx.jpg',
  424: '/zb6fM1CX41D9rF9hdgclu0peUmy.jpg',
  129: '/dyJvKsNs2KP8qQnAXbRwDjblViy.jpg',
  157336: '/8sNiAPPYU14PUepFNeSNGUTiHW.jpg',
  496243: '/TU9NIjwzjoKPwQHoHshkFcQUCG.jpg',
  76600: '/8rpDcsfLJypbO6vREc0547VKqEv.jpg',
  872906: '/5LtSjMNw6j3LkG29Oa4O0iY5U8.jpg',
  1184918: '/1pmXyN3sKeYoUhu5VBZiDU4BX21.jpg',
  1399: '/zZqpAXxVSBtxV9qPBcscfXBcL2w.jpg',
  1396: '/tsRy63Mu5cu8etL1X7ZLyf7UP1M.jpg',
  66732: '/9P4IIMYY3HifqeruZq0ZZ9g7YUi.jpg',
  2316: '/9vMzIrMIncPmtalcxh1MOrgcE6C.jpg',
  60059: '/rfxryDIv8huejujg4JueDJx8zCz.jpg',
  87108: '/900tHlUYUkp7Ol04XFSoAaEIXcT.jpg',
  95479: '/gmECX1DvFgdUPjtio2zaL8BPYPu.jpg',
  27205: '/8ZTVqvKDQ8emSGUEMjsS4yHAwrp.jpg',
  13: '/66Kn4XWhkuPkJxOJyPEx4U2CUfN.jpg',
  872585: '/neeNHeXjMF5fXoCJRsOmkNGC7q.jpg',
  693134: '/eZ239CUp1d6OryZEBPnO2n87gMG.jpg',
  94605: '/5cvnxEHT3e39DvT6ARw4GNCFrB0.jpg',
  94997: '/577eXC8wFQT0eUrJcgznSiFPRmk.jpg',
  100088: '/lY2DhbA7Hy44fAKddr06UrXWWaQ.jpg',
  71446: '/xGexTKCJDkl12dTW4YCBDXWb1AD.jpg',
}

function toSummary(seed: Seed): MediaSummary {
  return {
    id: seed.id,
    media_type: seed.type,
    title: seed.title,
    poster_path: POSTERS[seed.id] ?? null,
    backdrop_path: BACKDROPS[seed.id] ?? null,
    overview: seed.overview,
    vote_average: seed.rating,
    release_date: seed.type === 'movie' ? `${seed.year}-01-01` : undefined,
    first_air_date: seed.type === 'tv' ? `${seed.year}-01-01` : undefined,
    genre_ids: seed.genres,
  }
}

export const mockSummaries: MediaSummary[] = seeds.map(toSummary)

export const mockMovies = mockSummaries.filter((m) => m.media_type === 'movie')
export const mockTv = mockSummaries.filter((m) => m.media_type === 'tv')

function mockSeasons(): Season[] {
  return [1, 2].map((n) => ({
    id: 9000 + n,
    season_number: n,
    name: `Season ${n}`,
    episode_count: 8,
    episodes: Array.from({ length: 8 }, (_, i) => ({
      id: 90000 + n * 100 + i,
      episode_number: i + 1,
      name: `Episode ${i + 1}`,
      overview: 'Episode synopsis becomes available once the TMDB key is connected.',
      still_path: null,
      runtime: 48,
    })),
  }))
}

export function mockDetail(type: 'movie' | 'tv', id: number): MediaDetail {
  const seed = seeds.find((s) => s.id === id && s.type === type) ?? seeds.find((s) => s.id === id)
  const base = seed ? toSummary(seed) : null
  if (!base) {
    return {
      id,
      media_type: type,
      title: 'Unknown title',
      poster_path: null,
      backdrop_path: null,
      overview: 'This title is not in the offline fallback list. Add a TMDB key to load it.',
      vote_average: 0,
      genres: [],
      credits: { cast: [] },
      similar: [],
      seasons: type === 'tv' ? mockSeasons() : undefined,
    }
  }
  return {
    ...base,
    runtime: type === 'movie' ? 128 : undefined,
    number_of_seasons: type === 'tv' ? 2 : undefined,
    number_of_episodes: type === 'tv' ? 16 : undefined,
    status: 'Released',
    tagline: '',
    genres: (base.genre_ids ?? []).map((gid) => ({ id: gid, name: genreName(gid) })),
    credits: { cast: [] },
    similar: mockSummaries
      .filter((m) => m.media_type === type && m.id !== id)
      .slice(0, 8),
    seasons: type === 'tv' ? mockSeasons() : undefined,
    imdb_id: null,
  }
}

const GENRES: Record<number, string> = {
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10402: 'Music',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Science Fiction',
  10770: 'TV Movie',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
  10759: 'Action & Adventure',
  10762: 'Kids',
  10763: 'News',
  10764: 'Reality',
  10765: 'Sci-Fi & Fantasy',
  10766: 'Soap',
  10767: 'Talk',
  10768: 'War & Politics',
}

function genreName(id: number): string {
  return GENRES[id] ?? 'Drama'
}

export const mockGenres = {
  movie: Object.entries(GENRES)
    .filter(([id]) => Number(id) < 10000)
    .map(([id, name]) => ({ id: Number(id), name })),
  tv: Object.entries(GENRES)
    .filter(([id]) => Number(id) >= 10000 || [16, 35, 80, 18, 9648].includes(Number(id)))
    .map(([id, name]) => ({ id: Number(id), name })),
}
