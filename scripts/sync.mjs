import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import pg from 'pg'
import { photoAssets } from './photo-assets.mjs'
import { publicClips } from '../server/hudl.mjs'
import { readClips } from '../server/highlights.mjs'
import { published, season } from '../server/feed.mjs'
import { collectOpen } from '../server/open-feed.mjs'
import { isFinal } from '../server/arbiter.mjs'
import { graphic, playerGraphic } from '../server/graphic.mjs'
const host = process.env.LP_SITE_ORIGIN
const syncKey = process.env.LP_SYNC_KEY
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
async function send(path, body) {
  const r = await fetch(host + '/sync/' + path, {
    method: body ? 'POST' : 'GET',
    body,
    headers: {
      'x-lp-sync': syncKey,
      'content-type': typeof body === 'string' ? 'application/json' : 'application/octet-stream',
    },
    redirect: 'error',
    signal: AbortSignal.timeout(40000),
  })
  if (!r.ok) throw Error('Sites sync ' + path.split('/')[0] + ' returned ' + r.status)
  return r
}
async function upload(data, db, updated) {
  const old = await (await send('current')).json()
  const files = {}
  let uploaded = 0
  async function add(path, bytes) {
    const digest = hash(bytes)
    files[path] = digest
    if (digest !== old.files[path]) {
      await send('file/' + digest, bytes)
      uploaded++
    }
  }
  const media = new Map()
  for (const path of new Set([...data.stories, ...data.players].map((p) => p.photo).filter(Boolean))) {
    assert.match(path, /^\/media\/[a-f0-9-]{36}\.webp$/)
    const result = await db.query('SELECT image FROM lp_media WHERE id=$1', [path.slice(7, -5)])
    media.set(path, result.rows[0].image)
    await add(path, media.get(path))
  }
  for (const p of data.players)
    await add('/cards/' + p.id + '.png', await playerGraphic(p, data.season, media.get(p.photo)))
  for (const g of data.schedule.filter(isFinal)) await add('/results/' + g.id + '.png', await graphic(g))
  await send('current', JSON.stringify({ data, files, updated }))
  const r = await fetch(host + '/api/belfry', { signal: AbortSignal.timeout(15000), redirect: 'error' })
  assert.ok(r.ok)
  const actual = await r.json()
  if (hash(JSON.stringify(actual)) !== hash(JSON.stringify(data))) throw Error('Public readback mismatch')
  console.log('Verified published data. Updated %d of %d image files.', uploaded, Object.keys(files).length)
}
async function main() {
  for (const flag of process.argv.slice(2)) {
    assert.ok(['--art-only', '--publish-only', '--collect-only'].includes(flag), 'Unknown sync option')
  }
  assert.ok(
    host && new URL(host).origin === host && host.startsWith('https://'),
    'Set LP_SITE_ORIGIN to an HTTPS origin',
  )
  assert.ok(syncKey?.length === 80)
  // An artwork release is independent of the scheduled roster and score sync.
  // Existing keys are immutable. Only the next site version references these bytes.
  if (process.argv.includes('--art-only')) {
    let count = 0
    for await (const { digest, bytes } of photoAssets()) {
      const result = await send('file/' + digest, bytes)
      await result.text()
      count++
    }
    console.log('Verified upload of %d photos and wallpapers.', count)
    return
  }
  const uri = new URL(process.env.LP_FEED_DATABASE)
  if (
    uri.protocol !== 'postgresql:' ||
    uri.username !== 'lp_feed_sync' ||
    uri.pathname !== '/lady_pirates' ||
    uri.host !== 'db-prod-pooler.example.invalid'
  )
    throw Error('Incorrect feed configuration')
  uri.search = '?sslmode=verify-full'
  const db = new pg.Client({
    connectionString: uri.href,
    connectionTimeoutMillis: 15000,
    query_timeout: 20000,
    application_name: 'belfry-feed',
  })
  await db.connect()
  try {
    const updated = Date.now()
    const {
      rows: [row],
    } = await db.query(
      'SELECT payload,paused,last_attempt,last_attempt::text AS stamp FROM lp_feed WHERE season=$1',
      [season],
    )
    assert.ok(row && !row.paused, 'Season import paused')
    let next = row.payload,
      errors = []
    if (
      !process.argv.includes('--publish-only') &&
      (!row.last_attempt || updated - row.last_attempt > 3600000 || process.env.MANUAL_REFRESH === 'true') &&
      updated < Date.parse('2027-05-01')
    ) {
      const result = await collectOpen(next)
      next = result.next
      errors = result.errors
      const saved = await db.query(
        'UPDATE lp_feed SET payload=$2,issue=$3,last_attempt=now() WHERE season=$1 AND NOT paused AND payload=$4 AND last_attempt IS NOT DISTINCT FROM $5::timestamptz RETURNING season',
        [season, next, errors.join('. ') || null, row.payload, row.stamp],
      )
      if (saved.rowCount !== 1) throw Error('Another updater changed this season')
    }
    const {
      rows: [editor],
    } = await db.query('SELECT content FROM lp_content WHERE season=$1', [season])
    const data = published(next, editor.content)
    console.log(
      '%s · %d players · %d results · %d box scores',
      data.record,
      data.players.length,
      data.finals,
      data.reports,
    )
    if (!process.argv.includes('--collect-only')) {
      // A restricted export account may lack access to the video tables. Never fall back to hidden seeds.
      try {
        data.highlights = publicClips(await readClips(db), data.schedule)
      } catch {
        data.highlights = []
      }
      await upload(data, db, updated)
    }
    if (errors.length) throw Error(errors.join('. '))
  } finally {
    await db.end()
  }
}
main().catch((e) => {
  const reason = e.message
    ?.replace(/postgres(ql)?:\/\/\S+/gi, '[database]')
    .replaceAll(process.env.LP_SYNC_KEY || '__none__', '[key]')
    .slice(0, 230)
  console.error('Sync failed:', e.code ?? '', reason)
  process.exitCode = 1
})
