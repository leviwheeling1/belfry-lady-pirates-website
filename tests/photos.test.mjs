import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { photoOrder, teamPhoto } from '../src/lib/photos.mjs'
import { photoAssets } from '../scripts/photo-assets.mjs'
import { site } from '../server/live-site.mjs'
import { playerGraphic } from '../server/graphic.mjs'

test('the photo set is pinned to the right season and never guesses from a jersey number', () => {
  assert.equal(photoOrder.length, 11)
  assert.equal(teamPhoto('2025-26', 'kami-dillon'), null)
  assert.equal(teamPhoto('2026-27', 'new-player'), null)
  assert.equal(teamPhoto('2026-27', '../jersey'), null)
  assert.equal(teamPhoto('2026-27', 'toString'), null)
  assert.equal(teamPhoto('2026-27', 'arionna-smith').game, 5224)
  assert.equal(teamPhoto('2026-27', 'arionna-smith').studio, false)
  assert.equal(teamPhoto('2026-27', 'kylie-rogers').studio, true)
})

test('each team asset streams intact by its published path without accessing the scraper feed', async () => {
  const assets = {},
    storage = new Map()
  for await (const { path, bytes, digest } of photoAssets()) {
    const photo = path.endsWith('.webp')
    assets[path] = [photo ? 'image/webp' : 'image/jpeg', { digest }]
    storage.set('files/' + digest, bytes)
    const meta = await sharp(bytes).metadata()
    assert.equal(meta.hasAlpha, photo)
    if (path.endsWith('-phone.jpg')) assert.deepEqual([meta.width, meta.height], [1290, 2796])
    if (photo && !path.endsWith('game.webp')) {
      assert.deepEqual([meta.width, meta.height], path.endsWith('sm.webp') ? [480, 600] : [960, 1200])
    }
  }
  assert.equal(storage.size, 39)
  const worker = site({ assets })
  const env = {
    BUCKET: {
      async head(key) {
        return storage.has(key)
      },
      async get(key) {
        assert.ok(key.startsWith('files/'))
        return storage.has(key) ? { body: storage.get(key) } : null
      },
    },
  }
  const request = (path, init) => worker.fetch(new Request('https://example.com' + path, init), env)
  for (const [path, [mime, { digest }]] of Object.entries(assets)) {
    const res = await request(path)
    assert.equal(res.status, 200, path)
    assert.equal(res.headers.get('content-type'), mime)
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), storage.get('files/' + digest))
    const tag = res.headers.get('etag')
    assert.equal(tag, '"' + digest + '"')
    const head = await request(path, { method: 'HEAD' })
    assert.equal(head.status, 200)
    assert.equal(head.body, null)
    assert.equal((await request(path, { headers: { 'if-none-match': tag } })).status, 304)
  }
  assert.equal((await request('/images/players/missing.webp')).status, 404)
  assert.equal((await request('/images/players/DSC_5224.jpg')).status, 404)
  storage.clear()
  assert.equal((await request('/images/players/kylie-rogers.webp')).status, 503)
})

test('cards use the new portrait and honor an editor photo or a season without photos', async () => {
  const player = { id: 'arionna-smith', PLAYER: 'Arionna Smith', NUMBER: '22' }
  const standard = await playerGraphic(player, '2026-27')
  const fallback = await playerGraphic({ ...player, id: 'future-player' }, '2026-27')
  const upload = await sharp({ create: { width: 400, height: 500, channels: 3, background: '#ee2030' } })
    .webp()
    .toBuffer()
  const override = await playerGraphic({ ...player, photo: '/media/example.webp' }, '2026-27', upload)
  for (const bytes of [standard, fallback, override]) {
    const { width, height, format } = await sharp(bytes).metadata()
    assert.deepEqual([width, height, format], [1080, 1350, 'png'])
    assert.ok(bytes.length < 2500000)
  }
  assert.ok(!standard.equals(fallback))
  assert.ok(!standard.equals(override))
  assert.ok(!fallback.equals(override))
})
