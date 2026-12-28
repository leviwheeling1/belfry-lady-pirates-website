import test from 'node:test'
import { roster } from '../src/lib/season.ts'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { snapshot, published, emptyContent } from '../server/feed.mjs'
import { site } from '../server/live-site.mjs'
import { collectOpen, parseGames, parseBoardBox, totals, gamesUrl } from '../server/open-feed.mjs'
import { isFinal } from '../server/arbiter.mjs'
const before = snapshot.schedule.filter(isFinal)
const next = snapshot.schedule.find((g) => g.status === 'Scheduled')
function games(list) {
  return {
    event_code: 'kygbk26',
    games: list.map((g, i) => {
      const [a, b] = g.status.slice(2).split('-').map(Number)
      return {
        date: g.date,
        id: 1000 + i,
        sides: [
          {
            team_id: 60750,
            name: 'Belfry',
            school_slug: 'belfry',
            score: a,
            result: g.status[0],
            is_home: true,
          },
          { name: g.opponent, score: b, result: a > b ? 'L' : 'W' },
        ],
      }
    }),
  }
}
function board(games, without = []) {
  const head = (s) =>
    '<tr>' +
    s
      .split('|')
      .map((v) => '<th>' + v + '</th>')
      .join('') +
    '</tr>'
  const schedule = games
    .map(
      (g, i) =>
        '<tr><td>' +
        g.date.slice(5).replace('-', '/') +
        '</td><td>vs <a>' +
        g.opponent +
        '</a></td><td><a href="/game/' +
        (1000 + i) +
        '">' +
        g.status +
        '</a></td></tr>',
    )
    .join('')
  const players = [...snapshot.players.map((p) => p.PLAYER), 'Test Guard']
    .filter((name) => !without.includes(name))
    .map(
      (name, i) => '<tr><td>' + i + '</td><td>' + name + '</td><td>PG</td><td>Fr</td><td></td><td></td></tr>',
    )
    .join('')
  return (
    "<h1>Belfry Girls' Basketball</h1><table>" +
    head('Date|Opponent|Result') +
    schedule +
    '</table><table>' +
    head('#|Name|Pos|Yr|Ht / Wt|Profile') +
    players +
    '</table>'
  )
}
const sample = { ...next, status: 'W 50-43' }
function box(score = 50) {
  return (
    '<script type="application/ld+json">' +
    JSON.stringify({ sport: "Girls' Basketball", startDate: sample.date }) +
    '</script><div class="stats"><div class="stat"><a>Belfry</a><b>' +
    score +
    '</b></div><div class="stat"><a>' +
    next.opponent +
    '</a><b>43</b></div></div><h3>Belfry</h3><div><table class="boxtbl"><tr>' +
    ['Player', 'Min', 'Pts', '3PM', '3PA', 'FTM', 'FTA', 'Reb', 'OReb', 'Ast', 'Stl', 'Blk', 'TO', 'PF']
      .map((s) => '<th>' + s + '</th>')
      .join('') +
    '</tr>' +
    snapshot.players
      .slice(0, 5)
      .map(
        (p) =>
          '<tr><td><a>' +
          p.PLAYER +
          '</a></td>' +
          [22, 10, 1, 3, 1, 2, 4, 2, 1, 1, 0, 1, 0].map((v) => '<td>' + v + '</td>').join('') +
          '</tr>',
      )
      .join('') +
    '</table></div>'
  )
}
test('an incoming final and late report update stats and roster without counting twice', async () => {
  const upcoming = [...before, sample]
  let ready = false
  const load = async (u) =>
    u === gamesUrl
      ? JSON.stringify(games(upcoming))
      : u.includes('/game/')
        ? u.endsWith('1010') && ready
          ? box()
          : ''
        : board(upcoming)
  const run = async (previous) =>
    (await collectOpen(previous, load, new Date('2027-01-08T02:50:00Z'), async () => {})).next
  const early = await run(snapshot)
  assert.equal(early.record, '7-4')
  assert.equal(early.team.GP, '8')
  const data = published(early, emptyContent)
  assert.equal(data.players.length, 11)
  assert.equal(data.players.at(-1).position, 'PG')
  assert.equal(data.players.at(-1).PPG, undefined)
  ready = true
  const full = await run(early)
  assert.equal(full.team.GP, '9')
  assert.equal(full.team.PTS, '473')
  assert.equal(full.players[0].PTS, '131')
  assert.equal(full.players[0].GP, '9')
  assert.equal(full.players[0].PPG, '14.6')
  assert.equal(full.players[0]['2FGA'], null)
  assert.equal(full.boxScores[next.id].players.length, 5)
  const retry = await run(full)
  assert.deepEqual(retry.players, full.players)
  assert.deepEqual(retry.team, full.team)
  assert.equal(retry.schedule.length, snapshot.schedule.length)
  assert.equal(snapshot.team.GP, '8')
})
test('reject wrong seasons, mismatched game scores, and partial upstream failures', async () => {
  assert.throws(() => parseGames({ ...games(before), event_code: 'kybbk26' }))
  assert.throws(() => parseBoardBox(box(52), sample, snapshot.players))
  const { next: d, errors } = await collectOpen(snapshot, async () => {
    throw Error('offline')
  })
  assert.deepEqual(d, snapshot)
  assert.equal(errors.length, 2)
  assert.deepEqual(totals(snapshot, []).team, snapshot.team)
})
test('the public site serves family notices directly and keeps other routes private', async () => {
  const worker = site({
    assets: {},
    fallback: {},
    render: ({ path }) => ({ status: 200, html: path }),
    pageHtml: (_, __, page) => page.html,
  })
  for (const path of ['/privacy', '/terms', '/privacy/', '/terms/', '/privacy/admin']) {
    const res = await worker.fetch(new Request('https://example.org' + path), {})
    if (path === '/privacy/admin') assert.equal(res.status, 404)
    else {
      assert.equal(res.status, 200)
      assert.equal(await res.text(), path.replace(/\/$/, ''))
    }
  }
})

test('a partial upload cannot change the public release and the writer requires its key', async () => {
  const store = new Map()
  const env = {
    LP_SYNC_KEY: 'a'.repeat(80),
    BUCKET: {
      async get(k) {
        if (store.has(k))
          return { etag: 'one', json: async () => JSON.parse(store.get(k)), body: store.get(k) }
      },
      async head(k) {
        return store.has(k)
      },
      async put(k, body) {
        store.set(k, body)
        return true
      },
    },
  }
  const worker = site({ assets: {}, fallback: { record: '6-4' } })
  function call(path, body, secret) {
    const headers = { 'content-length': String(body?.length ?? 0) }
    if (secret) headers['x-lp-sync'] = secret
    return worker.fetch(
      new Request('https://example.org' + path, { method: body ? 'POST' : 'GET', headers, body }),
      env,
    )
  }
  assert.equal((await call('/sync/current', '{}')).status, 403)
  assert.equal((await call('/admin')).status, 404)
  const data = {
    school: 'Belfry High School',
    season: '2026-27',
    record: '7-4',
    players: Array.from({ length: 5 }, (_, i) => ({ id: String(i) })),
    schedule: [sample],
    stories: [],
  }
  const bytes = Buffer.from('test')
  const hash = createHash('sha256').update(bytes).digest('hex')
  const files = Object.fromEntries([
    ...data.players.map((p) => ['/cards/' + p.id + '.png', hash]),
    ['/results/' + next.id + '.png', hash],
  ])
  const send = () => call('/sync/current', JSON.stringify({ data, files, updated: 123 }), env.LP_SYNC_KEY)
  assert.equal((await send()).status, 409)
  const current = async () => (await (await call('/api/belfry')).json()).record
  assert.equal(await current(), '6-4')
  assert.equal((await call('/sync/file/' + hash, bytes, env.LP_SYNC_KEY)).status, 200)
  assert.equal((await send()).status, 200)
  assert.equal(await current(), '7-4')
  assert.equal((await send()).status, 409)
  assert.equal((await call('/cards/1.png')).status, 200)
  assert.equal((await call('/cards/other.png')).status, 404)
})

test('a departure requires two healthy checks a day apart and never erases stats', async () => {
  const name = snapshot.players[0].PLAYER
  const active = (raw) => roster(published(raw, emptyContent)).some((p) => p.PLAYER === name)
  const collect = async (prev, day, without) =>
    (
      await collectOpen(
        prev,
        async (u) =>
          u === gamesUrl ? JSON.stringify(games(before)) : u.includes('/game/') ? '' : board(before, without),
        new Date(Date.UTC(2027, 0, day)),
        async () => {},
      )
    ).next
  const once = await collect(snapshot, 1, [name])
  assert.ok(active(once))
  const truncated = await collect(
    once,
    2,
    snapshot.players.slice(0, 4).map((p) => p.PLAYER),
  )
  assert.ok(active(truncated))
  const confirmed = await collect(truncated, 3, [name])
  assert.ok(!active(confirmed))
  assert.equal(published(confirmed, emptyContent).players[0].PPG, snapshot.players[0].PPG)
  const back = await collect(confirmed, 4, [])
  assert.ok(active(back))
})
