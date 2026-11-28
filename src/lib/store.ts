import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore'
import { authMode } from './auth'
import { getDb } from './firebase'
import type { ListItem, MediaSummary, Profile, ProgressItem } from './types'

const PROFILE_COLORS = [
  '#e05656',
  '#e0863f',
  '#c9a24d',
  '#8fbf5f',
  '#4fb3a8',
  '#5b8def',
  '#9b6bf2',
  '#e0619a',
]

export function profileColor(index: number): string {
  return PROFILE_COLORS[index % PROFILE_COLORS.length]
}

export const PROFILE_COLOR_CHOICES = PROFILE_COLORS

export function mediaDocId(media: { media_type: string; id: number }): string {
  return `${media.media_type}_${media.id}`
}

function localKey(uid: string, kind: string, profileId?: string): string {
  return `troasfilms:v1:${kind}:${uid}${profileId ? `:${profileId}` : ''}`
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function writeJson(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value))
}

export function mapStorageError(error: unknown): Error {
  const code = (error as { code?: string })?.code ?? ''
  const message = (error as Error)?.message ?? ''
  if (code === 'permission-denied') {
    return new Error('Firestore rejected that write. Publish the rules from firestore.rules.')
  }
  if (message.includes('API has not been used') || message.includes('Cloud Firestore API')) {
    return new Error('Cloud Firestore is not enabled. Create the database in Firebase first.')
  }
  if (code === 'unavailable') {
    return new Error('Could not reach Firestore. Check the connection and try again.')
  }
  return new Error(message.split('\n')[0] || 'Storage error.')
}

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID().slice(0, 12)
    : Math.random().toString(36).slice(2, 14)
}

/* ------------------------------- profiles ------------------------------- */

export async function listProfiles(uid: string): Promise<Profile[]> {
  if (authMode === 'local') {
    return readJson<Profile[]>(localKey(uid, 'profiles'), []).sort((a, b) => a.createdAt - b.createdAt)
  }
  const snapshot = await getDocs(query(collection(getDb(), 'users', uid, 'profiles'), orderBy('createdAt', 'asc')))
  return snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Profile, 'id'>) }))
}

export async function createProfile(
  uid: string,
  input: { name: string; color: string; avatar?: string | null; tint?: boolean },
): Promise<Profile> {
  const profile: Profile = {
    id: newId(),
    name: input.name.trim(),
    color: input.color,
    avatar: input.avatar ?? null,
    tint: input.tint,
    createdAt: Date.now(),
  }
  if (authMode === 'local') {
    const profiles = readJson<Profile[]>(localKey(uid, 'profiles'), [])
    profiles.push(profile)
    writeJson(localKey(uid, 'profiles'), profiles)
    return profile
  }
  try {
    await setDoc(
      doc(getDb(), 'users', uid, 'profiles', profile.id),
      withoutUndefined({
        name: profile.name,
        color: profile.color,
        avatar: profile.avatar,
        tint: profile.tint,
        createdAt: profile.createdAt,
      }),
    )
  } catch (error) {
    throw mapStorageError(error)
  }
  return profile
}

export async function updateProfileFields(
  uid: string,
  profileId: string,
  patch: Partial<Pick<Profile, 'name' | 'color' | 'avatar' | 'tint'>>,
): Promise<void> {
  if (authMode === 'local') {
    const profiles = readJson<Profile[]>(localKey(uid, 'profiles'), []).map((p) =>
      p.id === profileId ? { ...p, ...patch } : p,
    )
    writeJson(localKey(uid, 'profiles'), profiles)
    return
  }
  await setDoc(doc(getDb(), 'users', uid, 'profiles', profileId), withoutUndefined(patch), {
    merge: true,
  })
}

export async function deleteProfile(uid: string, profileId: string): Promise<void> {
  if (authMode === 'local') {
    const profiles = readJson<Profile[]>(localKey(uid, 'profiles'), []).filter((p) => p.id !== profileId)
    writeJson(localKey(uid, 'profiles'), profiles)
    localStorage.removeItem(localKey(uid, 'list', profileId))
    localStorage.removeItem(localKey(uid, 'progress', profileId))
    return
  }
  const ref = doc(getDb(), 'users', uid, 'profiles', profileId)
  for (const sub of ['list', 'progress']) {
    const snapshot = await getDocs(collection(ref, sub))
    await Promise.all(snapshot.docs.map((d) => deleteDoc(d.ref)))
  }
  await deleteDoc(ref)
}

/* --------------------------------- list --------------------------------- */

export async function getList(uid: string, profileId: string): Promise<ListItem[]> {
  if (authMode === 'local') {
    return readJson<ListItem[]>(localKey(uid, 'list', profileId), []).sort((a, b) => b.addedAt - a.addedAt)
  }
  const snapshot = await getDocs(collection(getDb(), 'users', uid, 'profiles', profileId, 'list'))
  return snapshot.docs
    .map((d) => d.data() as ListItem)
    .sort((a, b) => b.addedAt - a.addedAt)
}

export async function isInList(uid: string, profileId: string, media: MediaSummary): Promise<boolean> {
  const id = mediaDocId(media)
  if (authMode === 'local') {
    return readJson<ListItem[]>(localKey(uid, 'list', profileId), []).some(
      (item) => mediaDocId(item) === id,
    )
  }
  const snap = await getDoc(doc(getDb(), 'users', uid, 'profiles', profileId, 'list', id))
  return snap.exists()
}

function withoutUndefined<T extends Record<string, unknown>>(value: T): T {
  const out: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value)) {
    if (item !== undefined) out[key] = item
  }
  return out as T
}

function toSummary(media: MediaSummary): MediaSummary {
  return withoutUndefined({
    id: media.id,
    media_type: media.media_type,
    title: media.title,
    poster_path: media.poster_path ?? null,
    backdrop_path: media.backdrop_path ?? null,
    overview: media.overview,
    vote_average: media.vote_average,
    release_date: media.release_date,
    first_air_date: media.first_air_date,
    genre_ids: media.genre_ids,
  })
}

export async function toggleListItem(
  uid: string,
  profileId: string,
  media: MediaSummary,
): Promise<boolean> {
  const id = mediaDocId(media)
  const payload: ListItem = { ...toSummary(media), addedAt: Date.now() }
  if (authMode === 'local') {
    const items = readJson<ListItem[]>(localKey(uid, 'list', profileId), [])
    const exists = items.some((item) => mediaDocId(item) === id)
    const next = exists ? items.filter((item) => mediaDocId(item) !== id) : [payload, ...items]
    writeJson(localKey(uid, 'list', profileId), next)
    return !exists
  }

  const ref = doc(getDb(), 'users', uid, 'profiles', profileId, 'list', id)
  const snap = await getDoc(ref)
  if (snap.exists()) {
    await deleteDoc(ref)
    return false
  }
  await setDoc(ref, payload)
  return true
}

/* ------------------------------- progress ------------------------------- */

export async function getProgressMap(
  uid: string,
  profileId: string,
): Promise<Record<string, ProgressItem>> {
  if (authMode === 'local') {
    return readJson<Record<string, ProgressItem>>(localKey(uid, 'progress', profileId), {})
  }
  const snapshot = await getDocs(collection(getDb(), 'users', uid, 'profiles', profileId, 'progress'))
  const map: Record<string, ProgressItem> = {}
  for (const d of snapshot.docs) map[d.id] = d.data() as ProgressItem
  return map
}

export async function saveProgress(
  uid: string,
  profileId: string,
  media: MediaSummary,
  data: { progress: number; timestamp: number; duration: number; season?: number; episode?: number },
): Promise<void> {
  const id = mediaDocId(media)
  const payload: ProgressItem = withoutUndefined({
    ...toSummary(media),
    progress: data.progress,
    timestamp: data.timestamp,
    duration: data.duration,
    season: data.season,
    episode: data.episode,
    updatedAt: Date.now(),
  })

  if (authMode === 'local') {
    const map = readJson<Record<string, ProgressItem>>(localKey(uid, 'progress', profileId), {})
    map[id] = payload
    writeJson(localKey(uid, 'progress', profileId), map)
    return
  }
  await setDoc(doc(getDb(), 'users', uid, 'profiles', profileId, 'progress', id), payload, {
    merge: true,
  })
}

export async function removeProgress(
  uid: string,
  profileId: string,
  media: MediaSummary,
): Promise<void> {
  const id = mediaDocId(media)
  if (authMode === 'local') {
    const map = readJson<Record<string, ProgressItem>>(localKey(uid, 'progress', profileId), {})
    delete map[id]
    writeJson(localKey(uid, 'progress', profileId), map)
    return
  }
  await deleteDoc(doc(getDb(), 'users', uid, 'profiles', profileId, 'progress', id))
}
