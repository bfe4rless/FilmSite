import { Check, Loader2, X } from 'lucide-react'
import { useApp } from '../context/AppContext'

export function Toaster() {
  const { toasts, dismissToast } = useApp()
  return (
    <div className="pointer-events-none fixed bottom-6 left-1/2 z-[80] flex w-full max-w-sm -translate-x-1/2 flex-col items-center gap-2 px-4">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto flex w-full items-center gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-2xl backdrop-blur-xl animate-fade-up ${
            toast.kind === 'error'
              ? 'border-rose-500/30 bg-rose-950/80 text-rose-100'
              : 'border-white/10 bg-ink-800/90 text-white'
          }`}
        >
          {toast.kind === 'error' ? (
            <X size={15} className="shrink-0 text-rose-300" />
          ) : (
            <Check size={15} className="shrink-0 text-accent" />
          )}
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => dismissToast(toast.id)}
            className="text-white/35 hover:text-white"
          >
            <X size={13} />
          </button>
        </div>
      ))}
    </div>
  )
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-white/50">
      <Loader2 size={26} className="animate-spin text-accent" />
      <p className="text-xs uppercase tracking-[0.2em]">{label}</p>
    </div>
  )
}

export function SkeletonRow() {
  return (
    <div className="space-y-3 px-4 md:px-10">
      <div className="h-6 w-48 animate-pulse rounded-md bg-white/[0.06]" />
      <div className="flex gap-4 overflow-hidden">
        {Array.from({ length: 8 }).map((_, index) => (
          <div
            key={index}
            className="aspect-[2/3] w-[42%] shrink-0 animate-pulse rounded-xl bg-white/[0.05] sm:w-[28%] md:w-[18%] lg:w-[calc((100%-7rem)/8)]"
          />
        ))}
      </div>
    </div>
  )
}
