import { getAvatar } from '../lib/avatars'
import type { Profile } from '../lib/types'

export function ProfileAvatar({
  profile,
  size = 40,
  ring = false,
  rounded = 'rounded-lg',
}: {
  profile: Pick<Profile, 'name' | 'color' | 'avatar' | 'tint'>
  size?: number
  ring?: boolean
  rounded?: string
}) {
  const avatar = getAvatar(profile.avatar)
  const ringClass = ring ? 'ring-2 ring-white/80 ring-offset-2 ring-offset-ink-950' : ''
  const color = profile.color || '#398cff'
  const tinted = avatar?.tint === 'blend' && profile.tint !== false

  if (!avatar) {
    const initial = profile.name.trim().charAt(0).toUpperCase() || '?'
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center ${rounded} font-display text-white shadow-[inset_0_1px_0_rgba(255,255,255,.25)] ${ringClass}`}
        style={{
          width: size,
          height: size,
          fontSize: size * 0.5,
          background: `linear-gradient(145deg, ${color}, ${shade(color, -38)})`,
        }}
        aria-hidden
      >
        {initial}
      </span>
    )
  }

  // Monochrome art: the mask is the shape, so the colour replaces the black directly.
  if (avatar.mask && tinted) {
    return (
      <span
        role="img"
        aria-label={profile.name}
        className={`inline-flex shrink-0 ${rounded} ${ringClass}`}
        style={{
          width: size,
          height: size,
          backgroundColor: color,
          WebkitMaskImage: `url(${avatar.mask})`,
          maskImage: `url(${avatar.mask})`,
          WebkitMaskSize: 'contain',
          maskSize: 'contain',
          WebkitMaskRepeat: 'no-repeat',
          maskRepeat: 'no-repeat',
          WebkitMaskPosition: 'center',
          maskPosition: 'center',
        }}
      />
    )
  }

  return (
    <span
      className={`relative inline-flex shrink-0 overflow-hidden ${rounded} bg-ink-750 ${ringClass}`}
      style={{ width: size, height: size, isolation: 'isolate' }}
    >
      <img
        src={avatar.src}
        alt={profile.name}
        className="h-full w-full object-cover"
        loading="lazy"
        draggable={false}
      />
      {tinted ? (
        <span
          className="pointer-events-none absolute inset-0"
          style={{ backgroundColor: color, mixBlendMode: 'color' }}
        />
      ) : null}
    </span>
  )
}

export function shade(hex: string, amount: number): string {
  const clean = hex.replace('#', '')
  const num = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16)
  const clamp = (v: number) => Math.max(0, Math.min(255, v))
  const r = clamp(((num >> 16) & 255) + amount)
  const g = clamp(((num >> 8) & 255) + amount)
  const b = clamp((num & 255) + amount)
  return `rgb(${r}, ${g}, ${b})`
}
