// Run with npm run test:highlights:db on the designated development database.
// Each run is isolated from existing team tables, and the schema is rolled back.
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import express from 'express'
import assert from 'node:assert/strict'
import { database } from '../server/db.mjs'
import { admin } from '../server/admin.mjs'
import { installHighlights, syncHighlights, withHighlights } from '../server/highlights.mjs'
import { starter } from '../server/hudl.mjs'
import { published, snapshot, emptyContent } from '../server/feed.mjs'

export async function exerciseHighlights(pool) {
  assert.equal(pool?.branch, 'development')
  const db = await pool.connect()
  const schema = 'lp_highlights_test_' + randomBytes(6).toString('hex')
  const store = withHighlights({ read: async () => published(snapshot, emptyContent), reset() {} }, db)
  const app = express()
  const previous = new Map(
    ['LP_SESSION_SECRET', 'LP_ADMIN_PASSWORD', 'HUDL_FEED_URL'].map((k) => [k, process.env[k]]),
  )
  process.env.LP_SESSION_SECRET = randomBytes(32).toString('hex')
  process.env.LP_ADMIN_PASSWORD = randomBytes(32).toString('hex')
  delete process.env.HUDL_FEED_URL
  app.use('/api/admin', admin(db, store))
  const server = app.listen(0, '127.0.0.1')
  try {
    await once(server, 'listening')
    await db.query('BEGIN')
    await db.query('CREATE SCHEMA ' + schema)
    await db.query('SET LOCAL search_path TO ' + schema)
    await db.query(await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8'))
    await installHighlights(db)
    const [first, second] = starter
    const gameId = '103099669'
    const list = async () => (await store.read()).highlights
    const origin = 'http://127.0.0.1:' + server.address().port
    const url = origin + '/api/admin'
    let cookie = ''
    async function call(path, body, expected = 200, method = body ? 'POST' : 'GET') {
      const r = await fetch(url + path, {
        method,
        body: JSON.stringify(body),
        headers: { cookie, origin, 'Content-Type': 'application/json', 'x-lp-editor': '1' },
      })
      if (r.headers.has('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0]
      const data = await r.json()
      assert.equal(r.status, expected, method + ' ' + path + ' ' + (data.error || ''))
      return data
    }
    const edit = (clip, opts, expected = 200) => call('/highlights/' + clip.id, opts, expected, 'PUT')
    const catalog = (...highlights) => ({ organizationId: 21194, highlights })
    const panel = () => call('/highlights')
    const reload = async () => {
      store.reset()
      return list()
    }
    assert.equal((await list()).length, starter.length)
    await call('/highlights', undefined, 401)
    await call('/highlights/sync', {}, 401)
    await call('/login', { password: process.env.LP_ADMIN_PASSWORD })
    assert.equal((await panel()).state.enabled, false)
    assert.deepEqual(await call('/highlights/sync', {}), {
      mode: 'synced',
      matched: starter.length,
      changed: 0,
    })
    await call('/highlights', { item: first }, 409)
    await call('/highlights', { item: { source: 'https://invalid.test/video', title: 'Invalid' } }, 400)
    await call(
      '/highlights',
      { item: { source: first.embedUrl.replace('162927', '155783'), title: 'Wrong team' } },
      400,
    )
    await edit(first, { revision: 1, gameId: '105886234' }, 400)
    await edit(first, { revision: 1, gameId: null, pinned: true, item: { title: 'A staff edit' } })
    assert.equal((await list())[0].gameId, undefined)
    await edit(first, { revision: 1, hidden: true }, 409)
    await edit(first, { revision: 2, gameId })
    assert.equal((await list())[0].gameId, gameId)
    await edit(first, { revision: 3, gameId: '' })
    await edit(second, { revision: 1, hidden: true })
    assert.equal((await list()).length, starter.length - 1)
    const id = 'f'.repeat(24)
    const source = first.embedUrl.replace(first.id, id)
    const review = await call('/highlights/review', { links: [first.originalUrl, source, source].join('\n') })
    assert.equal(review.existing, 1)
    assert.equal(review.pending.length, 1)
    assert.equal(review.pending[0].id, id)
    const titled = await call('/highlights/review', {
      links: 'Belfry at Tolsia • Game Recap • Feb 21, 2026\t' + source,
    })
    assert.equal(titled.pending[0].match, 'kh-489468')
    const noMatch = await call('/highlights/review', { links: '[Belfry at Tolsia](' + source + ')' })
    assert.equal(noMatch.pending[0].match, undefined)
    await call('/highlights/review', { links: first.embedUrl.replace('162927', '155783') }, 400)
    assert.ok((await panel()).schedule.some((g) => g.id === 'kh-489469'))
    const old = { source, title: 'Belfry at Floyd Central • Game Recap • Dec 21, 2026' }
    const iframe = '<iframe src="' + source + '" title="' + old.title + '"></iframe>'
    await call('/highlights', { item: { source: iframe } })
    assert.equal((await list()).find((h) => h.id === id).gameId, gameId)
    const older = { ...old, source: source.replace(id, 'd'.repeat(24)) }
    await call('/highlights/import', catalog(older, {}), 400)
    assert.deepEqual(await call('/highlights/import', catalog(older, older, first)), { added: 1, skipped: 2 })
    assert.equal((await list()).length, starter.length + 1)
    // Synthetic HTTP responses only. No real Hudl requests or secrets in this suite.
    const config = { HUDL_FEED_URL: 'https://example.invalid/belfry', HUDL_FEED_TOKEN: 'test-token' }
    let calls = 0
    const run = (respond, force = false) =>
      syncHighlights(db, {
        config,
        force,
        request: async (url, options) => {
          calls++
          assert.equal(url.href, config.HUDL_FEED_URL)
          assert.equal(options.redirect, 'error')
          assert.equal(options.headers.authorization, 'Bearer test-token')
          return respond(options.headers)
        },
      })
    const due = () => db.query('UPDATE lp_highlight_sync SET last_attempt=NULL, next_at=now(),retry_at=NULL')
    await due()
    const response = () =>
      Response.json(
        catalog({ ...first, views: 23 }, second, second, {
          source: first.embedUrl.replace('162927', '155783'),
          title: 'Wrong team',
        }),
        { headers: { etag: '"v1"' } },
      )
    assert.deepEqual(await run(response), { mode: 'synced', changed: 1 })
    assert.equal((await run(response)).mode, 'waiting')
    assert.equal((await run(response, true)).mode, 'waiting')
    assert.equal(calls, 1)
    const visible = await reload()
    assert.equal(visible.length, starter.length + 1)
    const current = visible.find((h) => h.id === first.id)
    assert.equal(current.title, 'A staff edit')
    assert.equal(current.pinned, true)
    assert.equal(current.views, 23)
    assert.ok(!visible.some((h) => h.id === second.id))
    assert.equal((await panel()).clips.length, starter.length + 2)
    const last = (await panel()).state.last_success
    assert.ok(last)
    await due()
    assert.equal((await run(response)).changed, 0)
    await due()
    assert.equal(
      (
        await run((h) => {
          assert.equal(h['if-none-match'], '"v1"')
          return new Response(null, { status: 304 })
        })
      ).changed,
      0,
    )
    for (const bad of [
      () => Response.json(catalog({ ...first, views: 777 }, {})),
      () => Response.json({ organizationId: 123, highlights: [] }),
      () => new Response('not json'),
      () => new Response(null, { status: 403 }),
      () => {
        throw new Error('sensitive failure details')
      },
      () => new Response(null, { status: 429, headers: { 'Retry-After': '7200' } }),
    ]) {
      await due()
      assert.equal((await run(bad)).mode, 'failed')
      const state = (await panel()).state
      assert.equal(state.last_success, last)
      assert.ok(state.issue && !state.issue.includes('sensitive'))
      assert.deepEqual(await reload(), visible)
    }
    await db.query("UPDATE lp_highlight_sync SET last_attempt=now()-interval '2 minutes'")
    assert.equal((await run(response, true)).mode, 'waiting')
    await due()
    assert.equal(
      (
        await run(() =>
          Response.json(catalog({ id: first.id, status: 'private' }, { id, status: 'removed' })),
        )
      ).changed,
      2,
    )
    assert.equal((await panel()).state.issue, null)
    assert.deepEqual(
      (await reload()).map((h) => h.id),
      ['d'.repeat(24), ...starter.slice(2).map((h) => h.id)],
    )
    await call('/highlights', { item: first }, 409)
    await due()
    assert.equal((await run(response)).changed, 1)
    assert.equal((await reload()).find((h) => h.id === first.id).pinned, true)
    assert.equal((await panel()).clips.length, starter.length + 2)
    const watchId = 'b'.repeat(24)
    const archiveGame = {
      ...snapshot.schedule.find((g) => g.id === gameId),
      watch: first.embedUrl.replace(first.id, watchId),
    }
    await db.query('INSERT INTO lp_feed(season,payload) VALUES($1,$2)', [
      snapshot.season,
      { schedule: [archiveGame] },
    ])
    await db.query('INSERT INTO lp_content(season) VALUES ($1)', [snapshot.season])
    const local = await call('/highlights/sync', {})
    assert.equal(local.changed, 1)
    assert.equal((await list()).find((h) => h.id === watchId).gameId, gameId)
    assert.equal((await call('/highlights/sync', {})).changed, 0)
    await due()
    assert.equal((await run(() => Response.json(catalog({ id: watchId, status: 'removed' })))).changed, 1)
    assert.equal((await call('/highlights/sync', {})).changed, 0)
    assert.ok(!(await list()).some((h) => h.id === watchId))
    await due()
    let touched = false
    const blocked = await syncHighlights(db, {
      config: { HUDL_FEED_URL: first.originalUrl },
      request: async () => {
        touched = true
      },
    })
    assert.equal(touched, false)
    assert.equal(blocked.mode, 'failed')
    const archivedId = 'a'.repeat(24)
    const pastSource = first.embedUrl.replace(first.id, archivedId)
    await call('/highlights', { item: { source: pastSource }, gameId: 'kh-489459' })
    const archived = (await list()).find((h) => h.id === archivedId)
    assert.equal(archived.opponent, 'Harlan County')
    assert.equal(archived.gameDate, '2026-01-15')
    assert.equal(archived.gameId, 'kh-489459')
    await due()
    const received = {
      source: first.embedUrl.replace(first.id, 'c'.repeat(24)),
      title: 'Belfry at Tolsia • Game Recap • Feb 21, 2026',
    }
    assert.equal((await run(() => Response.json(catalog(received, received)))).changed, 1)
    const recap = (await reload()).find((h) => h.id === 'c'.repeat(24))
    assert.equal(recap.gameId, 'kh-489468')
    assert.equal(recap.result, 'L 38-56')
    assert.equal(recap.season, '2025-26')
    console.log(
      'PostgreSQL and authenticated editor passed. Verified imports, duplicate suppression, game links, staff overrides, 24-hour scheduling, ETag, retry and visibility.',
    )
  } finally {
    server.close()
    await db.query('ROLLBACK')
    db.release()
    for (const [k, v] of previous)
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const pool = database()
  try {
    await exerciseHighlights(pool)
  } finally {
    await pool?.end()
  }
}
