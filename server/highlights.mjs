import { readFile } from 'node:fs/promises'
import { randomUUID, createHash } from 'node:crypto'
import { z } from 'zod'
import {
  HighlightError,
  matchingGame,
  normalizeHighlight,
  parseCatalog,
  publicClips,
  reviewLinks,
  scheduleClips,
  starter,
} from './hudl.mjs'
import { allGames } from '../src/lib/results.mjs'
import { varsity } from '../src/lib/hudl.mjs'

const ddl = new URL('./highlights.sql', import.meta.url)
const maxBytes = 3_000_000
const installation = new WeakMap()
export async function installHighlights(db) {
  if (!installation.has(db))
    installation.set(
      db,
      (async () => {
        await db.query(await readFile(ddl, 'utf8'))
        await db.query(
          `INSERT INTO lp_highlights(id,metadata) SELECT item->>'id',item
      FROM jsonb_array_elements($1::jsonb) item ON CONFLICT DO NOTHING`,
          [JSON.stringify(starter)],
        )
      })().catch((e) => {
        installation.delete(db)
        throw e
      }),
    )
  return installation.get(db)
}

const sourceError = (message) => new HighlightError(message)
async function readFeed(config, request, etag) {
  const raw = config.HUDL_FEED_URL
  if (!URL.canParse(raw)) throw sourceError('Check HUDL_FEED_URL.')
  const url = new URL(raw)
  if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.port)
    throw sourceError('Configure an authorized HTTPS metadata feed.')
  if (['fan.hudl.com', 'www.hudl.com', 'hudl.com'].includes(url.hostname))
    throw sourceError('Use an authorized JSON feed. Hudl watch pages are not feeds.')
  const headers = { accept: 'application/json' }
  if (config.HUDL_FEED_TOKEN) headers.authorization = 'Bearer ' + config.HUDL_FEED_TOKEN
  if (etag) headers['if-none-match'] = etag
  const res = await request(url, { headers, redirect: 'error', signal: AbortSignal.timeout(15000) })
  if (res.status === 304 && etag) return { items: [], etag }
  if (!res.ok) {
    const err = sourceError('Metadata feed returned HTTP ' + res.status + '.')
    const value = res.headers.get('retry-after')
    if (value) {
      const retry = /^\d+$/.test(value) ? Date.now() + Number(value) * 1000 : Date.parse(value)
      if (Number.isFinite(retry) && retry > Date.now() && retry < 8.64e15) err.retry = new Date(retry)
    }
    await res.body?.cancel()
    throw err
  }
  if (!/^application\/(?:[\w.-]+\+)?json\b/i.test(res.headers.get('content-type') || '') || !res.body) {
    await res.body?.cancel()
    throw sourceError('Expected authorized highlight metadata in JSON format.')
  }
  let bytes = 0
  const chunks = []
  for await (const chunk of res.body) {
    bytes += chunk.byteLength
    if (bytes > maxBytes) throw sourceError('Feed exceeds 3 MB. Split the archive into imports.')
    chunks.push(chunk)
  }
  let json
  try {
    json = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw sourceError('The metadata feed did not return valid JSON.')
  }
  return { items: parseCatalog(json, 2000, true), etag: res.headers.get('etag') }
}

async function archiveLinks(db) {
  const { rows } = await db.query(`SELECT payload->'schedule' AS games, content->'games' AS edits
    FROM lp_feed LEFT JOIN lp_content USING(season)`)
  return scheduleClips(
    rows.flatMap(({ games, edits }) => (games || []).map((g) => ({ ...g, ...edits?.[g.id] }))),
  )
}

// A single statement commits the entire batch and its checkpoint. A late worker cannot undo
// a newer sync. An omitted video is preserved, an explicit tombstone immediately unlists it.
const finish = `WITH saved AS (
  UPDATE lp_highlight_sync SET last_success=now(),issue=NULL,token=NULL,etag=$3,source_key=$4,retry_at=NULL
    WHERE org=21194 AND token=$1 RETURNING org
), incoming AS (
  SELECT item FROM jsonb_array_elements($2::jsonb) item
  WHERE item->>'teamId'='162927' OR EXISTS (
    SELECT 1 FROM lp_highlights h WHERE h.id=item->>'id' AND h.metadata->>'teamId'='162927'
  )
), archived AS (
  INSERT INTO lp_highlights(id,metadata)
    SELECT item->>'id',item FROM saved, jsonb_array_elements($5::jsonb) item
    WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements($2::jsonb) remote WHERE remote->>'id'=item->>'id')
    ON CONFLICT DO NOTHING RETURNING id
), merged AS (
  INSERT INTO lp_highlights AS h(id,metadata)
    SELECT item->>'id', item FROM saved, incoming
    ON CONFLICT(id) DO UPDATE SET metadata=h.metadata || excluded.metadata,
      revision=h.revision+1,updated_at=now()
    WHERE h.metadata IS DISTINCT FROM h.metadata || excluded.metadata
    RETURNING id
) SELECT ((SELECT count(*) FROM merged)+(SELECT count(*) FROM archived))::integer AS changed FROM saved`

export async function syncHighlights(db, { config = process.env, request = fetch, force = false } = {}) {
  await installHighlights(db)
  const token = randomUUID()
  const sourceKey = createHash('sha256')
    .update(config.HUDL_FEED_URL || 'schedule')
    .digest('hex')
  const {
    rows: [state],
  } = await db.query(
    `UPDATE lp_highlight_sync
    SET token=$1,last_attempt=now(),next_at=now()+interval '24 hours'
    WHERE org=21194 AND (retry_at IS NULL OR retry_at<=now()) AND
      (last_attempt IS NULL OR last_attempt<now()-interval '1 minute' OR ($3 AND token IS NULL)) AND
      (next_at<=now() OR $2 OR (token IS NOT NULL AND last_attempt<now()-interval '5 minutes'))
    RETURNING etag,source_key`,
    [token, force, !config.HUDL_FEED_URL],
  )
  if (!state) return { mode: 'waiting' }
  try {
    const archive = await archiveLinks(db)
    const { items, etag } = config.HUDL_FEED_URL
      ? await readFeed(config, request, state.source_key === sourceKey ? state.etag : null)
      : { items: [], etag: null }
    const {
      rows: [saved],
    } = await db.query(finish, [token, JSON.stringify(items), etag, sourceKey, JSON.stringify(archive)])
    return saved ? { mode: 'synced', changed: saved.changed } : { mode: 'waiting' }
  } catch (error) {
    const message =
      error instanceof HighlightError
        ? error.message
        : 'Cannot refresh highlights. Check the connection and data format.'
    await db.query(
      `UPDATE lp_highlight_sync SET issue=$2, token=NULL,retry_at=$3,
      next_at=greatest(next_at,$3) WHERE org=21194 AND token=$1`,
      [token, message, error.retry ?? null],
    )
    return { mode: 'failed', error: message }
  }
}

export function startHighlightSync(db, reset) {
  if (!db || (!process.env.RENDER && !process.env.HUDL_FEED_URL) || process.env.HUDL_SYNC_MODE === 'cron')
    return
  async function tick() {
    try {
      const result = await syncHighlights(db)
      if (result.mode === 'synced') reset()
      if (result.error) console.warn('Highlights:', result.error)
    } catch {
      console.warn('Highlight database unavailable. Will retry.')
    }
  }
  void tick()
  setInterval(tick, 15 * 60000).unref()
}

const select = `SELECT metadata || edits AS clip, pinned, hidden, revision FROM lp_highlights WHERE metadata->>'teamId'='162927'`
const unpack = ({ clip, ...rest }) => ({ ...clip, ...rest })
export async function readClips(db) {
  const { rows } = await db.query(select + ` AND NOT hidden AND metadata->>'status'='public'`)
  return rows.map(unpack)
}

export function withHighlights(base, db) {
  if (!db) return base
  let cache,
    expires = 0,
    pending,
    generation = 0
  function reset() {
    generation++
    expires = 0
    pending = null
    cache = undefined
    base.reset()
  }
  function current() {
    if (expires > Date.now()) return cache
    if (pending) return pending
    const version = generation
    pending = installHighlights(db)
      .then(() => readClips(db))
      .then((rows) => {
        if (version === generation) {
          cache = rows
          expires = Date.now() + 30000
        }
        return rows
      })
      .catch(() => {
        if (version === generation) expires = Date.now() + 10000
        return cache ?? []
      })
      .finally(() => {
        if (version === generation) pending = null
      })
    return pending
  }
  async function read() {
    const [data, clips] = await Promise.all([base.read(), current()])
    return { ...data, highlights: publicClips(clips ?? [], data.schedule) }
  }
  return { ...base, read, reset }
}

const options = z.strictObject({
  pinned: z.boolean().optional(),
  hidden: z.boolean().optional(),
  gameId: z.union([z.string().regex(/^(?:kh-|bb-)?\d{1,24}$/), z.literal(''), z.null()]).optional(),
  revision: z.int().positive().optional(),
  item: z.record(z.string(), z.unknown()).optional(),
})
function parseInput(body) {
  const result = options.safeParse(body)
  if (!result.success) throw sourceError('Check highlight fields.')
  return result.data
}
function assignment(teamId, gameId, schedule) {
  if (gameId && (teamId !== varsity || !matchingGame({ teamId, gameId }, schedule)))
    throw sourceError('Select a completed Lady Pirates game for girls varsity basketball.')
  return gameId === '' || gameId === undefined ? {} : { gameId }
}

export function adminHighlights(router, db, store) {
  const handler = (fn) => async (req, res) => {
    try {
      await installHighlights(db)
      await fn(req, res)
    } catch (e) {
      if (e instanceof HighlightError) return res.status(400).json({ error: e.message })
      res.status(503).json({ error: 'Highlights unavailable. Check the Lady Pirates database.' })
    }
  }
  router.get(
    '/highlights',
    handler(async (_, res) => {
      const { rows } = await db.query(select + ' ORDER BY updated_at DESC,id')
      const {
        rows: [state],
      } = await db.query(
        `SELECT last_attempt,last_success,next_at,retry_at,issue FROM lp_highlight_sync WHERE org=21194`,
      )
      const schedule = allGames((await store.read()).schedule)
      res.json({
        clips: rows.map(unpack).map((x) => ({ ...x, match: matchingGame(x, schedule)?.id })),
        schedule,
        state: { ...state, enabled: !!process.env.HUDL_FEED_URL },
      })
    }),
  )
  router.post(
    '/highlights/sync',
    handler(async (_, res) => {
      const result = await syncHighlights(db, { force: true })
      store.reset()
      if (result.mode === 'synced') {
        const data = await store.read()
        result.matched = data.highlights.filter((h) => h.gameId).length
      }
      res.json(result)
    }),
  )
  router.post(
    '/highlights/import',
    handler(async (req, res) => {
      const items = parseCatalog(req.body, 300)
      if (!items.length || items.some((x) => x.status !== 'public'))
        throw sourceError('Import public highlights only.')
      const { rowCount } = await db.query(
        `INSERT INTO lp_highlights(id,metadata)
      SELECT item->>'id',item FROM jsonb_array_elements($1::jsonb) item ON CONFLICT DO NOTHING`,
        [JSON.stringify(items)],
      )
      store.reset()
      res.json({ added: rowCount, skipped: req.body.highlights.length - rowCount })
    }),
  )
  router.post(
    '/highlights/review',
    handler(async (req, res) => {
      const links = reviewLinks(req.body?.links, allGames((await store.read()).schedule))
      const { rows } = await db.query('SELECT id FROM lp_highlights WHERE id=ANY($1::text[])', [
        links.map((h) => h.id),
      ])
      const existing = new Set(rows.map((row) => row.id))
      res.json({ pending: links.filter((h) => !existing.has(h.id)), existing: existing.size })
    }),
  )
  router.post(
    '/highlights',
    handler(async (req, res) => {
      const { item, pinned, hidden, gameId } = parseInput(req.body)
      const schedule = allGames((await store.read()).schedule)
      const game = schedule.find((g) => g.id === gameId)
      const opponent = game?.opponent.replace(/ High School$/i, '')
      const clip = normalizeHighlight(
        game && item
          ? {
              ...item,
              title:
                item.title || 'Belfry ' + (game.site === '@' ? 'at' : 'vs') + ' ' + opponent + ' Highlights',
              opponent: item.opponent || opponent,
              gameDate: item.gameDate || game.date,
            }
          : item,
      )
      if (clip.status !== 'public') throw sourceError('Only add public highlights.')
      const edits = assignment(clip.teamId, gameId, schedule)
      const { rowCount } = await db.query(
        `INSERT INTO lp_highlights(id,metadata,edits,pinned,hidden)
      VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,
        [clip.id, clip, edits, !!pinned, !!hidden],
      )
      if (!rowCount)
        return res.status(409).json({ error: 'Already in your library. Edit the existing highlight.' })
      store.reset()
      res.json({ id: clip.id })
    }),
  )
  router.put(
    '/highlights/:id',
    handler(async (req, res) => {
      const { item, pinned, hidden, gameId, revision } = parseInput(req.body)
      const {
        rows: [current],
      } = await db.query(select + ' AND id=$1', [req.params.id])
      if (!current) return res.status(404).json({ error: 'Unknown highlight.' })
      const { clip } = current
      const edits = {}
      if (item) {
        const fields = [
          'title',
          'sport',
          'team',
          'opponent',
          'gameDate',
          'thumbnailUrl',
          'duration',
          'publishedAt',
          'views',
        ]
        if (Object.keys(item).some((field) => !fields.includes(field)))
          throw sourceError('Check metadata fields.')
        const merged = Object.fromEntries(
          Object.entries({ ...clip, ...item }).filter(([key, value]) => key !== 'gameId' && value != null),
        )
        const valid = normalizeHighlight(merged)
        for (const field of fields)
          if (Object.hasOwn(item, field) && item[field] !== clip[field])
            edits[field] =
              item[field] === null && !['title', 'sport', 'team'].includes(field) ? null : valid[field]
      }
      if (gameId !== undefined)
        Object.assign(edits, assignment(clip.teamId, gameId, allGames((await store.read()).schedule)))
      const { rowCount } = await db.query(
        `UPDATE lp_highlights SET edits=(CASE WHEN $6 THEN edits-'gameId' ELSE edits END) || $3::jsonb,
        pinned=coalesce($4,pinned),hidden=coalesce($5,hidden),revision=revision+1,updated_at=now()
        WHERE id=$1 AND revision=$2`,
        [clip.id, revision, edits, pinned, hidden, gameId === ''],
      )
      if (!rowCount) return res.status(409).json({ error: 'Video changed. Reload before editing.' })
      store.reset()
      res.json({ id: clip.id })
    }),
  )
}
