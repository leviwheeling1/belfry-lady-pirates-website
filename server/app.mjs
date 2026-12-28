import { pageHtml } from './page.mjs'
import express from 'express'
import compression from 'compression'
import helmet from 'helmet'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { database } from './db.mjs'
import { admin } from './admin.mjs'
import { createStore, startFeed } from './feed.mjs'
import { isFinal } from './arbiter.mjs'
import { startHighlightSync, withHighlights } from './highlights.mjs'
import { hudlFrame, imageHosts } from '../src/lib/hudl.mjs'

const root = resolve(import.meta.dirname, '..')
const dev = process.argv.includes('--dev')
const server = express()
const db = database()
const store = withHighlights(createStore(db), db)
if (process.env.RENDER) server.set('trust proxy', 1)
server.disable('x-powered-by')
server.use(compression())
server.use(
  helmet({
    strictTransportSecurity: process.env.RENDER ? undefined : false,
    contentSecurityPolicy: dev
      ? false
      : {
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            fontSrc: ["'self'"],
            imgSrc: ["'self'", 'data:', 'blob:', ...imageHosts],
            frameSrc: [hudlFrame],
            objectSrc: ["'none'"],
            frameAncestors: ["'none'"],
            upgradeInsecureRequests: process.env.RENDER ? [] : null,
          },
        },
  }),
)
server.get('/healthz', (_req, res) => res.type('text/plain').send('ok'))
const graphicCache = new Map()
async function sendGraphic(res, id, fields, draw) {
  const key = JSON.stringify(fields)
  let cached = graphicCache.get(id)
  if (cached?.key !== key) {
    const data = import('./graphic.mjs').then(draw).catch((e) => {
      if (graphicCache.get(id)?.data === data) graphicCache.delete(id)
      throw e
    })
    cached = { key, data }
    graphicCache.set(id, cached)
  }
  res
    .type('png')
    .set('Cache-Control', 'no-cache')
    .send(await cached.data)
}
server.get('/results/:id.png', async (req, res) => {
  const game = (await store.read()).schedule.find((x) => x.id === req.params.id && isFinal(x))
  if (!game) return res.sendStatus(404)
  return sendGraphic(res, 'game-' + game.id, [game.date, game.status, game.opponent, game.site], (m) =>
    m.graphic(game),
  )
})
server.get('/cards/:id.png', async (req, res) => {
  const { players, season } = await store.read()
  const p = players.find((x) => x.id === req.params.id)
  if (!p) return res.sendStatus(404)
  return sendGraphic(
    res,
    'player-' + p.id,
    [season, p.photo, p.PLAYER, p.NUMBER, p.GP, p.PPG, p.RPG, p.APG],
    async (m) => m.playerGraphic(p, season, p.photo ? await uploaded(p.photo.slice(7, -5)) : undefined),
  )
})
async function uploaded(id) {
  if (!db || !/^[a-f0-9-]{36}$/.test(id)) return
  const result = await db.query('SELECT image FROM lp_media WHERE id=$1', [id])
  return result.rows[0]?.image
}
server.use('/api/admin', admin(db, store))
server.get('/api/belfry', async (_req, res) => res.set('Cache-Control', 'no-cache').json(await store.read()))
server.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }))
server.get('/media/:id.webp', async (req, res) => {
  const data = await store.read(),
    path = req.path
  if (![...data.stories, ...data.players].some((p) => p.photo === path)) return res.sendStatus(404)
  const image = await uploaded(req.params.id)
  if (!image) return res.sendStatus(404)
  res.set('Cache-Control', 'no-cache').type('webp').send(image)
})
const vite = dev
  ? await (await import('vite')).createServer({ server: { middlewareMode: true }, appType: 'custom' })
  : null
const prod = dev ? null : await import('../.ssr/entry-server.js')
const template = dev ? null : await readFile(resolve(root, 'dist/index.html'), 'utf8')
if (dev) server.use(vite.middlewares)
else {
  server.use('/assets', express.static(resolve(root, 'dist/assets'), { maxAge: '365d', immutable: true }))
  server.use('/images', express.static(resolve(root, 'dist/images'), { index: false, maxAge: '1h' }))
  server.get(
    ['/flag.svg', '/lady.svg', '/belfry.svg', '/grain.svg', '/robots.txt'],
    express.static(resolve(root, 'dist'), { maxAge: '1h' }),
  )
  server.get('/index.html', (_req, res) => res.redirect(308, '/'))
}
server.get(/.*/, async (req, res) => {
  if (/\.[a-z\d]{2,8}$/i.test(req.path) && req.path !== '/index.html') return res.sendStatus(404)
  const path = req.path.replace(/\/+$/, '') || '/'
  const [data, module, html] = await Promise.all([
    store.read(),
    dev ? vite.ssrLoadModule('/src/entry-server.tsx') : prod,
    dev
      ? readFile(resolve(root, 'index.html'), 'utf8').then((h) => vite.transformIndexHtml(req.originalUrl, h))
      : template,
  ])
  const state = { path, data, now: Date.now() }
  const page = module.render(state)
  if (path.startsWith('/admin')) res.set('X-Robots-Tag', 'noindex')
  const body = pageHtml(html, state, page)
  res.set('Cache-Control', 'private,no-store').status(page.status).type('html').send(body)
})
server.use((err, req, res, _next) => {
  if (dev) vite.ssrFixStacktrace(err)
  if (dev) console.error(err.name, err.message?.replace(/postgres(ql)?:\/\/\S+/g, '[redacted]').slice(0, 180))
  const status = err.status >= 400 && err.status < 500 ? err.status : 500
  res
    .status(status)
    .json({ error: status === 413 ? 'Upload too large.' : 'Could not load this request. Please try again.' })
})
startFeed(db, store.reset)
startHighlightSync(db, store.reset)
const port = Number(process.env.PORT || 4321)
const listener = server.listen(port, process.env.RENDER ? '0.0.0.0' : '127.0.0.1', () =>
  console.log('Lady Pirates listening on port', port),
)
process.on('SIGTERM', () =>
  listener.close(async () => {
    await vite?.close()
    await db?.end()
    process.exit(0)
  }),
)
