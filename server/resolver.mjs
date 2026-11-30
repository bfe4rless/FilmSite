import fs from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)

/**
 * Stream resolver.
 *
 * The providers refuse to be embedded safely (sandbox detected, CSP breaks them, tunnels
 * blocked), but each still hands a playable URL to a <video> element. So we drive the page
 * in a headless browser on the server and take that URL. The client then plays the file
 * directly: no iframe, no third-party scripts, no pop-unders, and the video bytes never
 * touch this server.
 *
 * Providers are tried in order because they do not all serve the same networks: vidstuck's
 * front end is refused by datacenter IPs, while vidlink and vidy hand the file over.
 */

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  process.env.PUPPETEER_EXECUTABLE_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
].filter(Boolean)

const MEDIA_RE = /\.mp4(\?|$)|\.m3u8(\?|$)|\.webm(\?|$)/i
const TTL_MS = 8 * 60 * 1000

const cache = new Map() // key -> { url, at }
const inflight = new Map() // key -> Promise<string>
const queue = []
let running = 0
const MAX_CONCURRENT = Number(process.env.RESOLVE_CONCURRENCY || 2)

let browserPromise = null
let puppeteer = null

/**
 * Providers, and the order they're tried in.
 *
 * The first one that hands over a playable, English link wins. Order is
 * configurable with PROVIDER_ORDER (comma list of names), so a host can put a
 * reachable provider first without touching the code:
 *
 *   PROVIDER_ORDER=zxcstream,vidstuck,vidlink,vidy
 *
 * STREAM_PREFERENCE still sets the defaults: reliable (working MP4 first),
 * embed (vidstuck/0vidads first), quality (1080p HLS first).
 */
const EMBED_BASE = (process.env.EMBED_BASE || 'https://0vidads.top').replace(/\/+$/, '')
const EMBED_BRANDING = process.env.EMBED_BRANDING || 'TroasFilms'

const PROVIDERS = {
  vidstuck: {
    name: 'vidstuck',
    url: ({ type, id, season, episode }) =>
      type === 'tv'
        ? `${EMBED_BASE}/embed/tv/${id}/${season || 1}/${episode || 1}?branding=${EMBED_BRANDING}&loading=2&back=true`
        : `${EMBED_BASE}/embed/movie/${id}?branding=${EMBED_BRANDING}&loading=2&back=true`,
  },
  zxcstream: {
    name: 'zxcstream',
    url: ({ type, id, season, episode }) =>
      type === 'tv'
        ? `https://zxcstream.com/watch/tv/${id}/${season || 1}/${episode || 1}`
        : `https://zxcstream.com/details/movie/${id}`,
  },
  vidlink: {
    name: 'vidlink',
    url: ({ type, id, season, episode }) =>
      type === 'tv'
        ? `https://vidlink.pro/tv/${id}/${season || 1}/${episode || 1}`
        : `https://vidlink.pro/movie/${id}`,
  },
  vidy: {
    name: 'vidy',
    url: ({ type, id, season, episode }) =>
      type === 'tv'
        ? `https://vidy.st/tv/${id}/${season || 1}/${episode || 1}`
        : `https://vidy.st/movie/${id}`,
  },
}

const ORDER_DEFAULT = ['zxcstream', 'vidstuck', 'vidlink', 'vidy']
const ORDER_QUALITY = ['vidy', 'vidlink', 'zxcstream', 'vidstuck']
const ORDER_EMBED = ['vidstuck', 'zxcstream', 'vidlink', 'vidy']

const PREFERENCE = (process.env.STREAM_PREFERENCE || 'reliable').toLowerCase()

function providersInOrder(prefer) {
  // Single-provider override, used when testing a new embed by hand.
  if (process.env.PROVIDER_URL) {
    return [{ name: 'probe', url: () => process.env.PROVIDER_URL }]
  }

  // prefer=mp4: only providers that hand back a plain MP4 file. Used by the
  // player when a stream turned out to have no decodable audio.
  if (prefer === 'mp4') {
    return [PROVIDERS.zxcstream, PROVIDERS.vidstuck]
  }

  const custom = (process.env.PROVIDER_ORDER || '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean)
  if (custom.length) return custom.map((name) => PROVIDERS[name]).filter(Boolean)

  const order =
    PREFERENCE === 'quality' ? ORDER_QUALITY : PREFERENCE === 'embed' ? ORDER_EMBED : ORDER_DEFAULT
  return order.map((name) => PROVIDERS[name]).filter(Boolean)
}

/** How long each provider gets. Short budgets keep a dead host from eating the
 *  whole request on a small instance behind a proxy. */
const GOTO_TIMEOUT = Number(process.env.GOTO_TIMEOUT_MS || 15000)
const MEDIA_WAIT = Number(process.env.MEDIA_WAIT_MS || 7000)

/** Audio language of a media URL, read from the container header only. */
async function audioLanguage(url) {
  const headers = []
  const referer = refererFor(url)
  if (referer) headers.push('-headers', `Referer: ${referer}\r\n`)
  try {
    const { stdout } = await run(
      'ffprobe',
      [
        ...headers,
        '-v', 'error',
        '-select_streams', 'a:0',
        '-show_entries', 'stream=codec_name:stream_tags=language',
        '-of', 'json',
        url,
      ],
      { timeout: 20000, windowsHide: true },
    )
    const stream = JSON.parse(stdout).streams?.[0]
    return (stream?.tags?.language || '').toLowerCase()
  } catch {
    // No ffprobe, or the CDN refused the probe: treat as unknown, not foreign.
    return ''
  }
}

function isEnglish(language) {
  if (!language) return true
  if (language === 'und' || language === 'unk') return true
  return language === 'en' || language.startsWith('en-') || language === 'eng'
}

export function languageRank(language) {
  const l = (language || '').toLowerCase()
  if (l === 'en' || l === 'eng' || l.startsWith('en-')) return 2
  if (!l || l === 'und' || l === 'unk') return 1
  return 0
}

function executable() {
  return CHROME_CANDIDATES.find((p) => {
    try {
      return fs.existsSync(p)
    } catch {
      return false
    }
  })
}

async function getBrowser() {
  if (browserPromise) return browserPromise

  // Remote browser (Browser Forest and friends): connect over WebSocket
  // instead of launching a local Chromium. Keeps the Node host tiny.
  const endpoint = process.env.BROWSER_WS_ENDPOINT
  if (endpoint) {
    const core = await import('puppeteer-core')
    browserPromise = core
      .connect({ browserWSEndpoint: endpoint })
      .then((browser) => {
        browser.on('disconnected', () => {
          browserPromise = null
        })
        return browser
      })
    return browserPromise
  }

  // Serverless (Vercel / Lambda): no system browser, use the packaged Chromium build.
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    const chromium = (await import('@sparticuz/chromium')).default
    const core = await import('puppeteer-core')

    browserPromise = core
      .launch({
        args: chromium.args,
        executablePath: await chromium.executablePath(),
        headless: 'shell',
      })
      .then((browser) => {
        browser.on('disconnected', () => {
          browserPromise = null
        })
        return browser
      })

    return browserPromise
  }

  if (!puppeteer) {
    // Resolved at runtime so a bundler does not try to include an optional package.
    const optional = 'puppeteer'
    puppeteer = await import(optional).catch(() => null)

    if (puppeteer) {
      browserPromise = puppeteer
        .launch({
          headless: true,
          args: launchArgs(),
        })
        .then((browser) => {
          browser.on('disconnected', () => {
            browserPromise = null
          })
          return browser
        })
      return browserPromise
    }

    puppeteer = await import('puppeteer-core').catch(() => null)
    if (!puppeteer) throw new Error('neither puppeteer nor puppeteer-core is installed')
  }

  const path = executable()
  if (!path) throw new Error('no Chromium binary found (set CHROME_PATH, or npm i puppeteer)')

  browserPromise = puppeteer
    .launch({
      executablePath: path,
      headless: true,
      args: launchArgs(),
    })
    .then((browser) => {
      browser.on('disconnected', () => {
        browserPromise = null
      })
      return browser
    })

  return browserPromise
}

async function withSlot(fn) {
  if (running >= MAX_CONCURRENT) {
    await new Promise((resolve) => queue.push(resolve))
  }
  running++
  try {
    return await fn()
  } finally {
    running--
    const next = queue.shift()
    if (next) next()
  }
}

/**
 * Chromium flags. The defaults suit a desktop; a 1 GB container needs fewer
 * renderer processes, which CHROME_ARGS can add without touching this file.
 */
function launchArgs() {
  const base = ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--mute-audio']
  const extra = (process.env.CHROME_ARGS || '').trim()
  return extra ? base.concat(extra.split(/\s+/)) : base
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Some CDNs refuse a request unless it carries a Referer from the player's own
 * site, which a <video> element (and a Roku) cannot produce. The proxy in
 * server/index.mjs sets it; this map lets the capability check below see the
 * same result the proxy would.
 */
const REFERER_HOSTS = {
  'moon.goldenkite.top': 'https://vidy.st/',
  'limesail.top': 'https://vidy.st/',
  'surge.flooderrr.store': 'https://vidlink.pro/',
}

export function refererFor(url) {
  try {
    return REFERER_HOSTS[new URL(url).host] || ''
  } catch {
    return ''
  }
}

/** A link is only useful if it serves bytes outside the player session. */
async function playable(url) {
  try {
    const headers = { range: 'bytes=0-1024' }
    const referer = refererFor(url)
    if (referer) headers.referer = referer
    const res = await fetch(url, { headers })
    return res.status === 200 || res.status === 206
  } catch {
    return false
  }
}

async function snapshot(page) {
  try {
    return await page.evaluate(() => ({
      title: document.title,
      text: (document.body?.innerText || '').replace(/\s+/g, ' ').slice(0, 120),
      buttons: [...document.querySelectorAll('button, [role="button"]')]
        .map((el) => (el.textContent || '').trim())
        .filter(Boolean)
        .slice(0, 5),
    }))
  } catch {
    return { title: '?', text: '?', buttons: [] }
  }
}

async function clickByText(page, pattern) {
  for (const frame of page.frames()) {
    try {
      const hit = await frame.evaluate((source) => {
        const re = new RegExp(source, 'i')
        const nodes = [...document.querySelectorAll('button, [role="button"], a, .play')]
        const node = nodes.find((el) => re.test((el.textContent || '').trim().slice(0, 40)))
        if (!node) return false
        node.scrollIntoView({ block: 'center' })
        node.click()
        return true
      }, pattern)
      if (hit) return true
    } catch {
      /* frame detached */
    }
  }
  return false
}

async function attempt(page, url, media) {
  page.removeAllListeners('request')
  page.removeAllListeners('response')

  page.on('request', (request) => {
    const target = request.url()
    if (!MEDIA_RE.test(target)) return
    if (/manifest\.webmanifest/i.test(target)) return
    if (!media.includes(target)) media.push(target)
  })

  page.on('response', (response) => {
    const type = (response.headers()['content-type'] || '').toLowerCase()
    if (!/^video\/|mpegurl/.test(type)) return
    const target = response.url()
    if (!media.includes(target)) media.push(target)
  })

  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: GOTO_TIMEOUT })

  const deadline = Date.now() + MEDIA_WAIT
  let clicked = false
  while (Date.now() < deadline && media.length === 0) {
    await sleep(400)
    if (media.length) break

    if (!clicked && Date.now() > deadline - 13000) {
      clicked = true
      await clickByText(page, 'play')
      await clickByText(page, 'main server')
    } else if (clicked) {
      await clickByText(page, 'play now')
      await clickByText(page, 'andromeda')
    }
  }
}

const reachability = new Map()

/**
 * Cheap liveness check before driving a browser at a provider. Catches dead
 * hosts and DNS-level interceptions (a filter that redirects to its own
 * warning page) in a second instead of ten.
 */
async function hostReachable(target) {
  let host
  try {
    host = new URL(target).host
  } catch {
    return false
  }
  const hit = reachability.get(host)
  if (hit && Date.now() - hit.at < 5 * 60 * 1000) return hit.ok

  let ok = false
  try {
    const res = await fetch(target, { redirect: 'follow', signal: AbortSignal.timeout(6000) })
    const landed = new URL(res.url).host
    // Same site, allowing a www. prefix: providers redirect to www constantly.
    // A filter's warning page lands somewhere else entirely, which is the case
    // this check exists to catch.
    const strip = (value) => value.replace(/^www\./, '')
    ok = strip(landed) === strip(host) && res.status < 500
  } catch {
    ok = false
  }
  reachability.set(host, { ok, at: Date.now() })
  return ok
}

async function resolveOnce(target) {
  const browser = await getBrowser()
  const page = await browser.newPage()
  await page.setViewport({ width: 1280, height: 800 })

  const tried = []
  let untagged = ''
  let fallback = ''
  const wantMp4 = target.prefer === 'mp4'

  try {
    for (const provider of providersInOrder(target.prefer)) {
      const media = []
      const url = provider.url(target)

      if (!(await hostReachable(url))) {
        tried.push(`${provider.name}: host unreachable`)
        continue
      }

      try {
        await attempt(page, url, media)
      } catch (error) {
        tried.push(`${provider.name}: ${error.message.slice(0, 50)}`)
        continue
      }
      if (!media.length) {
        tried.push(`${provider.name}: none`)
        continue
      }
      if (wantMp4 && /\.m3u8(\?|$)/i.test(media[0])) {
        tried.push(`${provider.name}: hls skipped`)
        continue
      }
      if (!(await playable(media[0]))) {
        tried.push(`${provider.name}: link refused (${new URL(media[0]).host})`)
        continue
      }

      const language = (await audioLanguage(media[0])).toLowerCase()

      // Explicit English, or no declared language at all: take it. Accepting
      // untagged audio keeps playback on the direct-MP4 provider, which is the
      // transport this hardware actually decodes audio from; the HLS providers
      // are the ones that came back silent.
      if (
        !language ||
        language === 'und' ||
        language === 'unk' ||
        language === 'en' ||
        language === 'eng' ||
        language.startsWith('en-')
      ) {
        return media[0]
      }

      // Declared something else: last resort only.
      if (!fallback) fallback = media[0]
      tried.push(`${provider.name}: ${language} audio`)
    }

    if (untagged) return untagged
    if (fallback) return fallback

    const info = await snapshot(page)
    throw new Error(
      `no playable URL (tried ${tried.join(' | ')}; last title="${info.title}", buttons=[${info.buttons.join('|')}])`,
    )
  } finally {
    await page.close().catch(() => {})
  }
}

export async function resolveStream(target) {
  const key = `${target.type}:${target.id}:${target.season ?? 1}:${target.episode ?? 1}`

  const cached = cache.get(key)
  if (cached && Date.now() - cached.at < TTL_MS) return cached.url
  if (inflight.has(key)) return inflight.get(key)

  const job = withSlot(() => resolveOnce(target))
    .then((url) => {
      cache.set(key, { url, at: Date.now() })
      return url
    })
    .finally(() => inflight.delete(key))

  inflight.set(key, job)
  return job
}

export function resolverStatus() {
  return {
    chromium: executable() || null,
    cached: cache.size,
    busy: running,
    queued: queue.length,
    preference: PREFERENCE,
    providers: providersInOrder(undefined).map((provider) => provider.name),
  }
}
