import fs from 'node:fs'

/**
 * Stream resolver.
 *
 * The provider refuses to be embedded safely (sandbox detected, CSP breaks it, and its
 * origin blocks the wisp tunnel), but it still has to hand a playable URL to a <video>
 * element. So we drive it in a headless browser on the server, watch the network, and take
 * that URL. The client then plays the file directly: no iframe, no third-party scripts, no
 * pop-unders, and the video bytes never touch this server.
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

  // Serverless (Vercel / Lambda): the platform has no system browser, so use the packaged
  // Chromium build meant for it.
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

  // Full `puppeteer` (which downloads its own Chrome) is preferred on a server; locally we
  // fall back to puppeteer-core with a system browser.
  if (!puppeteer) {
    // Resolved at runtime so the bundler does not try to include an optional package.
    const optional = 'puppeteer'
    puppeteer = await import(optional).catch(() => null)
    if (puppeteer) {
      browserPromise = puppeteer
        .launch({
          headless: true,
          args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--mute-audio'],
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
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--mute-audio'],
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

function playerUrl({ type, id, season, episode }) {
  // Their own routes are the reliable entry point. Going in through vidstuck.cc/embed made
  // the request pass a backend that is frequently rate limited, which is what produced
  // "provider showed a different title" and "no playable URL".
  if (type === 'tv') {
    return `https://zxcstream.com/watch/tv/${id}/${season || 1}/${episode || 1}`
  }
  return `https://zxcstream.com/details/movie/${id}`
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function resolveOnce(target) {
  const browser = await getBrowser()
  const page = await browser.newPage()
  await page.setViewport({ width: 1280, height: 800 })

  const found = []

  page.on('request', (request) => {
    const url = request.url()
    if (!MEDIA_RE.test(url)) return
    if (/manifest\.webmanifest/i.test(url)) return
    if (!found.includes(url)) found.push(url)
  })

  // Some CDNs serve video with no file extension, so the content type is checked too.
  page.on('response', (response) => {
    const type = (response.headers()['content-type'] || '').toLowerCase()
    if (!/^video\/|mpegurl/.test(type)) return
    const url = response.url()
    if (!found.includes(url)) found.push(url)
  })

  const clickByText = async (pattern) => {
    for (const frame of page.frames()) {
      try {
        const hit = await frame.evaluate((source) => {
          const re = new RegExp(source, 'i')
          const nodes = [...document.querySelectorAll('button, [role="button"], a')]
          const node = nodes.find((el) => re.test((el.textContent || '').trim()))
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

  try {
    await page.goto(playerUrl(target), { waitUntil: 'domcontentloaded', timeout: 45000 })

    // "Play Now" first; a named server only if nothing plays. Reaching for a backup mirror
    // early sends the resolver down a dead source.
    for (let round = 0; round < 6 && found.length === 0; round++) {
      await clickByText('play now')
      await sleep(2000)
    }
    for (let round = 0; round < 4 && found.length === 0; round++) {
      await clickByText('main server')
      await clickByText('andromeda')
      await sleep(2500)
    }
    for (let round = 0; round < 3 && found.length === 0; round++) {
      await clickByText('backup')
      await sleep(2500)
    }

    // Give late media requests a moment (some players start after a spinner).
    for (let i = 0; i < 25 && found.length === 0; i++) await sleep(1000)

    if (!found.length) throw new Error('no playable URL was requested')

    // The provider has been seen serving a different title for a given TMDB id. Text is a
    // weak signal (some builds render the title as an image), so log it rather than refuse.
    if (target.title) {
      try {
        const seen = (await page.evaluate(() => document.body.innerText || ''))
          .toLowerCase()
          .replace(/[^a-z0-9 ]+/g, ' ')
        const wanted = target.title
          .toLowerCase()
          .replace(/[^a-z0-9 ]+/g, ' ')
          .split(' ')
          .filter((word) => word.length >= 4)
        if (wanted.length && !wanted.some((word) => seen.includes(word))) {
          console.warn(`[resolve] title check inconclusive (wanted "${target.title}")`)
        }
      } catch {
        /* page navigated away */
      }
    }

    return found[0]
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
  }
}
