/**
 * Ultraviolet bootstrap.
 *
 * The embed is loaded through a service worker proxy so the player document runs on OUR
 * origin instead of the provider's. That is what makes the "ad blocker" style filtering
 * possible (and it is how krampusmath.xyz does it): every request the player makes —
 * including the URLs its ads try to open — resolves to /service/<encoded>, which the worker
 * answers from our own server.
 *
 * It also removes the cross-origin restrictions that made every other approach fail.
 */

interface BareMuxConnection {
  getTransport(): Promise<string>
  setTransport(path: string, options: unknown[]): Promise<void>
}

declare global {
  interface Window {
    Ultraviolet?: { codec: { xor: { encode(value: string): string; decode(value: string): string } } }
    __uv$config?: {
      prefix: string
      encodeUrl(value: string): string
      decodeUrl(value: string): string
    }
    BareMux?: { BareMuxConnection: new (worker: string) => BareMuxConnection }
  }
}

let pending: Promise<(url: string) => string> | null = null

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[data-uv="${src}"]`)
    if (existing) {
      if (existing.dataset.loaded === '1') resolve()
      else existing.addEventListener('load', () => resolve(), { once: true })
      return
    }
    const el = document.createElement('script')
    el.src = src
    el.dataset.uv = src
    el.addEventListener('load', () => {
      el.dataset.loaded = '1'
      resolve()
    })
    el.addEventListener('error', () => reject(new Error(`could not load ${src}`)))
    document.head.appendChild(el)
  })
}

function activated(registration: ServiceWorkerRegistration): Promise<void> {
  if (registration.active) return Promise.resolve()
  const worker = registration.installing || registration.waiting
  if (!worker) return Promise.resolve()
  return new Promise((resolve, reject) => {
    worker.addEventListener('statechange', function onChange(this: ServiceWorker) {
      if (this.state === 'activated') {
        worker.removeEventListener('statechange', onChange)
        resolve()
      } else if (this.state === 'redundant') {
        worker.removeEventListener('statechange', onChange)
        reject(new Error('service worker failed to install'))
      }
    })
  })
}

/**
 * The proxied page rewrites `window.top`/`parent` and calls
 * `parent.__uv$setSource(__uv).postMessage(...)`, so the parent has to expose those.
 */
function markAsProxyParent() {
  if (!('__uv' in window)) {
    Object.defineProperty(window, '__uv', { value: {}, configurable: true })
  }
  if (!('__uv$setSource' in window)) {
    Object.defineProperty(window, '__uv$setSource', {
      value: function setSource(this: unknown) {
        return this
      },
      configurable: true,
    })
  }
}

export type ProxyFailure = 'unavailable' | 'insecure' | 'no-worker' | 'failed'

export class ProxyError extends Error {
  reason: ProxyFailure
  constructor(reason: ProxyFailure, message?: string) {
    super(message ?? reason)
    this.reason = reason
  }
}

export function proxyPrefix(): string {
  return typeof window.__uv$config?.prefix === 'string' ? window.__uv$config.prefix : '/service/'
}

/** Is the shield server actually answering? A 404 — or an SPA fallback returning HTML — means no. */
async function proxyServerPresent(): Promise<boolean> {
  try {
    const res = await fetch('/uv/uv.config.js', { cache: 'no-store' })
    if (!res.ok) return false
    const body = await res.text()
    return body.includes('__uv$config')
  } catch {
    return false
  }
}

export function ensureProxy(): Promise<(url: string) => string> {
  if (pending) return pending

  pending = (async () => {
    if (!window.isSecureContext) throw new ProxyError('insecure', 'the proxy needs https or localhost')
    if (!('serviceWorker' in navigator)) throw new ProxyError('no-worker', 'no service worker support')

    if (!(await proxyServerPresent())) {
      throw new ProxyError(
        'unavailable',
        'The shield server is not running. Start it with "npm start" (not the Vite preview).',
      )
    }

    markAsProxyParent()

    await loadScript('/uv/uv.bundle.js')
    await loadScript('/uv/uv.config.js')

    const registration = await navigator.serviceWorker.register('/uv/sw.js', {
      scope: proxyPrefix(),
    })
    await activated(registration)

    await loadScript('/baremux/index.js')
    if (!window.BareMux) throw new ProxyError('failed', 'bare mux did not load')

    const connection = new window.BareMux.BareMuxConnection('/baremux/worker.js')
    const wisp = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/wisp/`
    if ((await connection.getTransport()) !== '/epoxy/index.mjs') {
      await connection.setTransport('/epoxy/index.mjs', [{ wisp }])
    }

    const config = window.__uv$config
    if (!config) throw new ProxyError('failed', 'uv config did not load')

    return (url: string) => proxyPrefix() + config.encodeUrl(url)
  })().catch((error) => {
    pending = null
    throw error instanceof ProxyError
      ? error
      : new ProxyError('failed', (error as Error)?.message ?? 'proxy failed')
  })

  return pending
}

export function proxyAvailable(): boolean {
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator && window.isSecureContext
}
