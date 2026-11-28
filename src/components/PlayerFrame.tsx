import { useEffect, useRef, useState } from 'react'
import { Loader2, ShieldAlert, ShieldCheck } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { buildPlayerUrl, parsePlayerMessage, PLAYER_ALLOW, type PlayerServer } from '../lib/player'
import { ensureProxy, ProxyError } from '../lib/uv'
import type { MediaSummary, MediaType } from '../lib/types'
import { NativePlayer } from './NativePlayer'

type Phase = 'proxy' | 'blocked' | 'no-proxy' | 'unshielded'

/**
 * Playback only happens through the Ultraviolet proxy: the embed document is served from
 * our own origin, so the guard injected there stops its pop-unders, and nothing reaches
 * the network from a host we do not control.
 *
 * If the proxy cannot load the provider, the stream is NOT silently loaded directly —
 * that would put a third-party frame back on the page, which is exactly what opens tabs.
 * The viewer gets an explicit choice instead.
 */
function IframePlayer({
  media,
  type,
  id,
  season,
  episode,
  startAt = 0,
  server,
  onBlocked,
}: {
  media: MediaSummary
  type: MediaType
  id: number
  season?: number
  episode?: number
  startAt?: number
  server: PlayerServer
  onBlocked?: () => void
}) {
  const { recordProgress } = useApp()
  const [phase, setPhase] = useState<Phase>('proxy')
  const [src, setSrc] = useState<string | null>(null)
  const [errorDetail, setErrorDetail] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)
  const lastSaved = useRef(0)
  const didLoad = useRef(false)
  const frameRef = useRef<HTMLIFrameElement>(null)

  const direct = buildPlayerUrl({ server, type, id, season, episode, startAt })

  useEffect(() => {
    if (phase === 'unshielded') {
      setSrc(direct)
      return
    }
    if (phase === 'blocked' || phase === 'no-proxy') {
      setSrc(null)
      return
    }

    let cancelled = false
    setSrc(null)
    setLoaded(false)
    setErrorDetail(null)
    didLoad.current = false

    ensureProxy()
      .then((proxify) => {
        if (cancelled) return
        setSrc(proxify(direct))
      })
      .catch((error: unknown) => {
        if (cancelled) return
        const reason = error instanceof ProxyError ? error.reason : 'failed'
        setPhase(reason === 'unavailable' ? 'no-proxy' : 'blocked')
      })

    return () => {
      cancelled = true
    }
  }, [direct, phase])

  useEffect(() => {
    if (!src) return
    const reveal = window.setTimeout(() => setLoaded(true), 9000)
    const check = window.setTimeout(() => {
      if (!didLoad.current) onBlocked?.()
    }, 14000)
    return () => {
      window.clearTimeout(reveal)
      window.clearTimeout(check)
    }
    // onBlocked fires once per stream; a changing identity would just reset the timer
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src])

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const parsed = parsePlayerMessage(event.data)
      if (!parsed) return
      const now = Date.now()
      if (now - lastSaved.current < 10000) return
      lastSaved.current = now
      void recordProgress(media, {
        progress: parsed.progress,
        timestamp: parsed.timestamp,
        duration: parsed.duration,
        season: season ?? parsed.season,
        episode: episode ?? parsed.episode,
      })
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [media, recordProgress, season, episode])

  const onFrameLoad = () => {
    didLoad.current = true
    setLoaded(true)
    try {
      const doc = frameRef.current?.contentDocument
      if (!doc) return
      const body = doc.body?.innerText ?? ''
      const title = doc.title ?? ''

      if (/Error processing your request/i.test(body)) {
        const trace = (doc.querySelector('#errorTrace') as HTMLTextAreaElement | null)?.value
        setErrorDetail((trace || body).replace(/\s+/g, ' ').slice(0, 300))
        setPhase('blocked')
        return
      }
      if (/just a moment|attention required|checking your browser/i.test(title + ' ' + body)) {
        setErrorDetail('The provider answered with a bot check, which a proxy cannot solve.')
        setPhase('blocked')
      }
    } catch {
      /* cross-origin: only the opt-in embed, nothing to inspect */
    }
  }

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-black ring-1 ring-white/[0.08]">
      {!loaded && src ? (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-ink-900">
          <Loader2 size={26} className="animate-spin text-accent" />
          <p className="text-xs uppercase tracking-widest text-white/40">Starting stream</p>
        </div>
      ) : null}

      {phase === 'blocked' || phase === 'no-proxy' ? (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-ink-900 px-6 text-center">
          <ShieldAlert size={26} className="text-accent" />
          {phase === 'no-proxy' ? (
            <>
              <p className="max-w-md text-sm leading-relaxed text-white/70">
                The shield server isn’t answering, so the player was stopped instead of being
                loaded unshielded.
              </p>
              <p className="max-w-md text-xs leading-relaxed text-white/45">
                Start it with <code className="text-white/70">npm run build</code> then{' '}
                <code className="text-white/70">npm start</code>, and open the app on port 8080.
                The Vite dev/preview server has no shield.
              </p>
              <button
                type="button"
                onClick={() => {
                  window.location.reload()
                }}
                className="btn-ghost px-5 py-2 text-xs"
              >
                Retry
              </button>
            </>
          ) : (
            <>
              <p className="max-w-md text-sm leading-relaxed text-white/70">
                This provider couldn’t be reached through the shield, so the stream was stopped.
                Loading it directly would let it open tabs and redirects again.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setPhase('proxy')}
                  className="btn-ghost px-5 py-2 text-xs"
                >
                  Try again
                </button>
                <button
                  type="button"
                  onClick={() => setPhase('unshielded')}
                  className="rounded-full border border-rose-500/40 px-5 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/10"
                >
                  Load without the shield
                </button>
              </div>
              {errorDetail ? (
                <pre className="mt-2 max-h-24 w-full max-w-lg overflow-auto whitespace-pre-wrap break-words rounded-lg border border-white/10 bg-black/40 p-2 text-left text-[10px] leading-relaxed text-white/40">
                  {errorDetail}
                </pre>
              ) : null}
            </>
          )}
        </div>
      ) : null}

      {phase === 'proxy' || phase === 'unshielded' ? (
        <span
          className={`absolute left-3 top-3 z-10 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-1 text-[10px] font-semibold uppercase tracking-widest backdrop-blur ${
            phase === 'unshielded' ? 'text-rose-300' : 'text-accent'
          }`}
        >
          {phase === 'unshielded' ? <ShieldAlert size={11} /> : <ShieldCheck size={11} />}
          {phase === 'unshielded' ? 'unshielded' : 'shielded'}
        </span>
      ) : null}

      {src ? (
        <iframe
          key={src}
          ref={frameRef}
          src={src}
          title={media.title}
          onLoad={onFrameLoad}
          allow={PLAYER_ALLOW}
          allowFullScreen
          referrerPolicy="origin"
          className="absolute inset-0 h-full w-full"
        />
      ) : null}
    </div>
  )
}

/** Small inline notice used when a stream fails to appear. */
export function StreamHint({ onDismiss }: { onDismiss: () => void }) {
  return (
    <div className="mt-3 flex items-start gap-2 rounded-xl border border-white/10 bg-ink-850 px-4 py-3 text-xs leading-relaxed text-white/60">
      <ShieldAlert size={15} className="mt-0.5 shrink-0 text-accent" />
      <p>
        The embed has not started. Try the Secondary or Backup server above — the main host
        occasionally stalls or rate-limits.
      </p>
      <button
        type="button"
        onClick={onDismiss}
        className="ml-auto shrink-0 text-white/40 hover:text-white"
      >
        Dismiss
      </button>
    </div>
  )
}


const noop = () => undefined

export interface PlayerFrameProps {
  media: MediaSummary
  type: MediaType
  id: number
  season?: number
  episode?: number
  startAt?: number
  server: PlayerServer
  onBlocked?: () => void
}

/**
 * vidstuck is resolved server-side and played as a plain file (NativePlayer): no frame, no
 * scripts, nothing that can open a tab. Everything else still goes through the proxied
 * iframe, which the guard covers.
 */
export function PlayerFrame(props: PlayerFrameProps) {
  const [embedFallback, setEmbedFallback] = useState(false)

  if (props.server === 'vidstuck' && !embedFallback) {
    return (
      <NativePlayer
        media={props.media}
        type={props.type}
        id={props.id}
        season={props.season}
        episode={props.episode}
        onFailed={noop}
        onFallback={() => setEmbedFallback(true)}
      />
    )
  }
  return <IframePlayer {...props} />
}
