import express from 'express'
import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { uvPath } from '@titaniumnetwork-dev/ultraviolet'
import { baremuxPath } from '@mercuryworkshop/bare-mux/node'
import { server as wisp } from '@mercuryworkshop/wisp-js'
import { resolveStream, resolverStatus, refererFor } from './resolver.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')
const dist = path.join(root, 'dist')
const epoxy = path.join(root, 'node_modules', '@mercuryworkshop', 'epoxy-transport', 'dist')

const PORT = Number(process.env.PORT || 8080)

const app = express()

// Injected into every proxied document (UV rewrites it like any other page asset).
// This is the part that actually stops the pop-unders: the player's own scripts call
// window.open / target=_blank, and those calls die here.
const POPUP_GUARD = `<script>(function(){
  try { window.open = function () { console.warn('[shield] blocked window.open'); return null } } catch (e) {}
  document.addEventListener('click', function (event) {
    var link = event.target && event.target.closest ? event.target.closest('a[target="_blank"]') : null
    if (link) { event.preventDefault(); console.warn('[shield] blocked new tab', link.href) }
  }, true)
})();</script>`

// Our own UV config has to win over the packaged one, so it is registered first.
app.get('/uv/uv.config.js', (_req, res) => {
  res.type('application/javascript').send(`self.__uv$config = {
  prefix: '/service/',
  encodeUrl: Ultraviolet.codec.xor.encode,
  decodeUrl: Ultraviolet.codec.xor.decode,
  handler: '/uv/uv.handler.js',
  client: '/uv/uv.client.js',
  bundle: '/uv/uv.bundle.js',
  config: '/uv/uv.config.js',
  sw: '/uv/uv.sw.js',
  inject: [{ host: '.*', injectTo: 'head', html: ${JSON.stringify(POPUP_GUARD)} }],
};`)
})

// The service worker lives under /uv/ but must claim the /service/ scope.
app.use(
  '/uv',
  express.static(uvPath, {
    setHeaders(res, file) {
      if (file.endsWith('sw.js') || file.endsWith('uv.sw.js')) {
        res.setHeader('Service-Worker-Allowed', '/')
      }
    },
  }),
)

app.use('/baremux', express.static(baremuxPath))
app.use('/epoxy', express.static(epoxy, { setHeaders: (res) => res.setHeader('Access-Control-Allow-Origin', '*') }))

/**
 * Stream resolution: drives the provider in a headless browser and returns the media URL
 * it asks for. The player then plays that file directly.
 *
 * When the site is hosted statically (InfinityFree and friends) this runs on its own Node
 * host, so the endpoint is reachable cross-origin.
 */
app.use('/api', (req, res, next) => {
  const allowed = (process.env.ALLOWED_ORIGINS || '*')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)
  const origin = req.headers.origin

  if (allowed.includes('*')) {
    res.setHeader('Access-Control-Allow-Origin', '*')
  } else if (origin && allowed.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return
  }
  next()
})

app.get('/api/resolve', async (req, res) => {
  const type = req.query.type === 'tv' ? 'tv' : 'movie'
  const id = Number(req.query.id)
  const season = Number(req.query.season || 1)
  const episode = Number(req.query.episode || 1)
  const title = typeof req.query.title === 'string' ? req.query.title.slice(0, 120) : undefined
  const prefer = req.query.prefer === 'mp4' ? 'mp4' : undefined

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ ok: false, error: 'bad id' })
    return
  }

  try {
    const url = await resolveStream({ type, id, season, episode, title, prefer })
    // The higher-quality providers (vidy, vidlink) only serve bytes when the
    // request carries a Referer, which a <video> element cannot send. Route
    // those through /api/hls, which can.
    const proxied = refererFor(url) !== ''
    const out = proxied
      ? `${req.protocol}://${req.get('host')}/api/hls?u=${encodeURIComponent(url)}`
      : url
    res.json({ ok: true, url: out, proxied, resolvedAt: Date.now() })
  } catch (error) {
    console.warn('[resolve] failed', type, id, error.message)
    res.status(502).json({ ok: false, error: error.message })
  }
})

app.get('/api/resolve/status', (_req, res) => {
  res.json(resolverStatus())
})

/**
 * Media proxy.
 *
 * The providers' CDNs answer 403 unless the request carries a Referer from their own site,
 * which a browser page cannot produce. So playlists and segments come through here, where
 * the header can be set. Playlists are rewritten so every segment keeps flowing through the
 * proxy; anything else is streamed straight back.
 *
 * Bandwidth is the cost: this is the one part that should run on a VPS, not a serverless
 * platform.
 */
const REFERERS = {
  'moon.goldenkite.top': 'https://vidy.st/',
  'limesail.top': 'https://vidy.st/',
  'surge.flooderrr.store': 'https://vidlink.pro/',
  'bcdn.hakunaymatata.com': '',
  'bcdnt.hakunaymatata.com': '',
}

app.get('/api/hls', async (req, res) => {
  const target = typeof req.query.u === 'string' ? req.query.u : ''
  if (!/^https?:\/\//i.test(target)) {
    res.status(400).end('bad url')
    return
  }

  const headers = {}
  const referer = REFERERS[new URL(target).host] ?? ''
  if (referer) headers.referer = referer
  // A Roku seeks with Range: pass it through or every seek restarts the file.
  if (req.headers.range) headers.range = req.headers.range

  let upstream
  try {
    upstream = await fetch(target, { headers })
  } catch (error) {
    res.status(502).end(`upstream failed: ${error.message}`)
    return
  }

  if (!upstream.ok && upstream.status !== 206) {
    res.status(upstream.status).end(`upstream ${upstream.status}`)
    return
  }

  const type = upstream.headers.get('content-type') || ''
  const isPlaylist = /mpegurl/i.test(type) || /\.m3u8(\?|$)/i.test(target)

  if (!isPlaylist) {
    res.status(upstream.status)
    res.setHeader('content-type', type || 'application/octet-stream')
    const length = upstream.headers.get('content-length')
    const range = upstream.headers.get('content-range')
    if (length) res.setHeader('content-length', length)
    if (range) res.setHeader('content-range', range)
    res.setHeader('accept-ranges', 'bytes')
    res.setHeader('cache-control', 'public, max-age=3600')
    Readable.fromWeb(upstream.body).pipe(res)
    return
  }

  const text = await upstream.text()
  const base = new URL(target)
  const proxied = (value) => `/api/hls?u=${encodeURIComponent(new URL(value, base).href)}`

  const lines = text.split('\n').map((line) => {
    const trimmed = line.trim()
    if (!trimmed) return line
    if (trimmed.startsWith('#')) {
      // rewrite URI="..." attributes (keys, maps, media renditions)
      return trimmed.replace(/URI="([^"]+)"/g, (_match, uri) => `URI="${proxied(uri)}"`)
    }
    return proxied(trimmed)
  })

  res.setHeader('content-type', 'application/vnd.apple.mpegurl')
  res.setHeader('cache-control', 'no-store')
  res.send(lines.join('\n'))
})

// The built site.
app.use(express.static(dist))

// SPA fallback, but never swallow the proxy assets.
app.get(/^\/(?!uv\/|baremux\/|epoxy\/|wisp\/|service\/).*/, (_req, res) => {
  res.sendFile(path.join(dist, 'index.html'))
})

const server = createServer(app)

server.on('upgrade', (req, socket, head) => {
  console.log('[upgrade]', req.url)
  if ((req.url || '').startsWith('/wisp/')) {
    wisp.routeRequest(req, socket, head)
  } else {
    socket.destroy()
  }
})

server.listen(PORT, () => {
  console.log(`TroasFilms + Ultraviolet on http://localhost:${PORT}`)
  console.log(`  player proxy: /service/<encoded-url>`)
  console.log(`  wisp:         ws://localhost:${PORT}/wisp/`)
})
