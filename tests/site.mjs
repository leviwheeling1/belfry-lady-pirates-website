import { archivePath, pastGames } from '../src/lib/results.mjs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import { parse } from 'node-html-parser'
const load = (s) => {
  const root = parse(s)
  return (key) => (typeof key === 'string' ? root.querySelectorAll(key) : key)
}
import { render } from '../.ssr/entry-server.js'
import { published, emptyContent, snapshot } from '../server/feed.mjs'
import { gameCredit, studioCredit, photoSrc } from '../src/lib/photos.mjs'

const port = String(20000 + Math.floor(Math.random() * 20000))
const root = 'http://127.0.0.1:' + port
const server = spawn(process.execPath, ['server/app.mjs'], {
  env: { PATH: process.env.PATH, PORT: port, NODE_ENV: 'production' },
  stdio: ['ignore', 'pipe', 'inherit'],
})
try {
  await once(server.stdout, 'data', { signal: AbortSignal.timeout(12000) })
  const response = await fetch(root + '/api/belfry')
  const data = await response.json()
  assert.equal(data.players.length, 10)
  assert.equal((await fetch(root + '/healthz')).status, 200)
  assert.equal((await fetch(root + '/api/admin')).status, 503)
  for (const forbidden of [
    '/admin/readme',
    '/api/other',
    '/server/db.mjs',
    '/.local/production.env',
    '/.env',
    '/src/Editor.tsx',
    '/game/123',
    '/highlights/000000000000000000000000',
    '/player/missing',
    '/cards/missing.png',
    '/images/jump-shot.webp',
    '/images/jump-shot-hd.webp',
    '/images/tunnel.webp',
    '/gallery',
    '/gallery?photo=5142-bw',
    '/images/highlights/5228.jpg',
    '/images/highlights/5142-bw.webp',
    '/images/highlights/5228-sm.webp',
    '/images/belfry-phone.jpg',
    '/images/belfry-desktop.jpg',
    '/no-such-page',
  ]) {
    assert.equal((await fetch(root + forbidden)).status, 404, forbidden)
  }
  const pages = new Set([
    '/',
    '/team',
    '/stats',
    '/schedule',
    '/history',
    '/sponsor',
    '/privacy',
    '/terms',
    '/highlights',
    archivePath,
    ...pastGames.map((g) => '/game/' + g.id),
    ...data.highlights.map((clip) => '/highlights/' + clip.id),
    '/admin',
    ...data.players.map((p) => '/player/' + p.id),
    ...data.schedule.map((g) => '/game/' + g.id),
  ])
  const images = new Map([
    ['/images/tiffany-duncan.webp', [680, 858, false]],
    ['/images/arena.webp', [1942, 809, false]],
    ['/images/bobby-varney.webp', [768, 1152, false]],
    ['/images/les-todd.webp', [595, 525, true]],
    ['/images/sasha-spence.webp', [476, 420, true]],
    ['/images/at-the-line.jpg', [2048, 1293, false]],
    ['/images/team-grid.webp', [640, 800, false]],
    ['/images/lineup-wide.webp', [2688, 690, true]],
    ['/images/lineup-compact.webp', [1536, 720, true]],
    ['/images/jersey.webp', [1122, 1402, true]],
    ['/images/belfry-team-phone.jpg', [1290, 2796, false]],
    ['/images/belfry-team-desktop.jpg', [2560, 1440, false]],
  ])
  const assets = new Set(['/grain.svg', '/images/rafters.webp', ...images.keys()])
  for (const path of pages) {
    const r = await fetch(root + path)
    assert.equal(r.status, 200, path)
    assert.match(r.headers.get('content-type'), /text\/html/)
    assert.ok(r.headers.get('content-security-policy').includes("script-src 'self'"))
    const html = await r.text()
    assert.doesNotMatch(html, /<!--app-->|<!--data-->|postgresql:\/\/|LP_ADMIN_PASSWORD|<template data-msg=/)
    const $ = load(html)
    assert.match(
      r.headers.get('content-security-policy'),
      /frame-src https:\/\/www\.hudl\.com\/embed\/video\/2\/162927\/(?:;|$)/,
    )
    assert.equal($('iframe').length, 0, 'Wait for browser playback preferences before loading Hudl')
    const recap = data.highlights.find((c) => path === '/game/' + c.gameId)
    assert.equal($('.gameVideo .cinemaFrame').length, recap ? 1 : 0, path)
    if (recap) {
      assert.equal($('.gameVideo + .gameStage').length, 1, path)
      assert.equal($('.gameLinks .recapButton').length, 0)
      assert.equal($('.gameLinks a')[0].getAttribute('href').replaceAll('&amp;', '&'), recap.originalUrl)
    }
    if (path === '/highlights') assert.equal($('.clipTile').length, Math.min(9, data.highlights.length))
    if (path === archivePath) {
      const linked = pastGames.filter((g) => data.highlights.some((c) => c.gameId === g.id))
      assert.equal($('.withRecap .recapButton').length, linked.length)
      for (const g of linked) assert.equal($('.withRecap a[href="/game/' + g.id + '"]').length, 1)
    }
    if (path === '/schedule') assert.equal($('.withRecap .recapButton').length, 3)
    if (path === '/team')
      assert.equal($('.teamVideos .videoPoster').length, Math.min(8, data.highlights.length))
    if (path === '/') assert.equal($('.videoRail .videoPoster').length, Math.min(8, data.highlights.length))
    assert.equal(JSON.parse($('#season')[0].text).path, path)
    assert.equal($('main').length, 1)
    assert.doesNotMatch(html, /\/gallery|images\/highlights\/|data-photo=|photoswipe/i)
    assert.equal($('header.mast').length, 1, path)
    assert.equal($('.footEnd span').length, 1, path)
    for (const link of ['/privacy', '/terms']) {
      assert.equal($('.footEnd a[href="' + link + '"]').length, 1, path)
    }
    assert.deepEqual(
      $('.photoBylines b').map((el) => el.text),
      [gameCredit, studioCredit],
    )
    assert.doesNotMatch(
      $('footer')[0].text + $('main')[0].text,
      /season snapshot|season data|last available data|updated dec 26|stats from \d+ games|of \d+ box scores/i,
      path,
    )
    if (path !== '/admin') assert.equal($('h1').length, 1, path)
    assert.equal($('.sponsor').length, 2)
    $('.sponsor').forEach((a) => assert.equal($(a).getAttribute('href'), 'https://duncanfamilydental.com'))
    $('a[href^="/"]').forEach((a) =>
      assert.ok(pages.has($(a).getAttribute('href').split(/[?#]/)[0]), $(a).getAttribute('href')),
    )
    $('script[src],link[href],img[src]').forEach((a) =>
      assets.add($(a).getAttribute('src') || $(a).getAttribute('href')),
    )
    if (path === '/') {
      assert.deepEqual(
        $('.poster img.arena,.poster img.wordmark').map((img) => img.getAttribute('src')),
        ['/images/arena.webp', '/images/team-mark.svg'],
      )
      assert.equal($('head link[rel="preload"][as="image"]')[0].getAttribute('href'), '/images/arena.webp')
      assert.equal($('.coverPhotos .lead').length, 1)
      assert.equal($('.coverPhotos .wing').length, 2)
      assert.equal($('.featureControls a').length, 1)
      assert.equal($('.rail .headshot').length, data.players.length)
      const smith = $('.rail #meet-arionna-smith[href="/player/arionna-smith"] .headshot')[0]
      assert.equal(smith.getAttribute('src'), photoSrc('/images/players/arionna-smith.webp'))
      assert.ok(smith.getAttribute('srcset').includes(photoSrc('/images/players/arionna-smith-sm.webp')))
      assert.equal($('.strip .streak i').length, 5)
      assert.equal($('.coverActions a').length, 2)
      assert.equal($('.legacy')[0].getAttribute('href'), '/history?season=1984#replay')
      assert.equal($('.legacy img')[0].getAttribute('src'), photoSrc('/images/at-the-line.jpg'))
      assert.doesNotMatch(html, /images\/(drive|tunnel|jump-shot(-hd)?)\.webp/)
    }
    if (path === '/privacy' || path === '/terms') {
      const title = path === '/privacy' ? 'Privacy Policy' : 'Terms of Service'
      assert.equal($('title')[0].text, title + ' | Belfry Lady Pirates')
      assert.equal($('h1')[0].text, title)
      assert.equal($('.footEnd [aria-current="page"]')[0].getAttribute('href'), path)
      assert.equal($('.policyContact')[0].getAttribute('href'), 'mailto:logan.copley@pike.kyschools.us')
      assert.equal($('main input, main form, main textarea').length, 0)
      for (const a of $('main a[href^="#"]')) assert.equal($(a.getAttribute('href')).length, 1)
      const text = $('main')[0].text
      assert.match(text, /under 13/)
      assert.match(text, /Logan Copley/)
      if (path === '/privacy') {
        assert.match(text, /Privacy appeal/)
        assert.match(text, /Kentucky Consumer Data Protection Act/)
        assert.equal($('#requests').length, 1)
        assert.equal($('main a[href="/terms"]').length, 1)
      } else {
        assert.match(text, /personal, noncommercial use/)
        assert.equal($('main a[href="/privacy#requests"]').length, 1)
      }
    }
    if (path === '/sponsor') {
      assert.match($('title')[0].text, /Dr. Tiffany Todd Duncan/)
      assert.match($('.partnerBio')[0].text, /Dr. Duncan is a Belfry High School alum\./)
      assert.equal($('.partnerPhoto img')[0].getAttribute('src'), '/images/tiffany-duncan.webp')
      assert.equal($('.partnerIntro a').length, 2)
      for (const a of $('.partnerIntro a'))
        assert.equal(a.getAttribute('href'), 'https://duncanfamilydental.com')
      assert.equal($('.links a[aria-current]')[0].getAttribute('href'), '/sponsor')
      assert.equal($('.footMain a[href="/sponsor"]').length, 1)
      assert.equal($('.partnerThanks a')[0].getAttribute('href'), '/history?season=1984&round=3')
    }
    if (path === '/history') {
      assert.equal($('.banner').length, 6)
      assert.equal($('.stageList button').length, 4)
      assert.equal($('.scoreClock b')[0].text, '0:31')
      assert.equal($('#replay .scoreClock svg').length, 3)
    }
    if (['/schedule', '/team', '/stats'].includes(path)) {
      const banner = $('.heading .teamLineup')[0]
      assert.equal(banner.querySelector('img').getAttribute('src'), photoSrc('/images/lineup-wide.webp'))
      assert.equal(
        banner.querySelector('source').getAttribute('srcset'),
        photoSrc('/images/lineup-compact.webp'),
      )
    }
    if (path === '/schedule') assert.equal($('.gameRow').length, 30)
    if (path === '/stats') {
      assert.doesNotMatch(html, /Compare players|Head to head|Swap players|#compare/i)
      assert.equal($('tbody tr').length, 10)
      assert.equal($('.margins button').length, 10)
    }
    if (path.startsWith('/player/')) {
      assert.equal($('.shot').length, 3)
      const player = data.players.find((p) => path === '/player/' + p.id)
      const portrait = $('.profile .headshot')[0]
      assert.equal(portrait.getAttribute('alt'), player.PLAYER)
      assert.equal(portrait.getAttribute('src'), photoSrc('/images/players/' + player.id + '.webp'))
      assert.ok(
        portrait.getAttribute('srcset').includes(photoSrc('/images/players/' + player.id + '-sm.webp')),
      )
      assert.equal($('.profile .jersey').length, 0)
      if (player.id === 'arionna-smith') assert.equal($('.photoCredit').length, 0)
      else assert.equal($('.photoCredit')[0].text, studioCredit)
    }
    if (path === '/team') {
      assert.equal($('#head-coach img')[0].getAttribute('src'), photoSrc('/images/bobby-varney.webp'))
      assert.equal($('#head-coach a').length, 0)
      const assistants = $('#head-coach + .assistants article')
      assert.deepEqual(
        assistants.map((a) => a.id),
        ['les-todd', 'sasha-spence'],
      )
      for (const card of assistants) {
        const name = card.querySelector('h3').text.trim()
        assert.equal(name.toLowerCase().replace(' ', '-'), card.id)
        assert.equal(card.querySelector('.eyebrow').text, 'Assistant coach')
        assert.equal(card.querySelector('img').getAttribute('src'), photoSrc('/images/' + card.id + '.webp'))
      }
      assert.equal($('.assistants + .teamVideos').length, 1)
      assert.equal($('.playerCard').length, 10)
      assert.equal($('.playerCard .headshot').length, data.players.length)
      assert.equal($('.playerCard .jersey').length, 0)
      assert.equal(
        $('[href="/player/arionna-smith"] .headshot')[0].getAttribute('src'),
        photoSrc('/images/players/arionna-smith.webp'),
      )
    }
    if (path === '/game/103970509')
      assert.match($('main')[0].text, /Belfry scored 58. The box score lists 57\./)
  }
  for (const url of assets) {
    const asset = await fetch(root + url)
    assert.equal(asset.status, 200, url)
    assert.doesNotMatch(asset.headers.get('content-type'), /text\/html/, url)
    if (images.has(url)) {
      const { width, height, hasAlpha } = await sharp(Buffer.from(await asset.arrayBuffer())).metadata()
      assert.deepEqual([width, height, hasAlpha], images.get(url), url)
    } else await asset.body?.cancel()
  }
  const now = Date.parse('2027-01-07T09:30:00Z')
  const playerImages = new Set()
  for (const p of data.players) {
    const r = await fetch(root + '/cards/' + p.id + '.png')
    assert.equal(r.status, 200)
    assert.equal(r.headers.get('content-type'), 'image/png')
    assert.equal(r.headers.get('cache-control'), 'no-cache')
    const { width, height, format } = await sharp(Buffer.from(await r.arrayBuffer())).metadata()
    assert.deepEqual([width, height, format], [1080, 1350, 'png'])
    playerImages.add(r.headers.get('etag'))
  }
  assert.equal(playerImages.size, data.players.length)
  console.log(playerImages.size + ' individual player cards passed.')
  for (const g of data.schedule.filter((g) => data.boxScores[g.id])) {
    const r = await fetch(root + '/results/' + g.id + '.png')
    assert.equal(r.status, 200)
    const { width, height, format } = await sharp(Buffer.from(await r.arrayBuffer())).metadata()
    assert.deepEqual([width, height, format], [1080, 1350, 'png'])
  }
  assert.equal((await fetch(root + '/results/105886234.png')).status, 404)
  console.log(
    'All ' + data.finals + ' score graphics generated at 1080 × 1350. Scheduled game has no graphic.',
  )
  // A full cycle of Eastern dates must give everyone a first look, even when
  // the same player leads the scoring table throughout.
  const leads = new Set()
  for (let i = 0; i < data.players.length; i++) {
    const $ = load(render({ path: '/', data, now: now + i * 86400000 }).html)
    const link = $('.featureName')[0].getAttribute('href')
    assert.ok($('.lead')[0].getAttribute('src').includes(link.split('/').pop()))
    leads.add(link)
  }
  assert.deepEqual(leads, new Set(data.players.map((p) => '/player/' + p.id)))
  const game = '105886234'
  for (const [status, selector] of [
    ['Scheduled', '.today'],
    ['W 50-48', '.final.win'],
    ['L 48-50', '.final'],
    ['Cancelled', '.season'],
  ]) {
    const preview = published(snapshot, { ...emptyContent, games: { [game]: { status } } })
    const $ = load(render({ path: '/', now, data: preview }).html)
    assert.equal($('.poster' + selector).length, 1)
    assert.equal($('.match')[0].getAttribute('href') === '/game/' + game, status !== 'Cancelled')
    assert.equal(
      $('.coverActions a')[0].getAttribute('href'),
      status === 'Cancelled' ? '/schedule' : '/game/' + game,
    )
  }
  const offseason = load(render({ path: '/', data, now: Date.parse('2027-07-07') }).html)
  assert.equal(offseason('.strip.archive .match')[0].getAttribute('href'), '/history')
  console.log(
    pages.size +
      ' rendered routes and ' +
      assets.size +
      ' static assets passed. Schedule modes, sponsor links, privacy checks and archive markup passed.',
  )
} finally {
  server.kill('SIGTERM')
}
