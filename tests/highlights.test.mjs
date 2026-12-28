import test from 'node:test'
import assert from 'node:assert/strict'
import {
  parseHudl,
  normalizeHighlight,
  parseCatalog,
  matchingGame,
  publicClips,
  starter,
  HighlightError,
  scheduleClips,
} from '../server/hudl.mjs'
import { published, snapshot, emptyContent } from '../server/feed.mjs'
import { withHighlights } from '../server/highlights.mjs'
import { hudlHome, seasonFor } from '../src/lib/hudl.mjs'

const [basketball, pikeville] = starter
const { schedule } = published(snapshot, emptyContent)
const game = schedule.find((g) => g.id === '103099669')
const iframe =
  '<iframe src="' +
  basketball.embedUrl +
  '" title="Belfry at Floyd Central Highlights" style="width:100%" loading="lazy" allowfullscreen></iframe>'
const catalog = (...highlights) => parseCatalog({ organizationId: 21194, highlights })
test('extracts official team players, titled Share iframes and Belfry Fan links without preserving markup', () => {
  const clip = normalizeHighlight({ source: iframe })
  assert.equal(clip.opponent, 'Floyd Central')
  assert.equal(clip.embedUrl, basketball.embedUrl)
  assert.equal(clip.title, basketball.title)
  assert.equal(clip.team, 'Girls Varsity Basketball')
  assert.ok(!JSON.stringify(clip).includes('iframe'))
  assert.equal(parseHudl(clip.originalUrl + '?tracking=discard').embedUrl, basketball.embedUrl)
  assert.equal(
    parseHudl(pikeville.originalUrl).embedUrl,
    'https://www.hudl.com/embed/video/2/162927/6b307e397a5c001ef130e166',
  )
  assert.deepEqual(normalizeHighlight(pikeville), pikeville)
  const source = basketball.embedUrl.replace('162927', '99887766')
  assert.throws(() => normalizeHighlight({ source, title: 'Test' }), HighlightError)
  assert.throws(
    () => normalizeHighlight({ source, title: 'Test', sport: 'Other', team: 'Other' }),
    HighlightError,
  )
  assert.throws(() => normalizeHighlight({ ...basketball, team: 'Boys Varsity Basketball' }), HighlightError)
  assert.throws(
    () => parseHudl(pikeville.originalUrl.replace('team/162927/', 'team/155783/')),
    HighlightError,
  )
  assert.deepEqual(
    parseCatalog({ organizationId: 21194, highlights: [{ source, title: 'Test' }, basketball] }, 2000, true),
    [basketball],
  )
  assert.equal(publicClips([{ ...basketball, teamId: '155783' }], schedule).length, 0)
})
test('rejects lookalike hosts, malformed identities, active markup, disallowed images and foreign feeds', () => {
  const link = basketball.embedUrl
  for (const value of [
    link.replace('https', 'http'),
    link.replace('hudl.com', 'hudl.com.invalid'),
    link.replace('www.', 'a@www.'),
    link.replace('www.hudl.com', 'www.hudl.com:444'),
    link.replace('/2/', '/3/'),
    link + '0',
    link + '/file.mp4',
    iframe + '<script></script>',
    iframe.replace('src=', 'srcdoc="bad" src='),
    iframe.replace('src=', 'onload="alert(1)" src='),
    iframe.replace('src=', 'src="javascript:alert(1)" src='),
    pikeville.originalUrl + '&oi=1',
    pikeville.originalUrl.replace('21194', '1'),
    hudlHome + '/watch?hr=bogus&oi=162927&ot=TEAM',
  ])
    assert.throws(() => parseHudl(value), HighlightError)
  for (const bad of [
    { thumbnailUrl: 'https://invalid.test/file.jpg' },
    { id: pikeville.id },
    { originalUrl: pikeville.originalUrl },
    { gameDate: '2026-02-31' },
    { views: -1 },
    { source: 'file:///etc/passwd' },
  ])
    assert.throws(() => normalizeHighlight({ ...basketball, ...bad }), HighlightError)
  assert.throws(() => parseCatalog({ organizationId: 9, highlights: starter }), HighlightError)
  assert.throws(() => catalog({ id: [basketball.id], status: 'private' }), HighlightError)
  assert.throws(
    () => catalog(basketball, { source: basketball.embedUrl.replace('162927', '38677'), title: 'Test' }),
    HighlightError,
  )
})
test('deduplicates, suppresses unavailable clips and sorts by actual publication time', () => {
  assert.equal(catalog(...starter, ...starter).length, starter.length)
  for (const status of ['unavailable', 'removed', 'private']) {
    const data = catalog(basketball, pikeville, { id: basketball.id, status }, basketball)
    assert.deepEqual(
      publicClips(data, schedule).map((x) => x.id),
      [pikeville.id],
    )
  }
  assert.equal(publicClips([{ ...basketball, hidden: true }], schedule).length, 0)
  const data = publicClips(
    [
      { ...basketball, publishedAt: '2026-12-21T22:15:00-05:00' },
      { ...pikeville, publishedAt: '2026-12-22T01:00:00Z' },
    ],
    schedule,
  )
  assert.equal(data[0].id, basketball.id)
  assert.equal(seasonFor('2026-06-30'), '2025-26')
  assert.equal(seasonFor('2026-07-01'), '2026-27')
})
test('older recaps attach to one completed game by team, date and opponent with optional staff override', () => {
  assert.equal(matchingGame(basketball, schedule), game)
  const older = normalizeHighlight({
    source: basketball.embedUrl,
    title: 'Floyd Central vs. Belfry • Game Recap • Dec 21, 2026',
  })
  assert.equal(matchingGame(older, schedule), game)
  assert.equal(matchingGame(older, [game, game]), undefined)
  assert.equal(matchingGame(older, [{ ...game, status: 'Cancelled' }]), undefined)
  assert.equal(matchingGame(older, []), undefined)
  for (const bad of [
    { teamId: '155783' },
    { teamId: '38677', gameId: game.id },
    { gameId: null },
    { opponent: 'Floyd' },
    { gameDate: undefined },
    { gameDate: '2026-12-22' },
  ])
    assert.equal(matchingGame({ ...older, ...bad }, schedule), undefined)
  assert.equal(matchingGame({ ...older, gameDate: undefined, gameId: game.id }, schedule), game)
})
test('unavailable highlight storage leaves the team site accessible, with no stale public seed on cold start', async () => {
  let calls = 0
  const db = {
    query: async () => {
      calls++
      throw Error('missing relation')
    },
  }
  const store = withHighlights({ read: async () => published(snapshot, emptyContent), reset() {} }, db)
  const [a, b] = await Promise.all([store.read(), store.read()])
  assert.deepEqual(a.highlights, [])
  assert.equal(b.schedule.length, schedule.length)
  await store.read()
  assert.equal(calls, 1)
})

test('the supplied girls recaps match real finals in both seasons and skip upcoming rematches', () => {
  const clips = publicClips(starter, schedule)
  assert.ok(
    clips.every(
      (c) => c.teamId === '162927' && c.originalUrl.includes('/team/162927/girls-varsity-basketball/watch?'),
    ),
  )
  assert.equal(new Set(clips.map((c) => c.id)).size, starter.length)
  assert.ok(clips.every((c) => c.gameId && c.result))
  const byGame = new Map(clips.map((c) => [c.gameId, c]))
  for (const id of [
    '103099669',
    '106238028',
    '103970509',
    'kh-489469',
    'kh-489468',
    'kh-489467',
    'kh-489461',
    'kh-489459',
  ]) {
    assert.ok(byGame.has(id), 'Missing game ' + id)
  }
  assert.deepEqual(
    ['kh-489469', 'kh-489468', 'kh-489467', 'kh-489461', 'kh-489459'].map((id) => byGame.get(id).result),
    ['W 52-51', 'L 38-56', 'L 52-65', 'W 54-32', 'L 47-55'],
  )
  // The January road games have home rematches. Check the exact video on each final.
  for (const [id, gameId, date, score] of [
    ['6968a13351557d71fa3c452f', 'kh-489458', '2026-01-13', 'W 74-39'],
    ['695d5c61a729f61335d71028', 'kh-489453', '2026-01-05', 'W 59-51'],
    ['695b53f84c66bd4937a3f838', 'kh-489452', '2026-01-03', 'L 39-58'],
    ['695a2a7b4c66bd49379c9c71', 'kh-489451', '2026-01-02', 'W 78-31'],
  ]) {
    const clip = clips.find((c) => c.id === id)
    assert.deepEqual([clip.gameId, clip.gameDate, clip.result, clip.season], [gameId, date, score, '2025-26'])
  }
  const linked = { ...game, watch: basketball.originalUrl }
  assert.equal(scheduleClips([linked])[0].id, basketball.id)
  assert.deepEqual(scheduleClips([linked, linked]), [])
  assert.deepEqual(
    scheduleClips([
      { ...linked, watch: basketball.embedUrl.replace('162927', '155783') },
      { ...linked, status: 'Scheduled' },
    ]),
    [],
  )
})
