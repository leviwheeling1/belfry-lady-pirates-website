import express from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import sharp from 'sharp'
import { season, published, emptyContent } from './feed.mjs'
import { adminHighlights } from './highlights.mjs'

const optional = (s) => s.or(z.literal('')).optional()
const safeLink = optional(z.url({ protocol: /^https$/ }).max(900))
const media = optional(z.string().regex(/^\/media\/[a-f0-9-]{36}\.webp$/))
const num = z.string().regex(/^(?:\d{1,4}(?:\.\d{1,3})?|\.\d{1,3})$/)
const key = z.string().regex(/^[a-z0-9-]{1,80}$/)
const line = z.string().trim().min(1).max(100)
const game = z.strictObject({
  date: z.iso
    .date()
    .refine((d) => d >= '2026-07-01' && d <= '2027-06-30')
    .optional(),
  time: optional(z.string().regex(/^(?:[1-9]|1[0-2]):[0-5]\d [AP]M$/)),
  opponent: line.optional(),
  site: z.enum(['vs', '@']).optional(),
  venue: optional(z.string().max(160)),
  watch: safeLink,
  recap: optional(z.string().max(1800)),
  status: z
    .string()
    .regex(/^(?:Scheduled|Cancelled|Postponed|Scrimmage|[WL] \d{1,3}-\d{1,3})$/)
    .refine((value) => {
      const a = value.match(/^([WL]) (\d+)-(\d+)$/)
      return !a || (a[1] === 'W' ? +a[2] > +a[3] : +a[2] < +a[3])
    })
    .optional(),
})
const person = z.strictObject({
  name: line.optional(),
  number: optional(z.string().regex(/^\d{1,2}$/)),
  position: optional(z.string().max(50)),
  grade: optional(z.string().max(35)),
  bio: optional(z.string().max(800)),
  photo: media,
  stats: z
    .partialRecord(z.enum(['PPG', 'APG', 'RPG', 'BPG', 'SPG', 'GP', 'REB', 'AST', 'BLK', 'STL', '3FGM']), num)
    .optional(),
})
const story = z.strictObject({
  id: z.uuid(),
  year: z.number().int().min(1900).max(2100),
  title: line,
  body: z.string().trim().min(1).max(3000),
  source: safeLink,
  published: z.boolean(),
  photo: media,
})
export const editSchema = z.strictObject({
  revision: z.number().int().min(0),
  note: z.string().trim().min(1).max(160),
  content: z.strictObject({
    games: z.record(z.string().regex(/^\d+$/), game),
    players: z.record(key, person),
    announcement: z.string().max(180),
    coach: z.string().max(85),
    stories: z.array(story).max(300),
  }),
})
export async function save(db, store, input) {
  // Conditional update + history in a single atomic statement. Stale revisions never win.
  const {
    rows: [row],
  } = await db.query(
    `WITH changed AS (
    UPDATE lp_content SET content=$3, revision=revision+1
    WHERE season=$1 AND revision=$2 RETURNING season,revision,content)
    INSERT INTO lp_revisions (season,revision,editor,note,content)
    SELECT season,revision,'Owner',$4,content FROM changed RETURNING revision`,
    [season, input.revision, input.content, input.note],
  )
  if (row) store.reset()
  return row?.revision
}
const cookie = 'lp_owner'
const digest = (v) => createHmac('sha256', process.env.LP_SESSION_SECRET).update(v).digest('hex')
const session = (req) =>
  digest((req.headers.cookie || '').match(/(?:^|;\s*)lp_owner=([a-f0-9]{64})\b/)?.[1] || 'absent')
const unavailable = (res) =>
  res.status(503).json({ error: 'Administration is offline. Check the database and admin configuration.' })
export function admin(db, store) {
  const app = express.Router()
  app.use((req, res, next) => {
    res.set('Cache-Control', 'private,no-store')
    if (
      !db ||
      !(process.env.LP_ADMIN_PASSWORD?.length >= 16) ||
      !(process.env.LP_SESSION_SECRET?.length >= 32)
    )
      return unavailable(res)
    if (
      req.method !== 'GET' &&
      (req.get('x-lp-editor') !== '1' ||
        (req.get('origin') && req.get('origin') !== req.protocol + '://' + req.get('host')))
    )
      return res.status(403).json({ error: 'Open the editor on this site.' })
    next()
  })
  app.use(express.json({ limit: '512kb' }))
  app.post(
    '/login',
    rateLimit({
      windowMs: 15 * 60000,
      limit: 8,
      skipSuccessfulRequests: true,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'Too many attempts. Try again in 15 minutes.' },
    }),
    async (req, res) => {
      const input = req.body?.password
      if (
        typeof input !== 'string' ||
        input.length > 512 ||
        !timingSafeEqual(Buffer.from(digest(input)), Buffer.from(digest(process.env.LP_ADMIN_PASSWORD)))
      )
        return res.status(401).json({ error: 'Incorrect password.' })
      const value = randomBytes(32).toString('hex')
      await db.query('DELETE FROM lp_sessions WHERE expires_at < now()')
      await db.query("INSERT INTO lp_sessions(digest,expires_at) VALUES($1,now()+interval '8 hours')", [
        digest(value),
      ])
      res
        .cookie(cookie, value, {
          secure: !!process.env.RENDER || req.secure,
          httpOnly: true,
          sameSite: 'strict',
          path: '/api/admin',
          maxAge: 28800000,
        })
        .json({ ok: true })
    },
  )
  app.use(async (req, res, next) => {
    if (!req.headers.cookie?.includes(cookie + '='))
      return res.status(401).json({ error: 'Sign in to edit.' })
    const result = await db.query('SELECT 1 FROM lp_sessions WHERE digest=$1 AND expires_at>now()', [
      session(req),
    ])
    if (!result.rowCount) return res.status(401).json({ error: 'Sign in to edit.' })
    next()
  })
  adminHighlights(app,db,store)
  app.post('/logout', async (req, res) => {
    await db.query('DELETE FROM lp_sessions WHERE digest=$1', [session(req)])
    res.clearCookie(cookie, { path: '/api/admin' }).json({ ok: true })
  })
  app.get('/', async (req, res) => {
    const r = await store.current()
    const { rows } = await db.query(
      'SELECT revision,editor,note,saved_at FROM lp_revisions WHERE season=$1 ORDER BY revision DESC LIMIT 30',
      [season],
    )
    res.json({
      revision: r.revision,
      content: r.content,
      original: published(r.payload, emptyContent),
      history: rows,
      issue: r.issue,
      enabled: process.env.ARBITER_FETCH_ENABLED === 'true',
      nextAt: r.paused ? null : r.next_at,
      branch: db.branch,
    })
  })
  app.get('/revision/:id', async (req, res) => {
    if (!/^\d{1,9}$/.test(req.params.id)) return res.sendStatus(404)
    if (req.params.id === '0') return res.json(emptyContent)
    const {
      rows: [entry],
    } = await db.query('SELECT content FROM lp_revisions WHERE season=$1 AND revision=$2', [
      season,
      req.params.id,
    ])
    if (!entry) return res.status(404).json({ error: 'Version not found.' })
    res.json(entry.content)
  })
  app.get('/photo/:id.webp', async (req, res) => {
    if (!z.uuid().safeParse(req.params.id).success) return res.sendStatus(404)
    const {
      rows: [photo],
    } = await db.query('SELECT image FROM lp_media WHERE id=$1', [req.params.id])
    if (!photo) return res.sendStatus(404)
    res.type('webp').send(photo.image)
  })
  app.post('/preview', async (req, res) => {
    const input = editSchema.safeParse({ revision: 0, note: 'Preview', content: req.body?.content })
    if (!input.success)
      return res.status(400).json({ error: 'Check ' + input.error.issues[0].path.join(' / ') + '.' })
    const row = await store.current()
    res.json(published(row.payload, input.data.content))
  })
  app.put('/', async (req, res) => {
    const parsed = editSchema.safeParse(req.body)
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      return res
        .status(400)
        .json({ error: 'Check ' + issue.path.join(' / ') + '. Use a valid date, time or score.' })
    }
    const revision = await save(db, store, parsed.data)
    if (!revision) return res.status(409).json({ error: 'A newer version exists. Reload before publishing.' })
    res.json({ revision, data: await store.read() })
  })
  app.post(
    '/photo',
    express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '8mb' }),
    async (req, res) => {
      let out
      try {
        if (!Buffer.isBuffer(req.body)) throw Error()
        const pic = sharp(req.body, { limitInputPixels: 32000000 })
        const { format } = await pic.metadata()
        if (!['jpeg', 'png', 'webp'].includes(format)) throw Error()
        out = await pic
          .rotate()
          .resize(1280, 1400, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 83 })
          .toBuffer()
        if (out.length >= 1500000) throw Error()
      } catch {
        return res.status(400).json({ error: 'Choose a smaller JPG, PNG or WebP.' })
      }
      const id = randomUUID()
      await db.query('INSERT INTO lp_media(id,image) VALUES($1,$2)', [id, out])
      res.json({ photo: '/media/' + id + '.webp' })
    },
  )
  return app
}
