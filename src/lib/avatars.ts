export interface Avatar {
  id: string
  src: string
  /** Alpha mask derived from monochrome art; the dark shape takes the profile colour. */
  mask?: string
  /** Whether the profile colour is allowed to recolour this artwork. */
  tint: 'blend' | 'none'
  label: string
}

export const AVATARS: Avatar[] = [
  { id: 'a1', src: '/avatars/a1.webp', tint: 'blend', label: 'Default face' },
  { id: 'a2', src: '/avatars/a2.webp', tint: 'none', label: 'Masked' },
  { id: 'a6', src: '/avatars/a6.webp', tint: 'none', label: 'Bandit' },
  { id: 'a7', src: '/avatars/a7.webp', tint: 'none', label: 'Bird' },
  { id: 'a8', src: '/avatars/a8.webp', tint: 'none', label: 'Dad' },
  { id: 'a9', src: '/avatars/a9.jpg', tint: 'none', label: 'Baby' },
  { id: 'a10', src: '/avatars/a10.png', tint: 'none', label: 'Teen' },
  { id: 'a11', src: '/avatars/a11.jpg', tint: 'none', label: 'Mum' },
  { id: 'a12', src: '/avatars/a12.jpg', tint: 'none', label: 'Sister' },
  { id: 'a13', src: '/avatars/a13.jpg', tint: 'none', label: 'Dog' },
]

export const AVATAR_BY_ID = new Map(AVATARS.map((avatar) => [avatar.id, avatar]))

/** New profiles get this one. */
export const DEFAULT_AVATAR_POOL = ['a1']

export function randomDefaultAvatar(): string {
  return DEFAULT_AVATAR_POOL[Math.floor(Math.random() * DEFAULT_AVATAR_POOL.length)]
}

export function getAvatar(id: string | undefined | null): Avatar | undefined {
  if (!id) return undefined
  return AVATAR_BY_ID.get(id)
}

export function isTintable(id: string | undefined | null): boolean {
  return getAvatar(id)?.tint === 'blend'
}
