import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import photos from '../src/lib/site-photos.json' with { type: 'json' }
import { photoOrder, teamPhoto, photoSrc } from '../src/lib/photos.mjs'
import collection from '../src/lib/photo-set.json' with { type: 'json' }
import { photoAssets } from '../scripts/photo-assets.mjs'
import { site } from '../server/live-site.mjs'
import { playerGraphic } from '../server/graphic.mjs'

test('the photo set is pinned to the right season and never guesses from a jersey number', () => {
  assert.equal(photoOrder.length, 11)
  assert.equal(teamPhoto('2025-26', 'kami-dillon'), null)
  assert.equal(teamPhoto('2026-27', 'new-player'), null)
  assert.equal(teamPhoto('2026-27', '../jersey'), null)
  assert.equal(teamPhoto('2026-27', 'toString'), null)
  const smith = teamPhoto('2026-27', 'arionna-smith')
  assert.equal(smith.portrait, '/images/players/arionna-smith.webp')
  assert.equal(smith.small, '/images/players/arionna-smith-sm.webp')
  assert.equal(smith.feature, smith.portrait)
  assert.equal(teamPhoto('2025-26', 'arionna-smith'), null)
  assert.equal(teamPhoto('2026-27', 'macee-lester').game, 5143)
  assert.equal(smith.studio, false)
  assert.equal(teamPhoto('2026-27', 'kylie-rogers').studio, true)
})

test('the team banner has one front-facing portrait per player with Lexi in the middle', () => {
  assert.deepEqual([...collection.teamLineup].sort(), [...photoOrder].sort())
  const center = Math.floor(collection.teamLineup.length / 2)
  assert.equal(collection.teamLineup[center], 'lexi-mapes')
  assert.deepEqual(collection.teamLineup.slice(1, center).reverse(), [
    'macee-lester',
    'kami-dillon',
    'addison-marcum',
    'arionna-smith',
  ])
  assert.deepEqual(collection.teamLineup.slice(center + 1, -1), [
    'lillie-mccoy',
    'kiera-woolum',
    'jordyn-neal',
    'kadence-chapman',
  ])
  for (const id of collection.teamLineup) {
    assert.equal(teamPhoto(collection.season, id).portrait, '/images/players/' + id + '.webp')
  }
})

test('the deployment includes only the reviewed website artwork and versions every browser URL', async () => {
  const expected = new Set([
    '/images/at-the-line.jpg',
    '/images/bobby-varney.webp',
    '/images/les-todd.webp',
    '/images/sasha-spence.webp',
    '/images/team-grid.webp',
    '/images/lineup-wide.webp',
    '/images/lineup-compact.webp',
  ])
  for await (const { path } of photoAssets()) expected.add(path)
  assert.deepEqual(new Set(Object.keys(photos)), expected)
  assert.equal(expected.size, 47)
  assert.equal(photoSrc(undefined), undefined)
  assert.equal(photoSrc('/media/custom.webp'), '/media/custom.webp')
  for (const path of expected) {
    assert.match(photos[path], /^[a-f0-9]{64}$/)
    assert.equal(photoSrc(path), path + '?v=' + photos[path].slice(0, 12))
    if (process.env.RENDER) {
      const bytes = await readFile(new URL('../public' + path, import.meta.url))
      assert.equal(createHash('sha256').update(bytes).digest('hex'), photos[path], path)
    }
  }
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
  assert.equal(storage.size, 40)
  assert.ok(!assets['/images/players/arionna-smith-game.webp'])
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
  assert.equal((await request('/images/players/DSC_5046.jpg')).status, 404)
  storage.clear()
  assert.equal((await request('/images/players/kylie-rogers.webp')).status, 503)
})

test('cards use a jersey without a headshot and honor studio and editor portraits', async () => {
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
  const previousSeason = await playerGraphic(player, '2025-26')
  const noPortrait = await playerGraphic({ ...player, id: 'future-player' }, '2025-26')
  assert.ok(previousSeason.equals(noPortrait))
  const studio = await playerGraphic({ ...player, id: 'macee-lester' }, '2026-27')
  assert.ok(!studio.equals(fallback))
  assert.ok(!standard.equals(override))
})
