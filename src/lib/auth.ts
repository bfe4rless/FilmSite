import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  updateProfile,
  type User,
} from 'firebase/auth'
import { isFirebaseConfigured } from './config'
import { getFirebaseAuth } from './firebase'
import type { AppUser } from './types'

/**
 * Username-only accounts.
 *
 * Firebase Auth is email-first, so each username is mapped to a synthetic address on a
 * domain we never send mail to: `name@troasfilms.local`. Nothing is ever emailed, no
 * verification step, and duplicates are rejected by Firebase itself because the address
 * is already registered.
 */
export const USERNAME_DOMAIN = 'troasfilms.local'
export const PASSWORD_MIN = 6

export function usernameToEmail(username: string): string {
  return `${username.trim().toLowerCase()}@${USERNAME_DOMAIN}`
}

export function normaliseUsername(value: string): string {
  return value.trim().toLowerCase()
}

export function validateUsername(value: string): string | null {
  const username = value.trim()
  if (username.length < 3) return 'At least 3 characters.'
  if (username.length > 20) return '20 characters maximum.'
  if (!/^[a-zA-Z0-9._-]+$/.test(username)) return 'Letters, numbers, dot, dash and underscore only.'
  return null
}

export function validatePassword(value: string): string | null {
  if (value.length < PASSWORD_MIN) return `At least ${PASSWORD_MIN} characters.`
  return null
}

export const authMode: 'firebase' | 'local' = isFirebaseConfigured ? 'firebase' : 'local'

function friendlyError(error: unknown): Error {
  const code = (error as { code?: string })?.code ?? ''
  const message = (error as Error)?.message ?? ''

  if (message.includes('CONFIGURATION_NOT_FOUND')) {
    return new Error(
      'Firebase Authentication is not set up for this project. Open Authentication → Get started, then enable Email/Password.',
    )
  }
  if (message.includes('API has not been used') || message.includes('Cloud Firestore API')) {
    return new Error(
      'Cloud Firestore is not enabled for this project. Create the database under Build → Firestore Database.',
    )
  }

  switch (code) {
    case 'auth/configuration-not-found':
      return new Error(
        'Firebase Authentication is not set up for this project. Open Authentication → Get started, then enable Email/Password.',
      )
    case 'auth/operation-not-allowed':
      return new Error(
        'Email/Password sign-in is disabled. Enable it in Firebase → Authentication → Sign-in method.',
      )
    case 'auth/email-already-in-use':
      return new Error('That username is already taken.')
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-login-credentials':
      return new Error('Wrong username or password.')
    case 'auth/too-many-requests':
      return new Error('Too many attempts. Wait a minute and try again.')
    case 'auth/network-request-failed':
      return new Error('Network error. Check the connection and try again.')
    case 'auth/unauthorized-domain':
      return new Error(
        'This domain is not authorised in Firebase → Authentication → Settings → Authorized domains.',
      )
    case 'permission-denied':
      return new Error(
        'Firestore rejected the write. Publish the rules from firestore.rules in your Firebase project.',
      )
    case 'auth/weak-password':
      return new Error(`Password must be at least ${PASSWORD_MIN} characters.`)
    default:
      return new Error(message || 'Something went wrong.')
  }
}

/* ------------------------------------------------------------------ */
/* Local fallback (no Firebase configured)                            */
/* ------------------------------------------------------------------ */

const LOCAL_USERS = 'troasfilms:v1:users'
const LOCAL_SESSION = 'troasfilms:v1:session'
const AUTH_EVENT = 'troasfilms:auth'

type LocalUserRecord = { uid: string; username: string; hash: string }

function readLocalUsers(): Record<string, LocalUserRecord> {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_USERS) || '{}')
  } catch {
    return {}
  }
}

function writeLocalUsers(users: Record<string, LocalUserRecord>) {
  localStorage.setItem(LOCAL_USERS, JSON.stringify(users))
}

async function hashPassword(password: string): Promise<string> {
  const bytes = new TextEncoder().encode(`troasfilms::${password}`)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function readLocalSession(): AppUser | null {
  try {
    const raw = localStorage.getItem(LOCAL_SESSION)
    return raw ? (JSON.parse(raw) as AppUser) : null
  } catch {
    return null
  }
}

function setLocalSession(user: AppUser | null) {
  if (user) localStorage.setItem(LOCAL_SESSION, JSON.stringify(user))
  else localStorage.removeItem(LOCAL_SESSION)
  window.dispatchEvent(new CustomEvent(AUTH_EVENT))
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

function mapFirebaseUser(user: User): AppUser {
  const username = user.displayName || user.email?.split('@')[0] || 'viewer'
  return { uid: user.uid, username }
}

export function onAuthChange(callback: (user: AppUser | null) => void): () => void {
  if (authMode === 'firebase') {
    return onAuthStateChanged(getFirebaseAuth(), (user) => callback(user ? mapFirebaseUser(user) : null))
  }

  callback(readLocalSession())
  const handler = () => callback(readLocalSession())
  window.addEventListener(AUTH_EVENT, handler)
  window.addEventListener('storage', handler)
  return () => {
    window.removeEventListener(AUTH_EVENT, handler)
    window.removeEventListener('storage', handler)
  }
}

export async function signUp(username: string, password: string): Promise<AppUser> {
  const name = username.trim()
  if (authMode === 'local') {
    const users = readLocalUsers()
    const key = normaliseUsername(name)
    if (users[key]) throw new Error('That username is already taken.')
    const uid = `local_${key}_${Math.random().toString(36).slice(2, 8)}`
    users[key] = { uid, username: name, hash: await hashPassword(password) }
    writeLocalUsers(users)
    const user: AppUser = { uid, username: name }
    setLocalSession(user)
    return user
  }

  try {
    const credential = await createUserWithEmailAndPassword(
      getFirebaseAuth(),
      usernameToEmail(name),
      password,
    )
    await updateProfile(credential.user, { displayName: name })
    return { uid: credential.user.uid, username: name }
  } catch (error) {
    throw friendlyError(error)
  }
}

export async function signIn(username: string, password: string): Promise<AppUser> {
  const name = username.trim()
  if (authMode === 'local') {
    const users = readLocalUsers()
    const record = users[normaliseUsername(name)]
    if (!record) throw new Error('Wrong username or password.')
    if (record.hash !== (await hashPassword(password))) throw new Error('Wrong username or password.')
    const user: AppUser = { uid: record.uid, username: record.username }
    setLocalSession(user)
    return user
  }

  try {
    const credential = await signInWithEmailAndPassword(
      getFirebaseAuth(),
      usernameToEmail(name),
      password,
    )
    return mapFirebaseUser(credential.user)
  } catch (error) {
    throw friendlyError(error)
  }
}

export async function signOut(): Promise<void> {
  if (authMode === 'local') {
    setLocalSession(null)
    return
  }
  await fbSignOut(getFirebaseAuth())
}
