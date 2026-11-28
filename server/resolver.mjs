import fs from 'node:fs'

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

const PROVIDERS = [
  {
    name: 'zxcstream',
    url: ({ type, id, season, episode }) =>
      type === 'tv'
        ? `https://zxcstream.com/watch/tv/${id}/${season || 1}/${episode || 1}`
        : `https://zxcstream.com/details/movie/${id}`,
  },,
  {
    name: 'vidlink',
    url: ({ type, id, season, episode }) =>
      type === 'tv'
        ? `https://vidlink.pro/tv/${id}/${season || 1}/${episode || 1}`
        : `https://vidlink.pro/movie/${id}`,
  },
  {
    name: 'vidy',
    url: ({ type, id, season, episode }) =>
      type === 'tv'
        ? `https://vidy.st/tv/${id}/${season || 1}/${episode || 1}`
        : `https://vidy.st/movie/${id}`,
  },
]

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

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** A link is only useful if it serves bytes outside the player session. */
async function playable(url) {
  try {
    const res = await fetch(url, { headers: { range: 'bytes=0-1024' } })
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

  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 })

  const deadline = Date.now() + 17000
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

async function resolveOnce(target) {
  const browser = await getBrowser()
  const page = await browser.newPage()
  await page.setViewport({ width: 1280, height: 800 })

  const tried = []

  try {
    for (const provider of PROVIDERS) {
      const media = []
      const url = provider.url(target)
      try {
        await attempt(page, url, media)
      } catch (error) {
        tried.push(`${provider.name}: ${error.message.slice(0, 50)}`)
        continue
      }
      if (media.length) {
        if (await playable(media[0])) return media[0]
        tried.push(`${provider.name}: link refused (${new URL(media[0]).host})`)
        continue
      }
      tried.push(`${provider.name}: none`)
    }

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
    providers: PROVIDERS.map((provider) => provider.name),
  }
}
