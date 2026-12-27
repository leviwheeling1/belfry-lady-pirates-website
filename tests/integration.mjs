// Exercise the actual owner API inside a single development transaction.
import assert from 'node:assert/strict'
import express from 'express'
import sharp from 'sharp'
import { database } from '../server/db.mjs'
import { createStore } from '../server/feed.mjs'
import { admin } from '../server/admin.mjs'
const pool = database()
assert.equal(pool?.branch, 'development')
assert.equal(process.env.ARBITER_FETCH_ENABLED, 'false')
const client = await pool.connect()
client.branch = pool.branch
const store = createStore(client)
const api = express()
api.use('/api/admin', admin(client, store))
const server = api.listen(0, '127.0.0.1')
try {
  await client.query('BEGIN')
  const origin = 'http://127.0.0.1:' + server.address().port
  let cookie = ''
  async function request(path = '', body, method = body ? 'POST' : 'GET', headers = {}) {
    return fetch(origin + '/api/admin' + path, {
      method,
      headers: { cookie, origin, 'Content-Type': 'application/json', 'x-lp-editor': '1', ...headers },
      body: Buffer.isBuffer(body) ? body : JSON.stringify(body),
    })
  }
  assert.equal((await request()).status, 401)
  assert.equal(
    (await request('/login', { password: 'test' }, 'POST', { origin: 'https://example.com' })).status,
    403,
  )
  assert.equal((await request('/login', { password: 'test' })).status, 401)
  const response = await request('/login', { password: process.env.LP_ADMIN_PASSWORD })
  assert.equal(response.status, 200)
  const setCookie = response.headers.get('set-cookie')
  assert.match(setCookie, /HttpOnly/i)
  assert.match(setCookie, /SameSite=Strict/i)
  cookie = setCookie.split(';')[0]
  const { content, original, revision } = await (await request()).json()
  const initial = await store.read()
  assert.equal(original.finals, 10)
  const file = await sharp({ create: { width: 10, height: 9, channels: 3, background: '#ec1b2f' } })
    .png()
    .toBuffer()
  const result = await request('/photo', file, 'POST', { 'Content-Type': 'image/png' })
  assert.equal(result.status, 200)
  const { photo } = await result.json()
  const image = await request(photo.replace('/media/', '/photo/'))
  assert.equal(image.headers.get('content-type'), 'image/webp')
  const changed = structuredClone(content)
  const next = initial.schedule.find((g) => g.status === 'Scheduled')
  changed.games[next.id] = { time: '6:00 PM', venue: 'Test gym' }
  changed.players[initial.players[0].id] = { photo, bio: 'Test biography' }
  changed.stories[0].published = false
  const draft = await (await request('/preview', { content: changed })).json()
  assert.equal(draft.players[0].photo, photo)
  assert.equal(draft.schedule.find((g) => g.id === next.id).time, '6:00 PM')
  assert.equal(draft.stories.length, initial.stories.length - 1)
  assert.deepEqual(await store.read(), initial)
  const input = { content: changed, revision, note: 'Integration test' }
  const saved = await request('', input, 'PUT')
  assert.equal(saved.status, 200)
  assert.deepEqual((await saved.json()).data, draft)
  assert.equal((await request('', input, 'PUT')).status, 409)
  const restored = await (await request('/revision/' + revision)).json()
  const undo = await request('', { content: restored, revision: revision + 1, note: 'Restore test' }, 'PUT')
  assert.equal(undo.status, 200)
  assert.deepEqual((await undo.json()).data, initial)
  assert.deepEqual((await (await request()).json()).original, original)
  assert.equal((await request('/logout', {})).status, 200)
  assert.equal((await request()).status, 401)
  assert.equal((await request(photo.replace('/media/', '/photo/'))).status, 401)
  console.log(
    'Owner session, protected photo, preview, publish, conflict, restore, unchanged source and logout passed.',
  )
} finally {
  server.close()
  await client.query('ROLLBACK')
  client.release()
  await pool.end()
  console.log('Development transaction rolled back.')
}
