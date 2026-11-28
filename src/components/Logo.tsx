export function Logo({ size = 40, tile = true }: { size?: number; tile?: boolean }) {
  if (!tile) {
    return (
      <img
        src="/logo.png"
        alt=""
        aria-hidden="true"
        draggable={false}
        width={size}
        height={size}
        className="shrink-0 select-none object-contain"
      />
    )
  }
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-[10px] bg-white shadow-[0_1px_0_rgba(255,255,255,0.25),0_6px_18px_rgba(0,0,0,0.45)]"
      style={{ width: size, height: size, padding: Math.max(2, Math.round(size * 0.07)) }}
    >
      <img
        src="/logo.png"
        alt="TroasFilms"
        draggable={false}
        className="h-full w-full select-none object-contain"
      />
    </span>
  )
}
