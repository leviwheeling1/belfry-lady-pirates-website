import portraits from '../server/data/roster-portraits.json' with { type: 'json' }
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { snapshot, emptyContent, published, createStore, refresh } from '../server/feed.mjs'
import { collectGames, readHtml, parseGame, parseTeam, DAY } from '../server/arbiter.mjs'
import { connection } from '../server/db.mjs'
import { editSchema } from '../server/admin.mjs'
import { calendar, gamesAt, dateET, value, stat, ordered } from '../src/lib/season.ts'

const season = published(snapshot, emptyContent)
const before = Date.parse('2027-01-07T04:59:59Z'),
  start = before + 1000
const match = gamesAt(season.schedule, before).next
const edited = (game) => published(snapshot, { ...emptyContent, games: { [match.id]: game } })
test('varsity snapshot and coverage flags', () => {
  assert.equal(season.record, '6-4')
  assert.equal(season.schedule.length, 30)
  assert.equal(season.players.length, 10)
  assert.equal(season.finals, 10)
  assert.equal(season.reports, 8)
  assert.equal(Object.values(season.boxScores).filter((x) => x.discrepancy).length, 1)
  assert.equal(season.players[0].NUMBER, '2')
  assert.equal(ordered(season.players, 'PPG')[0].PLAYER, 'Kami Dillon')
  assert.equal(stat(season.players[0], 'FG%'), '42.7%')
  assert.equal(value(season.players[0], 'PTS'), 121)
  assert.equal(stat({ PTS: null }, 'PTS'), '–')
})
test('Eastern time rollover, opponent feature, final, cancellation, offseason', () => {
  assert.equal(dateET(before), '2027-01-06')
  assert.equal(gamesAt(season.schedule, before).mode, 'season')
  assert.equal(gamesAt(season.schedule, start).mode, 'today')
  assert.equal(match.id, '105886234')
  assert.equal(gamesAt(edited({ status: 'W 74-70' }).schedule, start).mode, 'final')
  assert.equal(edited({ status: 'W 74-70' }).record, '7-4')
  for (const status of ['Cancelled', 'Postponed', 'Scrimmage']) {
    const d = edited({ status, watch: 'https://example.com' })
    assert.notEqual(gamesAt(d.schedule, start).featured.id, match.id)
    assert.equal(d.record, '6-4')
  }
  assert.equal(gamesAt(season.schedule, Date.parse('2027-05-03')).mode, 'archive')
  assert.equal(dateET(Date.parse('2027-05-03T04:00:00Z')), '2027-05-03')
})
test('calendar uses local Kentucky times across DST and escapes metadata', () => {
  const s = calendar([match, { ...match, date: '2027-03-26', opponent: 'Test, name\nEND:VEVENT' }], start)
  assert.match(s, /DTSTART:20270108T000000Z/)
  assert.match(s, /DTSTART:20270326T230000Z/)
  assert.ok(s.includes('Test\\, name\\nEND\\:VEVENT') || s.includes('Test\\, name\\nEND:VEVENT'))
  assert.equal(s.split('\r\nEND:VEVENT').length, 3)
})
test('only the matching season portrait uses the full team photo set, and custom uploads win', () => {
  const id = 'macee-lester'
  const read = (photo, data = snapshot) =>
    published(data, { ...emptyContent, players: { [id]: { photo } } }).players.find((p) => p.id === id).photo
  const team = portraits.players[id]
  const custom = '/media/5d5e2ce7-f2cb-427f-8f1e-54f2ceaeec20.webp'
  assert.equal(read(team), '')
  assert.equal(read(custom), custom)
  assert.equal(read(team, { ...snapshot, season: '2027-28' }), team)
  assert.equal(read(portraits.players['jordyn-neal']), portraits.players['jordyn-neal'])
})
test('edited fields survive a refresh, unpublished histories stay private, changed results detach old boxes', () => {
  const prior = structuredClone(snapshot)
  const active = prior.schedule.find((g) => prior.boxScores[g.id]?.players.length)
  const content = {
    ...emptyContent,
    players: { 'lexi-mapes': { name: 'Updated name', stats: { PPG: '22' } } },
    games: { [active.id]: { status: 'W 100-32' } },
    stories: [{ ...emptyContent.stories[0], published: false }],
  }
  const p = published(prior, content)
  assert.equal(p.boxScores[active.id].players.length, 0)
  assert.equal(p.players[0].PLAYER, 'Updated name')
  assert.equal(p.players[0].PPG, '22')
  assert.equal(p.stories.length, 0)
  assert.deepEqual(snapshot, prior)
})
test('editor rejects impossible scores, external images and unsafe links', () => {
  const valid = (content) =>
    editSchema.safeParse({ content: { ...emptyContent, ...content }, note: 'Test', revision: 0 }).success
  assert.equal(valid({}), true)
  for (const changes of [
    { status: 'W 56-56' },
    { status: 'L 58-42' },
    { watch: 'javascript:void(0)' },
    { date: '2028-01-01' },
    { opponent: '   ' },
  ]) {
    assert.equal(valid({ games: { [match.id]: changes } }), false)
  }
  assert.equal(valid({ players: { 'lexi-mapes': { photo: 'https://example.org/photo' } } }), false)
})
test('dedicated database endpoint preserves its branch and enforces TLS', () => {
  const raw = 'postgresql://lp_owner@db-dev-pooler.example.invalid/lady_pirates?sslmode=disable'
  const config = connection(raw)
  assert.equal(config.branch, 'development')
  assert.equal(new URL(config.connectionString).search, '?sslmode=verify-full')
  assert.equal(connection(raw.replace('-pooler', ''), true).branch, 'development')
  assert.throws(() => connection(raw, true), /direct/)
})

test('db isolation guard rejects unregistered, malformed and mismatched targets without logging input', () => {
  const raw = 'postgresql://lp_owner@db-dev.example.invalid/lady_pirates'
  for (const bad of [
    raw.replace('db-dev.example.invalid', 'invalid.example'),
    raw.replace('db-dev.example.invalid', 'db-dev.example.invalid.extra'),
    raw.replace('lady_pirates', 'other'),
    raw.replace('lp_owner', 'other'),
    raw.replace('postgresql:', 'https:'),
    raw.replace('.invalid', '.invalid:9999'),
    'invalid://do-not-log@',
  ]) {
    assert.throws(
      () => connection(bad),
      (err) =>
        err.message.startsWith('Lady Pirates database') &&
        !err.message.includes('do-not-log') &&
        !('input' in err),
    )
  }
})

if (process.env.RENDER && process.env.LADY_PIRATES_DB) {
  test('Render web service accepts only the configured production pool', () => {
    const raw = process.env.LADY_PIRATES_DB
    assert.equal(connection(raw).branch, 'production')
    assert.throws(() => connection(raw, true))
  })
}
test('store coalesces public reads and serves last good edits on database failure', async () => {
  let reads = 0
  const store = createStore({
    query: async () => {
      if (reads++) throw Error('offline')
      return { rows: [{ payload: snapshot, content: { ...emptyContent, coach: 'Edited' } }] }
    },
  })
  await Promise.all(Array.from({ length: 10 }, () => store.read()))
  assert.equal(reads, 1)
  store.reset()
  const fallback = await store.read()
  assert.equal(fallback.coach, 'Edited')
  assert.equal(fallback.mode, 'stale')
})
test('opt-in importer claims a day first and pauses on refused access', async () => {
  const attempts = []
  const db = {
    query: async (sql, args) => {
      attempts.push({ sql, args })
      return { rowCount: 1, rows: [{ payload: snapshot }] }
    },
  }
  const wait = await refresh(db, {
    load: async () => {
      assert.match(attempts[0].sql, /24 hours/)
      return readHtml('https://invalid.example', async () => new Response('', { status: 429 }))
    },
  })
  assert.equal(wait, Infinity)
  assert.equal(attempts[1].args[2].mode, 'paused')
  assert.equal(attempts[1].args[3], true)
  const unclaimed = {
    query: async (sql) => ({
      rows: sql.includes('RETURNING') ? [] : [{ paused: false, next_at: new Date(start + DAY) }],
    }),
  }
  const delay = await refresh(unclaimed, {
    now: () => start,
    load: () => assert.fail('no fetch without a reservation'),
  })
  assert.equal(delay, DAY)
})
test('collector ignores JSONB key ordering, caps box checks and preserves last reports', async () => {
  let calls = 0
  const fail = async () => {
    calls++
    throw Error('Test offline')
  }
  const team = structuredClone(snapshot)
  team.players = team.players.map((p) => Object.fromEntries(Object.entries(p).reverse()))
  const { boxes } = await collectGames(
    team,
    snapshot,
    fail,
    () => Date.parse(snapshot.checkedAt),
    async () => {},
  )
  assert.equal(calls, 2)
  assert.equal(Object.values(boxes).filter((x) => x.status === 'reported').length, 8)
  calls = 0
  await collectGames(
    team,
    snapshot,
    fail,
    () => Date.parse(snapshot.checkedAt) + 35 * DAY,
    async () => {},
  )
  assert.equal(calls, 5)
})
function table(caption, cols, row) {
  return (
    '<table class="al-stats-table"><caption>' +
    caption +
    '</caption><thead><tr>' +
    cols.map((c) => '<th>' + c + '</th>').join('') +
    '</tr></thead><tbody><tr>' +
    row.map((x) => '<td>' + x + '</td>').join('') +
    '</tr></tbody></table>'
  )
}
const html =
  '<div class="al-team-school">Belfry High School</div><div class="al-team-header">Basketball - Girls Varsity</div><select id="al-school-year-select"><option selected>2026-27</option></select><div id="al-team-sublabel">Record 1-0</div>' +
  '<div id="tab-games"><div class="al-month-bar__btn" data-month="2027-01"><span class="al-month-bar__ct">1</span></div><div class="al-sched-row" data-month="2027-01" onclick="/m/game/12?"><div class="al-sched-row__date">1/7</div><div class="al-sched-row__matchup"><span>vs</span><span>Example</span></div><b class="al-status-badge">W</b><span class="al-sched-row__score">51 – 50</span></div></div>' +
  table(
    'Season Offense statistics',
    ['PLAYER', 'GP', 'PPG', 'APG', 'FG%'],
    ['Example', '1', '12', '2', '.45'],
  ) +
  table('Season Defense statistics', ['PLAYER', 'GP', 'RPG', 'SPG', 'BPG'], ['Example', '1', '3', '1', '0']) +
  table('Season Team statistics', ['TEAM', 'GP', 'PTS', 'PA'], ['Team Total', '1', '51', '50'])
test('scraper parses offline schedule and individual reports, blocks schema drift', () => {
  const team = parseTeam(html)
  const game = team.schedule[0]
  assert.equal(game.status, 'W 51-50')
  assert.equal(team.players[0].RPG, '3')
  assert.throws(() => parseTeam(html.replace('Girls', 'Boys')))
  assert.throws(() => parseTeam(html.replace('1-0', '0-1')))
  const hero =
    '<div class="al-game-hero"><div class="al-game-hero__team"><a href="/m/schedule/7578829?"></a><span class="al-game-hero__name">Belfry High School</span><b class="al-game-hero__score">51</b></div><div class="al-game-hero__team"><span class="al-game-hero__name">Example</span><b class="al-game-hero__score">50</b></div><span class="al-game-hero__sport">Basketball - Girls Varsity</span><div class="al-game-hero__meta"><span>Jan 7, 2027</span></div></div>'
  assert.equal(parseGame(hero, game).status, 'unreported')
  assert.throws(() => parseGame(hero.replace('51', '53'), game))
  const box = parseGame(
    hero +
      table(
        'Belfry High School Offense statistics by player',
        [
          'PLAYER',
          'PTS',
          '2FGM',
          '2FGA',
          '3FGM',
          '3FGA',
          'FTM',
          'FTA',
          'AST',
          'OREB',
          'TO',
          'FG%',
          '3P%',
          'FT%',
        ],
        ['#22 Sample', 50, 25, 50, 0, 0, 0, 0, 0, 0, 0, '.50', '', ''],
      ),
    game,
  )
  assert.equal(box.status, 'partial')
  assert.equal(box.warnings.length, 1)
  assert.equal(box.players[0].PTS, '50')
})
