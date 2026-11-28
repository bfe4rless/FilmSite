import { resolveStream } from '../server/resolver.mjs'

/**
 * Serverless version of the resolver for Vercel.
 *
 * Same logic as the Node server, with the browser coming from @sparticuz/chromium because
 * the platform has no system Chrome. Hobby functions may run up to 300s (see vercel.json),
 * so a cold resolve has room.
 */
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', process.env.ALLOWED_ORIGINS || '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  res.setHeader('Cache-Control', 'no-store')

  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return
  }

  const query = req.query || {}
  const type = query.type === 'tv' ? 'tv' : 'movie'
  const id = Number(query.id)
  const season = Number(query.season || 1)
  const episode = Number(query.episode || 1)
  const title = typeof query.title === 'string' ? query.title.slice(0, 120) : undefined

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ ok: false, error: 'bad id' })
    return
  }

  try {
    const url = await resolveStream({ type, id, season, episode, title })
    res.status(200).json({ ok: true, url, resolvedAt: Date.now() })
  } catch (error) {
    console.warn('[resolve] failed', type, id, error?.message)
    res.status(502).json({ ok: false, error: error?.message || 'resolver failed' })
  }
}
