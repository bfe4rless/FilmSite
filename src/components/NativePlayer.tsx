import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, RefreshCw, ShieldCheck } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { resolveBase } from '../lib/config'
import type { MediaSummary, MediaType } from '../lib/types'

/**
 * Plays the file the resolver found. The video is a plain MP4 served by the provider's CDN,
 * so there is no iframe, no third-party script, and nothing that can open a tab.
 */
export function NativePlayer({
  media,
  type,
  id,
  season,
  episode,
  onFailed,
  onFallback,
}: {
  media: MediaSummary
  type: MediaType
  id: number
  season?: number
  episode?: number
  onFailed: (reason: string) => void
  onFallback?: () => void
}) {
  const { progress, recordProgress } = useApp()
  const videoRef = useRef<HTMLVideoElement>(null)
  const saved = progress[`${type}_${id}`]
  const [url, setUrl] = useState<string | null>(null)
  const [phase, setPhase] = useState<'resolving' | 'ready' | 'error'>('resolving')
  const [detail, setDetail] = useState<string | null>(null)
  const lastSaved = useRef(0)
  const retried = useRef(false)
  const seeked = useRef(false)
  const inFlight = useRef(false)
  const onFailedRef = useRef(onFailed)

  // Keep the callback out of the effect deps: a new function identity each render was
  // re-triggering the resolve in a loop.
  useEffect(() => {
    onFailedRef.current = onFailed
  }, [onFailed])

  const request = useCallback(async () => {
    if (inFlight.current) return
    inFlight.current = true
    setPhase('resolving')
    setDetail(null)
    try {
      const query = new URLSearchParams({
        type,
        id: String(id),
        season: String(season ?? 1),
        episode: String(episode ?? 1),
        title: media.title,
      })
      const endpoint = `${resolveBase}/api/resolve?${query.toString()}`
      const res = await fetch(endpoint, { cache: 'no-store' })
      const contentType = res.headers.get('content-type') || ''
      if (!contentType.includes('json')) {
        throw new Error(
          resolveBase
            ? `resolver at ${resolveBase} did not answer with JSON (HTTP ${res.status})`
            : 'no resolver configured: set VITE_RESOLVE_URL, or host the Node server with the site',
        )
      }
      const body = (await res.json().catch(() => null)) as { ok?: boolean; url?: string; error?: string } | null
      if (!res.ok || !body?.ok || !body.url) {
        throw new Error(body?.error || `resolver answered ${res.status}`)
      }
      setUrl(body.url)
      setPhase('ready')
    } catch (error) {
      const message = (error as Error).message || 'resolver failed'
      setDetail(message)
      setPhase('error')
      onFailedRef.current(message)
    } finally {
      inFlight.current = false
    }
  }, [type, id, season, episode, media.title])

  useEffect(() => {
    retried.current = false
    seeked.current = false
    void request()
  }, [request])

  const onLoadedMetadata = () => {
    const video = videoRef.current
    if (!video || seeked.current) return
    seeked.current = true
    if (saved && saved.progress < 96 && saved.timestamp > 20) {
      video.currentTime = saved.timestamp
    }
    void video.play().catch(() => undefined)
  }

  const onTimeUpdate = () => {
    const video = videoRef.current
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return
    const now = Date.now()
    if (now - lastSaved.current < 8000) return
    lastSaved.current = now
    void recordProgress(media, {
      progress: (video.currentTime / video.duration) * 100,
      timestamp: video.currentTime,
      duration: video.duration,
      season,
      episode,
    })
  }

  const onVideoError = () => {
    // signed links expire; one silent re-resolve covers it
    if (!retried.current) {
      retried.current = true
      void request()
      return
    }
    setPhase('error')
    setDetail('The stream link expired or was refused.')
    onFailedRef.current('video error')
  }

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-black ring-1 ring-white/[0.08]">
      <span className="absolute left-3 top-3 z-10 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-1 text-[10px] font-semibold uppercase tracking-widest text-accent backdrop-blur">
        <ShieldCheck size={11} /> direct
      </span>

      {phase === 'resolving' ? (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-ink-900">
          <Loader2 size={26} className="animate-spin text-accent" />
          <p className="text-xs uppercase tracking-widest text-white/40">Preparing stream</p>
          <p className="text-[11px] text-white/25">Resolving the source — this takes a few seconds</p>
        </div>
      ) : null}

      {phase === 'error' ? (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-ink-900 px-6 text-center">
          <p className="text-sm text-white/70">Couldn’t resolve this stream.</p>
          {detail ? <p className="text-[11px] text-white/35">{detail}</p> : null}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button type="button" onClick={() => void request()} className="btn-ghost px-5 py-2 text-xs">
              <RefreshCw size={13} /> Try again
            </button>
            {onFallback ? (
              <button
                type="button"
                onClick={onFallback}
                className="rounded-full border border-white/15 px-5 py-2 text-xs font-semibold text-white/60 transition hover:border-white/35 hover:text-white"
              >
                Use the embed player
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {url ? (
        <video
          ref={videoRef}
          src={url}
          poster={media.backdrop_path || media.poster_path || undefined}
          controls
          autoPlay
          playsInline
          preload="auto"
          onLoadedMetadata={onLoadedMetadata}
          onTimeUpdate={onTimeUpdate}
          onError={onVideoError}
          className="absolute inset-0 h-full w-full bg-black"
        />
      ) : null}
    </div>
  )
}
