import express from 'express'
import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import { spawn } from 'node:child_process'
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
    const base = `${req.protocol}://${req.get('host')}`
    const isHls = /\.m3u8(\?|$)/i.test(url)

    // fmt=ts: repackage HLS into MPEG-TS on the fly. Roku decodes audio from
    // TS but not from the fragmented-MP4 packaging these providers use.
    if (req.query.fmt === 'ts' && isHls) {
      res.json({
        ok: true,
        url: `${base}/api/remux?u=${encodeURIComponent(url)}`,
        mode: 'remux',
        proxied: true,
        resolvedAt: Date.now(),
      })
      return
    }

    // The higher-quality providers only serve bytes when the request carries a
    // Referer, which a <video> element cannot send. Route those through /api/hls.
    const proxied = refererFor(url) !== ''
    const out = proxied ? `${base}/api/hls?u=${encodeURIComponent(url)}` : url
    res.json({ ok: true, url: out, mode: proxied ? 'proxy' : 'direct', proxied, resolvedAt: Date.now() })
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

/* ---------------------- HLS -> MPEG-TS, one segment at a time ---------------------- */

/**
 * Roku decodes audio from MPEG-TS HLS but not from the fragmented-MP4 HLS the
 * providers serve, so the stream has to be repackaged. Doing that per title
 * needs a gigabyte or two of scratch disk; doing it per segment needs nothing.
 *
 * The playlist is rewritten so every segment points at /api/pts, which fetches
 * that one segment (plus its init header), pipes it through ffmpeg with -c copy
 * and returns MPEG-TS. Seeking works because every segment is independent.
 */

const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg'

const TS_CACHE = new Map()
const TS_CACHE_LIMIT = Number(process.env.TS_CACHE_MB || 24) * 1024 * 1024
const TS_CACHE_ITEM = 12 * 1024 * 1024
let tsCacheBytes = 0

function cacheGet(key) {
  const hit = TS_CACHE.get(key)
  if (!hit) return null
  TS_CACHE.delete(key)
  TS_CACHE.set(key, hit)
  return hit
}

function cachePut(key, buffer) {
  if (buffer.length === 0 || buffer.length > TS_CACHE_ITEM) return
  if (TS_CACHE.has(key)) return
  TS_CACHE.set(key, buffer)
  tsCacheBytes += buffer.length
  while (tsCacheBytes > TS_CACHE_LIMIT) {
    const oldest = TS_CACHE.keys().next()
    if (oldest.done) break
    tsCacheBytes -= TS_CACHE.get(oldest.value).length
    TS_CACHE.delete(oldest.value)
  }
}

async function fetchText(target, referer) {
  const headers = {}
  const ref = referer || refererFor(target)
  if (ref) headers.referer = ref
  const response = await fetch(target, { headers })
  if (!response.ok) throw new Error(`upstream ${response.status}`)
  return response.text()
}

async function fetchBytes(target, referer) {
  const headers = {}
  const ref = referer || refererFor(target)
  if (ref) headers.referer = ref
  const response = await fetch(target, { headers })
  if (!response.ok) throw new Error(`upstream ${response.status}`)
  return Buffer.from(await response.arrayBuffer())
}

// A master playlist lists variants; take the one with the highest bandwidth.
function pickVariant(text, base) {
  const lines = text.split('\n')
  let best = null
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!/^#EXT-X-STREAM-INF:/i.test(line)) continue
    const match = /BANDWIDTH=(\d+)/i.exec(line)
    const bandwidth = match ? Number(match[1]) : 0
    let j = i + 1
    while (j < lines.length && (!lines[j].trim() || lines[j].trim().startsWith('#'))) j++
    if (j >= lines.length) break
    if (!best || bandwidth > best.bandwidth) {
      best = { bandwidth, uri: new URL(lines[j].trim(), base).href }
    }
  }
  return best ? best.uri : null
}

app.get('/api/remux', async (req, res) => {
  let target = typeof req.query.u === 'string' ? req.query.u : ''
  if (!/^https?:\/\//i.test(target)) {
    res.status(400).end('bad url')
    return
  }

  const referer = refererFor(target)
  let text
  try {
    text = await fetchText(target, referer)
    if (/#EXT-X-STREAM-INF:/i.test(text)) {
      const variant = pickVariant(text, target)
      if (!variant) throw new Error('no playable variant')
      target = variant
      text = await fetchText(target, referer)
    }
  } catch (error) {
    res.status(502).end(`playlist failed: ${error.message}`)
    return
  }

  const base = new URL(target)
  const host = `${req.protocol}://${req.get('host')}`
  const ref = refererFor(target) || referer
  let init = ''
  const out = []

  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line) {
      out.push(raw)
      continue
    }

    if (line.startsWith('#')) {
      if (/^#EXT-X-MAP:/i.test(line)) {
        const match = /URI="([^"]+)"/.exec(line)
        if (match) init = new URL(match[1], base).href
        // MPEG-TS has no init section, so the tag is dropped.
        continue
      }
      if (/^#EXT-X-KEY:/i.test(line) && !/METHOD=NONE/i.test(line)) {
        res.status(502).end('encrypted stream')
        return
      }
      out.push(line)
      continue
    }

    let segment
    try {
      segment = new URL(line, base)
    } catch {
      continue
    }

    if (/\.ts$/i.test(segment.pathname)) {
      // Already MPEG-TS: proxy it untouched, no ffmpeg needed.
      out.push(`${host}/api/hls?u=${encodeURIComponent(segment.href)}`)
      continue
    }

    const query = new URLSearchParams({ s: segment.href })
    if (init) query.set('i', init)
    if (ref) query.set('r', ref)
    // The .ts suffix matters: HLS clients (ffprobe, and some Roku builds)
    // refuse a segment URL they cannot type from the path alone.
    out.push(`${host}/api/pts/seg.ts?${query.toString()}`)
  }

  if (!out.some((line) => line.trim() === '#EXTM3U')) out.unshift('#EXTM3U')

  res.setHeader('content-type', 'application/vnd.apple.mpegurl')
  res.setHeader('cache-control', 'no-store')
  res.send(out.join('\n'))
})

const ptsHandler = async (req, res) => {
  const segment = typeof req.query.s === 'string' ? req.query.s : ''
  const init = typeof req.query.i === 'string' ? req.query.i : ''
  const referer = typeof req.query.r === 'string' ? req.query.r : ''

  if (!/^https?:\/\//i.test(segment)) {
    res.status(400).end('bad segment')
    return
  }
  if (init && !/^https?:\/\//i.test(init)) {
    res.status(400).end('bad init')
    return
  }

  const key = `${init}|${segment}`
  const cached = cacheGet(key)
  if (cached) {
    res.setHeader('content-type', 'video/mp2t')
    res.setHeader('cache-control', 'public, max-age=3600')
    res.end(cached)
    return
  }

  let input
  try {
    const parts = []
    if (init) parts.push(await fetchBytes(init, referer))
    parts.push(await fetchBytes(segment, referer))
    input = Buffer.concat(parts)
  } catch (error) {
    res.status(502).end(`segment failed: ${error.message}`)
    return
  }

  const args = [
    '-hide_banner', '-loglevel', 'error',
    '-probesize', '2000000', '-analyzeduration', '2000000',
    '-i', 'pipe:0',
    '-map', '0:v?', '-map', '0:a?',
    '-c', 'copy',
    '-f', 'mpegts',
    'pipe:1',
  ]

  const child = spawn(FFMPEG, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
  const chunks = []
  let started = false
  let stderr = ''

  child.stdout.on('data', (chunk) => {
    if (!started) {
      res.setHeader('content-type', 'video/mp2t')
      res.setHeader('cache-control', 'public, max-age=3600')
      started = true
    }
    chunks.push(chunk)
    res.write(chunk)
  })

  child.stderr.on('data', (chunk) => {
    if (stderr.length < 2000) stderr += chunk.toString()
  })

  child.on('error', (error) => {
    if (!started) res.status(502).end(`ffmpeg failed: ${error.message}`)
    else res.end()
  })

  child.on('close', (code) => {
    if (code !== 0 && !started) {
      console.warn('[pts] ffmpeg exit', code, stderr.slice(0, 300))
      res.status(502).end(`ffmpeg exit ${code}`)
      return
    }
    if (code === 0) cachePut(key, Buffer.concat(chunks))
    res.end()
  })

  child.stdin.on('error', () => {})
  child.stdin.end(input)
}

app.get('/api/pts', ptsHandler)
app.get('/api/pts/:tag', ptsHandler)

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
