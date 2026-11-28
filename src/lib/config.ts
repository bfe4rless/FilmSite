const env = import.meta.env

export const SITE_NAME = (env.VITE_SITE_NAME as string | undefined)?.trim() || 'TroasFilms'
export const ACCENT = (env.VITE_ACCENT as string | undefined)?.trim() || '398cff'

export const firebaseConfig = {
  apiKey: (env.VITE_FIREBASE_API_KEY as string | undefined)?.trim() || '',
  authDomain: (env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined)?.trim() || '',
  projectId: (env.VITE_FIREBASE_PROJECT_ID as string | undefined)?.trim() || '',
  storageBucket: (env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined)?.trim() || '',
  messagingSenderId: (env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined)?.trim() || '',
  appId: (env.VITE_FIREBASE_APP_ID as string | undefined)?.trim() || '',
}

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.appId,
)

export const tmdbKey = (env.VITE_TMDB_API_KEY as string | undefined)?.trim() || ''
export const tmdbToken = (env.VITE_TMDB_READ_TOKEN as string | undefined)?.trim() || ''
export const hasTmdb = Boolean(tmdbKey || tmdbToken)

/**
 * Where the resolver API lives. Empty means same origin (the Node server serves both).
 * Static hosts like InfinityFree cannot run the resolver, so they point this at a Node
 * deployment instead: VITE_RESOLVE_URL=https://troas-player.onrender.com
 */
export const resolveBase = ((env.VITE_RESOLVE_URL as string | undefined)?.trim() || '').replace(/\/+$/, '')

/** United States by default; change in .env if you want a different catalog region. */
export const tmdbRegion = (env.VITE_TMDB_REGION as string | undefined)?.trim() || 'US'
