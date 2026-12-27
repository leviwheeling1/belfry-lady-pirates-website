// Adapted from Belfry-Scraper.txt. No network calls on import or public page views.
import { parse } from 'node-html-parser'
import { setTimeout as wait } from 'node:timers/promises'

const text = (el) => clean(el?.text || '')
const all = (el, selector) => el?.querySelectorAll(selector) ?? []
const single = (el, selector) => el?.querySelector(selector)
const rowsOf = (table) =>
  all(table, 'tr').filter((row) => !['THEAD', 'TFOOT'].includes(row.parentNode.tagName))
const cellsOf = (row) =>
  row.children.filter((el) => ['TD', 'TH'].includes(el.tagName)).map((c) => text(c) || null)

export const source = 'https://www.arbiterlive.com/m/schedule/7578829?activeEntityId=1439'
const clean = (s) => s.replace(/\s+/g, ' ').trim()
function check(ok, message) {
  if (!ok) throw new Error('ArbiterLive: ' + message)
}

export function parseTeam(html) {
  const root = parse(html)
  const school = text(single(root, '.al-team-school'))
  const sport = text(single(root, '.al-team-header'))
  const season = text(single(root, '#al-school-year-select option[selected]'))
  check(school === 'Belfry High School' && sport === 'Basketball - Girls Varsity', 'team changed')
  check(season === '2026-27', 'season changed')
  const record = text(single(root, '#al-team-sublabel')).replace(/^Record\s*/i, '')
  check(/^\d+-\d+(-\d+)?$/.test(record), 'unexpected record')

  const panel = single(root, '#tab-games')
  const counts = new Map()
  all(panel, '.al-month-bar__btn[data-month]').forEach((b) => {
    const month = b.getAttribute('data-month')
    if (month !== 'all') counts.set(month, parseInt(text(single(b, '.al-month-bar__ct')), 10))
  })
  const seen = new Set()
  const schedule = all(panel, '.al-sched-row').map((row) => {
    const month = row.getAttribute('data-month')
    const dateParts = text(single(row, '.al-sched-row__date')).match(/(\d{1,2})\/(\d{1,2})$/)
    check(
      dateParts &&
        counts.has(month) &&
        /^(2026-(0[7-9]|1[0-2])|2027-0[1-6])$/.test(month) &&
        Number(month.slice(-2)) === Number(dateParts[1]),
      'unrecognized month',
    )
    counts.set(month, counts.get(month) - 1)
    const date = month + '-' + dateParts[2].padStart(2, '0')
    check(new Date(date).toISOString().startsWith(date), 'invalid date')
    const time = text(single(row, '.al-sched-row__time')) || null
    const sides = all(row, '.al-sched-row__matchup span')
    const site = text(sides[0]),
      opponent = text(sides.at(-1))
    check(['@', 'vs'].includes(site) && sides.length >= 2 && opponent, 'missing matchup')
    const badge = text(single(row, '.al-status-badge'))
    const score = text(single(row, '.al-sched-row__score'))
    const status =
      [badge, score]
        .filter(Boolean)
        .join(' ')
        .replace(/^(W|L)\s+(\d+)\s*[-–]\s*(\d+)$/, '$1 $2-$3') || 'Scheduled'
    const result = status.match(/^([WL]) (\d+)-(\d+)$/)
    check(
      result
        ? result[1] === 'W'
          ? +result[2] > +result[3]
          : +result[2] < +result[3]
        : ['Scheduled', 'Scrimmage', 'Cancelled', 'Postponed'].includes(status),
      'unknown game status',
    )
    const id = row.getAttribute('onclick')?.match(/\/m\/game\/(\d+)\?/)?.[1]
    check(id && !seen.has(id), 'missing or duplicate game ID')
    seen.add(id)
    const gameUrl =
      'https://www.arbiterlive.com/m/game/' + id + '?entityId=1439&uniqueTeamId=7578829&schoolYearId=93'
    return { id, date, time, site, opponent, status, gameUrl }
  })
  check(schedule.length > 0 && [...counts.values()].every((n) => n === 0), 'monthly totals do not match')

  function stats(kind, required) {
    const table = all(root, 'table.al-stats-table').filter((el) =>
      text(single(el, 'caption')).startsWith('Season ' + kind + ' '),
    )
    check(table.length === 1, 'missing ' + kind + ' table')
    const keys = all(table[0], 'thead th').map((el) => {
      const label = single(el, 'span[aria-hidden="true"]')
      return text(label ?? el).toUpperCase()
    })
    check(new Set(keys).size === keys.length && required.every((k) => keys.includes(k)), 'changed columns')
    return rowsOf(table[0])
      .map((tr) => {
        const cells = cellsOf(tr)
        check(cells[0] && cells.length === keys.length, 'incomplete stat row')
        return Object.fromEntries(keys.map((k, i) => [k, cells[i]]))
      })
      .filter((o) => o.PLAYER?.toUpperCase() !== 'TOTALS')
  }

  const offense = stats('Offense', ['PLAYER', 'GP', 'PPG', 'APG', 'FG%'])
  const defense = stats('Defense', ['PLAYER', 'GP', 'RPG', 'SPG', 'BPG'])
  const [team] = stats('Team', ['TEAM', 'GP', 'PTS', 'PA'])
  const defenders = new Map(defense.map((d) => [d.PLAYER, d]))
  check(
    team?.GP && offense.length > 0 && offense.length === defense.length && defenders.size === offense.length,
    'incomplete tables',
  )
  const players = offense.map((o) => {
    const d = defenders.get(o.PLAYER)
    check(d && d.GP === o.GP, 'player mismatch')
    defenders.delete(o.PLAYER)
    return { ...o, ...d }
  })
  const wins = schedule.filter((g) => g.status.startsWith('W ')).length
  const losses = schedule.filter((g) => g.status.startsWith('L ')).length
  check(
    record === wins + '-' + losses || record === wins + '-' + losses + '-0',
    'record disagrees with schedule',
  )
  check(
    [team, ...players].every((p) =>
      Object.entries(p).every(
        ([key, n]) => key === 'PLAYER' || key === 'TEAM' || n === null || /^\d*\.?\d+$/.test(n),
      ),
    ),
    'invalid season statistics',
  )
  return { url: source, school, sport, season, timezone: 'America/New_York', record, schedule, players, team }
}

// boxes

export const DAY = 86400000

const finalPattern = /^[WL]\s+(\d+)\s*[-–]\s*(\d+)$/
export const isFinal = (game) => finalPattern.test(game.status)
function ensure(ok, message) {
  if (!ok) throw new Error('Game report: ' + message)
}

export function parseGame(html, game) {
  const root = parse(html)
  const hero = single(root, '.al-game-hero')
  const teams = all(hero, '.al-game-hero__team')
  const getTeam = (name) => teams.find((el) => text(single(el, '.al-game-hero__name')) === name)
  const us = getTeam('Belfry High School'),
    them = getTeam(game.opponent)
  const score = game.status.match(finalPattern)
  const date = Date.parse(text(single(hero, '.al-game-hero__meta span')) + ' UTC')
  ensure(
    us &&
      them &&
      us !== them &&
      teams.length === 2 &&
      single(us, 'a[href^="/m/schedule/7578829?"]') &&
      text(single(hero, '.al-game-hero__sport')) === 'Basketball - Girls Varsity' &&
      date === Date.parse(game.date) &&
      score,
    'unexpected team, sport or date',
  )
  ensure(
    text(single(us, '.al-game-hero__score')) === score[1] &&
      text(single(them, '.al-game-hero__score')) === score[2],
    'final score changed',
  )

  const players = new Map(),
    reported = [],
    warnings = []
  const groups = {
    Offense: ['PTS', '2FGM', '2FGA', '3FGM', '3FGA', 'FTM', 'FTA', 'AST', 'OREB', 'TO', 'FG%', '3P%', 'FT%'],
    Defense: ['BLK', 'STL', 'DREB', 'REB'],
    Participation: ['PLAYED', 'ST', 'MIN', 'PF'],
  }
  const empty = Object.fromEntries(
    Object.values(groups)
      .flat()
      .map((k) => [k, null]),
  )
  for (const [kind, keys] of Object.entries(groups)) {
    const table = all(root, 'table.al-stats-table').filter(
      (el) => text(single(el, 'caption')) === 'Belfry High School ' + kind + ' statistics by player',
    )
    if (!table.length) continue
    ensure(table.length === 1, 'duplicate table')
    const headers = all(table[0], 'thead th').map((th) => {
      const label = th.clone()
      all(label, '.sr-only').forEach((item) => item.remove())
      return text(label).toUpperCase()
    })
    ensure(headers[0] === 'PLAYER' && keys.every((k) => headers.includes(k)), 'changed stat headers')
    const rows = rowsOf(table[0])
    ensure(rows.length > 0, 'empty table')
    const seen = new Set()
    for (const row of rows) {
      const cells = cellsOf(row)
      const match = cells[0]?.match(/^#(\d+)\s+(.+)$/)
      ensure(cells.length === headers.length && match, 'unrecognized player row')
      const [, number, name] = match
      const player = players.get(name) || { PLAYER: name, NUMBER: number, ...empty }
      ensure(!seen.has(name) && player.NUMBER === number, 'ambiguous player')
      seen.add(name)
      for (const key of keys) player[key] = cells[headers.indexOf(key)]
      players.set(name, player)
    }
    reported.push(kind)
  }
  if (!reported.length) {
    ensure(
      !all(root, 'table caption').some((c) => text(c).startsWith('Belfry High School')),
      'changed Belfry report labels',
    )
    return { status: 'unreported', players: [], reported, warnings }
  }
  const lines = [...players.values()].sort((a, b) => Number(a.NUMBER) - Number(b.NUMBER))
  let playerPoints = null
  if (reported.includes('Offense')) {
    playerPoints = lines.reduce((sum, p) => sum + Number(p.PTS ?? 0), 0)
    ensure(Number.isInteger(playerPoints), 'invalid points')
    if (playerPoints !== Number(score[1]))
      warnings.push(
        'Reported player points sum to ' + playerPoints + '. Belfry’s final score is ' + score[1] + '.',
      )
  }
  return {
    status: reported.length === 3 ? 'reported' : 'partial',
    players: lines,
    reported,
    warnings,
    playerPoints,
  }
}

// Keep completed reports. Prioritize newly completed games, corrections and missing lines.
export async function collectGames(team, previous, readHtml, now = Date.now, pause = wait) {
  const old = previous.boxScores ?? {}
  const boxes = {},
    pending = []
  // JSONB changes property order. Compare columns so unchanged teams skip network work.
  const changed =
    previous.players.length !== team.players.length ||
    team.players.some((p) => {
      const oldLine = previous.players.find((item) => item.PLAYER === p.PLAYER)
      return (
        !oldLine ||
        Object.keys(oldLine).length !== Object.keys(p).length ||
        Object.entries(p).some(([k, v]) => oldLine[k] !== v)
      )
    })
  for (const g of team.schedule.filter(isFinal)) {
    const priorGame = previous.schedule.find((x) => x.id === g.id)
    const saved =
      priorGame?.date === g.date && priorGame.opponent === g.opponent && priorGame.status === g.status
        ? old[g.id]
        : null
    boxes[g.id] = saved ?? { status: 'pending', players: [], reported: [], warnings: [] }
    const age = now() - Date.parse(saved?.checkedAt ?? '')
    if (
      !saved ||
      saved.refreshFailed ||
      saved.status !== 'reported' ||
      changed ||
      (saved.warnings.length && age >= 7 * DAY) ||
      age >= 30 * DAY
    )
      pending.push(g)
  }
  pending.sort(
    (a, b) =>
      Number(!!boxes[a.id].checkedAt) - Number(!!boxes[b.id].checkedAt) ||
      Number(boxes[a.id].status === 'reported') - Number(boxes[b.id].status === 'reported') ||
      (boxes[a.id].checkedAt || '').localeCompare(boxes[b.id].checkedAt || ''),
  )
  let paused = false,
    failed = false
  for (const game of pending.slice(0, 5)) {
    await pause(1500)
    try {
      const box = parseGame(await readHtml(game.gameUrl), game)
      const before = boxes[game.id]
      ensure(
        !before.reported.some((k) => !box.reported.includes(k)) &&
          box.players.length >= before.players.length,
        'coverage decreased',
      )
      boxes[game.id] = { ...box, checkedAt: new Date(now()).toISOString() }
    } catch (error) {
      boxes[game.id] = { ...boxes[game.id], refreshFailed: true }
      failed = true
      if (error.stop) {
        paused = true
        break
      }
      if (error.name === 'TimeoutError') break
    }
  }
  return { boxes, paused, failed }
}

const limit = 2_000_000
export async function readHtml(url, fetchImpl = fetch) {
  const response = await fetchImpl(url, {
    headers: { accept: 'text/html', 'user-agent': 'BelfrySchedule/2.0 (daily schedule and box scores)' },
    signal: AbortSignal.timeout(12000),
    redirect: 'error',
  })
  if (!response.ok) {
    const error = new Error('ArbiterLive HTTP ' + response.status)
    error.stop = [401, 403, 429].includes(response.status)
    await response.body?.cancel()
    throw error
  }
  if (!response.headers.get('content-type')?.includes('text/html')) {
    await response.body?.cancel()
    throw new Error('Expected HTML')
  }
  const chunks = []
  let total = 0
  for await (const chunk of response.body) {
    total += chunk.length
    if (total > limit) throw new Error('Team response too large')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

export async function retrieve(fetchImpl = fetch) {
  return parseTeam(await readHtml(source, fetchImpl))
}
