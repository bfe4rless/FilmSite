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
  // the request pass a backend that is frequently rate limited.
  if (type === 'tv') {
    return `https://zxcstream.com/watch/tv/${id}/${season || 1}/${episode || 1}`
  }
  return `https://zxcstream.com/details/movie/${id}`
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function snapshot(page) {
  try {
    return await page.evaluate(() => ({
      title: document.title,
      text: (document.body?.innerText || '').replace(/\s+/g, ' ').slice(0, 140),
      buttons: [...document.querySelectorAll('button, [role="button"]')]
        .map((el) => (el.textContent || '').trim())
        .filter(Boolean)
        .slice(0, 6),
    }))
  } catch {
    return { title: '?', text: '?', buttons: [] }
  }
}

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
          const nodes = [...document.querySelectorAll('button, [role="button"], a, div[class*="server"]')]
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

  try {
    await page.goto(playerUrl(target), { waitUntil: 'domcontentloaded', timeout: 25000 })

    // Wait for the play control instead of burning fixed sleeps.
    let clickedPlay = false
    for (let i = 0; i < 30 && !clickedPlay && found.length === 0; i++) {
      clickedPlay = await clickByText('play now')
      if (!clickedPlay) await sleep(300)
    }

    // Poll for media; nudge the server list every couple of seconds.
    const deadline = Date.now() + 22000
    let nudgeAt = Date.now()
    while (Date.now() < deadline && found.length === 0) {
      await sleep(250)
      if (found.length) break
      if (Date.now() >= nudgeAt) {
        await clickByText('main server')
        await clickByText('andromeda')
        nudgeAt = Date.now() + 2500
      }
    }

    if (!found.length) {
      const info = await snapshot(page)
      const frames = page.frames().length
      throw new Error(
        `no playable URL (title="${info.title}", buttons=[${info.buttons.join('|')}], frames=${frames}, text="${info.text}")`,
      )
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
