import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { onAuthChange, signIn, signOut, signUp } from '../lib/auth'
import {
  createProfile as createProfileStore,
  deleteProfile as deleteProfileStore,
  getList,
  getProgressMap,
  listProfiles,
  mapStorageError,
  saveProgress as saveProgressStore,
  toggleListItem,
  updateProfileFields,
} from '../lib/store'
import type { AppUser, ListItem, MediaSummary, Profile, ProgressItem } from '../lib/types'

export interface Toast {
  id: number
  message: string
  kind: 'info' | 'error'
}

interface AppContextValue {
  ready: boolean
  profilesReady: boolean
  user: AppUser | null
  profiles: Profile[]
  activeProfile: Profile | null
  selectProfile: (profile: Profile | null) => void
  refreshProfiles: () => Promise<void>
  addProfile: (input: { name: string; color: string; avatar?: string | null; tint?: boolean }) => Promise<Profile>
  editProfile: (id: string, patch: Partial<Pick<Profile, 'name' | 'color' | 'avatar' | 'tint'>>) => Promise<void>
  removeProfile: (id: string) => Promise<void>
  myList: ListItem[]
  inList: (media: MediaSummary) => boolean
  toggleList: (media: MediaSummary) => Promise<void>
  progress: Record<string, ProgressItem>
  recordProgress: (
    media: MediaSummary,
    data: { progress: number; timestamp: number; duration: number; season?: number; episode?: number },
  ) => Promise<void>
  login: (username: string, password: string) => Promise<AppUser>
  register: (username: string, password: string) => Promise<AppUser>
  logout: () => Promise<void>
  toasts: Toast[]
  toast: (message: string, kind?: 'info' | 'error') => void
  dismissToast: (id: number) => void
}

const AppContext = createContext<AppContextValue | null>(null)

const activeKey = (uid: string) => `troasfilms:v1:active:${uid}`

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [profilesLoadedFor, setProfilesLoadedFor] = useState<string | null>(null)
  const [user, setUser] = useState<AppUser | null>(null)
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [activeProfile, setActiveProfile] = useState<Profile | null>(null)
  const [myList, setMyList] = useState<ListItem[]>([])
  const [progress, setProgress] = useState<Record<string, ProgressItem>>({})
  const [toasts, setToasts] = useState<Toast[]>([])
  const toastId = useRef(1)

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((t) => t.id !== id))
  }, [])

  const toast = useCallback(
    (message: string, kind: 'info' | 'error' = 'info') => {
      const id = toastId.current++
      setToasts((current) => [...current, { id, message, kind }])
      window.setTimeout(() => dismissToast(id), 3200)
    },
    [dismissToast],
  )

  useEffect(() => {
    const unsubscribe = onAuthChange((nextUser) => {
      setUser(nextUser)
      setReady(true)
      if (!nextUser) {
        setProfiles([])
        setActiveProfile(null)
        setMyList([])
        setProgress({})
        setProfilesLoadedFor(null)
      }
    })
    return unsubscribe
  }, [])

  const refreshProfiles = useCallback(async () => {
    if (!user) return
    const loaded = await listProfiles(user.uid)
    setProfiles(loaded)
    setActiveProfile((current) => {
      if (current && loaded.some((p) => p.id === current.id)) {
        return loaded.find((p) => p.id === current.id) ?? null
      }
      const stored = localStorage.getItem(activeKey(user.uid))
      const fromStorage = stored ? loaded.find((p) => p.id === stored) : null
      return fromStorage ?? null
    })
  }, [user])

  useEffect(() => {
    if (!user) {
      setProfilesLoadedFor(null)
      return
    }
    let cancelled = false
    listProfiles(user.uid)
      .then((loaded) => {
        if (cancelled) return
        setProfiles(loaded)
        const stored = localStorage.getItem(activeKey(user.uid))
        const fromStorage = stored ? loaded.find((p) => p.id === stored) ?? null : null
        setActiveProfile(fromStorage)
        setProfilesLoadedFor(user.uid)
      })
      .catch((error) => {
        if (cancelled) return
        setProfilesLoadedFor(user.uid)
        toast(error instanceof Error ? error.message : 'Could not load profiles.', 'error')
      })
    return () => {
      cancelled = true
    }
  }, [user])

  useEffect(() => {
    if (!user || !activeProfile) {
      setMyList([])
      setProgress({})
      return
    }
    let cancelled = false
    Promise.all([getList(user.uid, activeProfile.id), getProgressMap(user.uid, activeProfile.id)])
      .then(([list, saved]) => {
        if (cancelled) return
        setMyList(list)
        setProgress(saved)
      })
      .catch(() => {
        if (!cancelled) {
          setMyList([])
          setProgress({})
        }
      })
    return () => {
      cancelled = true
    }
  }, [user, activeProfile])

  const selectProfile = useCallback(
    (profile: Profile | null) => {
      setActiveProfile(profile)
      if (user) {
        if (profile) localStorage.setItem(activeKey(user.uid), profile.id)
        else localStorage.removeItem(activeKey(user.uid))
      }
    },
    [user],
  )

  const addProfile = useCallback(
    async (input: { name: string; color: string; avatar?: string | null; tint?: boolean }) => {
      if (!user) throw new Error('Not signed in.')
      const profile = await createProfileStore(user.uid, input)
      setProfiles((current) => [...current, profile])
      return profile
    },
    [user],
  )

  const editProfile = useCallback(
    async (id: string, patch: Partial<Pick<Profile, 'name' | 'color' | 'avatar' | 'tint'>>) => {
      if (!user) return
      await updateProfileFields(user.uid, id, patch)
      setProfiles((current) => current.map((p) => (p.id === id ? { ...p, ...patch } : p)))
      setActiveProfile((current) => (current && current.id === id ? { ...current, ...patch } : current))
    },
    [user],
  )

  const removeProfile = useCallback(
    async (id: string) => {
      if (!user) return
      try {
        await deleteProfileStore(user.uid, id)
        setProfiles((current) => current.filter((p) => p.id !== id))
        if (activeProfile?.id === id) selectProfile(null)
      } catch (error) {
        toast(mapStorageError(error).message, 'error')
      }
    },
    [user, activeProfile, selectProfile, toast],
  )

  const inList = useCallback(
    (media: MediaSummary) => myList.some((item) => item.id === media.id && item.media_type === media.media_type),
    [myList],
  )

  const inListRef = useRef(myList)
  inListRef.current = myList

  const toggleList = useCallback(
    async (media: MediaSummary) => {
      if (!user || !activeProfile) {
        toast('Pick a profile first.', 'error')
        return
      }
      try {
        const added = await toggleListItem(user.uid, activeProfile.id, media)
        if (added) {
          setMyList((current) => [{ ...media, addedAt: Date.now() }, ...current])
          toast(`Added “${media.title}” to My List`)
        } else {
          setMyList((current) =>
            current.filter((item) => !(item.id === media.id && item.media_type === media.media_type)),
          )
          toast(`Removed “${media.title}” from My List`)
        }
      } catch (error) {
        toast(mapStorageError(error).message, 'error')
      }
    },
    [user, activeProfile, toast],
  )

  const recordProgress = useCallback(
    async (
      media: MediaSummary,
      data: { progress: number; timestamp: number; duration: number; season?: number; episode?: number },
    ) => {
      if (!user || !activeProfile) return
      setProgress((current) => ({
        ...current,
        [`${media.media_type}_${media.id}`]: {
          ...media,
          ...data,
          updatedAt: Date.now(),
        },
      }))
      await saveProgressStore(user.uid, activeProfile.id, media, data).catch(() => undefined)
    },
    [user, activeProfile],
  )

  const login = useCallback(
    async (username: string, password: string) => {
      const next = await signIn(username, password)
      setUser(next)
      return next
    },
    [],
  )

  const register = useCallback(async (username: string, password: string) => {
    const next = await signUp(username, password)
    setUser(next)
    return next
  }, [])

  const logout = useCallback(async () => {
    await signOut()
    setUser(null)
    setProfiles([])
    setActiveProfile(null)
    setMyList([])
    setProgress({})
  }, [])

  const profilesReady = Boolean(user && profilesLoadedFor === user.uid)

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      profilesReady,
      user,
      profiles,
      activeProfile,
      selectProfile,
      refreshProfiles,
      addProfile,
      editProfile,
      removeProfile,
      myList,
      inList,
      toggleList,
      progress,
      recordProgress,
      login,
      register,
      logout,
      toasts,
      toast,
      dismissToast,
    }),
    [
      ready,
      profilesReady,
      user,
      profiles,
      activeProfile,
      selectProfile,
      refreshProfiles,
      addProfile,
      editProfile,
      removeProfile,
      myList,
      inList,
      toggleList,
      progress,
      recordProgress,
      login,
      register,
      logout,
      toasts,
      toast,
      dismissToast,
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp must be used inside <AppProvider>')
  return context
}
