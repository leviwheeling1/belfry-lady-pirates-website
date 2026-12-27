import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import { parse } from 'node-html-parser'
import { isFinal } from './arbiter.mjs'
import initial from './data/varsity-2026.json' with { type: 'json' }

export const gamesUrl = 'https://kentuckyhoopssource.com/api/kygbk26/games.json'
export const boardUrl = 'https://bluegrassboard.com/team/belfry/girls-basketball'
const teamId = 60750
const text = (el) => el?.text.trim().replace(/\s+/g, ' ') || ''
const nameKey = (name) =>
  name
    .toLowerCase()
    .replace(/ high school$| \([a-z]{2}\)$/g, '')
    .replace(/[^a-z0-9]/g, '')
const key = (g) => g.date + '|' + nameKey(g.opponent)
const validDate = (s) =>
  /^202[67]-\d\d-\d\d$/.test(s) &&
  s >= '2026-11-01' &&
  s <= '2027-04-30' &&
  new Date(s).toISOString().startsWith(s)
const validName = (s) => typeof s === 'string' && /^[\p{L}\p{M}0-9][\p{L}\p{M}0-9 .&'’()/,-]{1,74}$/u.test(s)
const validFinal = (side, a, b) =>
  [a, b].every((n) => Number.isInteger(n) && n >= 0 && n <= 250) && a !== b && side === (a > b ? 'W' : 'L')
const cells = (tr) => tr.querySelectorAll('td')
const withHeader = (doc, cols) =>
  doc.querySelectorAll('table').find((t) => t.querySelectorAll('th').map(text).join('|') === cols)
const anchorCheck = (games) => {
  const confirmed = initial.schedule.filter(
    (g) => isFinal(g) && games.some((x) => key(x) === key(g) && x.status === g.status),
  )
  assert.ok(confirmed.length >= 5, 'Different season or incomplete source')
}
export function parseGames(payload) {
  assert.equal(payload.event_code, 'kygbk26')
  const games = []
  for (const g of payload.games) {
    const us = g.sides.find((s) => s.team_id === teamId)
    if (!us) continue
    const other = g.sides.find((s) => s !== us)
    assert.ok(
      g.sides.length === 2 &&
        us.name === 'Belfry' &&
        us.school_slug === 'belfry' &&
        validDate(g.date) &&
        validName(other.name) &&
        Number.isSafeInteger(g.id),
    )
    if (!validFinal(us.result, us.score, other.score) || other.result !== (us.result === 'W' ? 'L' : 'W'))
      continue
    games.push({
      date: g.date,
      opponent: other.name,
      site: us.is_home ? 'vs' : '@',
      status: us.result + ' ' + us.score + '-' + other.score,
      id: 'kh-' + g.id,
      gameUrl: 'https://kentuckyhoopssource.com/game/' + g.id + '/',
    })
  }
  anchorCheck(games)
  return games
}
export function parseBoard(html) {
  const doc = parse(html)
  assert.equal(text(doc.querySelector('h1')), "Belfry Girls' Basketball")
  const rows = withHeader(doc, '#|Name|Pos|Yr|Ht / Wt|Profile').querySelectorAll('tr').slice(1)
  const roster = rows.map((row) => {
    const [NUMBER, PLAYER, position, grade] = cells(row).map(text)
    assert.ok(
      validName(PLAYER) &&
        /^\d{0,2}$/.test(NUMBER) &&
        /^[a-z /-]{0,14}$/i.test(position) &&
        /^[a-z0-9 .-]{0,14}$/i.test(grade),
    )
    return {
      PLAYER,
      NUMBER: NUMBER || null,
      position,
      grade: grade.replace(/(\d)(Th|Nd|St|Rd)$/i, (s) => s.toLowerCase()),
    }
  })
  assert.ok(
    roster.length >= 5 &&
      roster.length <= 35 &&
      new Set(roster.map((p) => nameKey(p.PLAYER))).size === roster.length,
  )
  const games = []
  for (const row of withHeader(doc, 'Date|Opponent|Result').querySelectorAll('tr').slice(1)) {
    const [dateCell, match, result] = cells(row)
    const [m, d] = text(dateCell).split('/').map(Number)
    const date =
      (m > 6 ? '2026' : '2027') + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0')
    const path = result?.querySelector('a')?.getAttribute('href')
    const opponent = text(match?.querySelector('a'))
    const score = text(result).match(/^([WL]) (\d+)[–-](\d+)$/)
    if (
      !validDate(date) ||
      !validName(opponent) ||
      !/^\/game\/\d+$/.test(path) ||
      !score ||
      !validFinal(score[1], +score[2], +score[3])
    )
      continue
    games.push({
      date,
      opponent,
      site: text(match).startsWith('at ') ? '@' : 'vs',
      id: 'bb-' + path.split('/')[2],
      status: score[1] + ' ' + score[2] + '-' + score[3],
      gameUrl: 'https://bluegrassboard.com' + path,
    })
  }
  anchorCheck(games)
  return { roster, games }
}
const stats = {
  Min: 'MIN',
  Pts: 'PTS',
  '3PM': '3FGM',
  '3PA': '3FGA',
  FTM: 'FTM',
  FTA: 'FTA',
  Reb: 'REB',
  OReb: 'OREB',
  Ast: 'AST',
  Stl: 'STL',
  Blk: 'BLK',
  TO: 'TO',
  PF: 'PF',
}
export function parseBoardBox(html, game, roster) {
  const doc = parse(html)
  const event = JSON.parse(doc.querySelector('script[type="application/ld+json"]').text)
  assert.ok(event.sport === "Girls' Basketball" && event.startDate === game.date)
  const teams = doc
    .querySelectorAll('.stats .stat')
    .slice(0, 2)
    .map((s) => [nameKey(text(s.querySelector('a'))), text(s.querySelector('b'))])
  const scores = Object.fromEntries(teams)
  assert.equal(game.status.slice(2), scores.belfry + '-' + scores[nameKey(game.opponent)])
  const table = doc
    .querySelectorAll('table.boxtbl')
    .find((t) => text(t.parentNode.previousElementSibling) === 'Belfry')
  if (!table) return null
  const headings = table.querySelectorAll('th').map(text)
  assert.ok(headings[0] === 'Player' && Object.keys(stats).every((k) => headings.includes(k)))
  const players = table
    .querySelectorAll('tr:not(.tot)')
    .slice(1)
    .map((tr) => {
      const line = cells(tr)
      const name = text(line[0].querySelector('a'))
      const p = roster.find((p) => nameKey(p.PLAYER) === nameKey(name))
      assert.ok(p && line.length === headings.length)
      const row = { PLAYER: p.PLAYER, NUMBER: p.NUMBER, PLAYED: 'Yes' }
      for (const [k, col] of Object.entries(stats)) {
        const v = text(line[headings.indexOf(k)])
        assert.match(v, /^\d{0,3}$/)
        row[col] = v || null
      }
      const two = Number(row.PTS) - Number(row.FTM) - 3 * Number(row['3FGM'])
      assert.ok(
        two >= 0 &&
          two % 2 === 0 &&
          +row.OREB <= +row.REB &&
          +row.FTM <= +row.FTA &&
          +row['3FGM'] <= +row['3FGA'],
      )
      if (two) row['2FGM'] = String(two / 2)
      if (row.REB) row.DREB = String(+row.REB - Number(row.OREB))
      return row
    })
  assert.ok(players.length >= 5 && new Set(players.map((p) => p.PLAYER)).size === players.length)
  assert.equal(
    players.reduce((s, p) => s + Number(p.PTS), 0),
    Number(scores.belfry),
  )
  return {
    players,
    status: 'partial',
    reported: ['Offense', 'Defense', 'Participation'],
    warnings: [],
    source: game.gameUrl,
  }
}

const avg = (n, gp) => (Math.round((n * 10) / gp) / 10).toFixed(1)
const pct = (n, d) => (d > 0 ? (Number(n) / d).toFixed(3) : null)
// The original eight complete reports have verified season totals. Rebuild the
// additional games each time so a correction or a retry never counts twice.
export function totals(feed, roster) {
  const base = initial.players
  const players = roster.map((p) => ({ ...base.find((b) => b.PLAYER === p.PLAYER), ...p }))
  const team = { ...initial.team }
  let rebounds = base.reduce((s, p) => s + Number(p.REB), 0)
  for (const g of feed.schedule) {
    const box = feed.boxScores[g.id]
    if (!isFinal(g) || !box?.players.length || initial.boxScores[g.id]?.players.length) continue
    const [us, them] = g.status.slice(2).split('-').map(Number)
    team.GP = String(+team.GP + 1)
    team.PTS = String(+team.PTS + us)
    team.PA = String(+team.PA + them)
    for (const line of box.players) {
      const p = players.find((p) => p.PLAYER === line.PLAYER)
      assert.ok(p)
      p.GP = String(Number(p.GP ?? 0) + 1)
      rebounds += Number(line.REB)
      for (const k of [
        'PTS',
        '2FGM',
        '3FGM',
        '3FGA',
        'FTM',
        'FTA',
        'AST',
        'REB',
        'OREB',
        'DREB',
        'STL',
        'BLK',
        'TO',
      ]) {
        if (k === 'PTS' && p.PTS == null)
          p.PTS = 2 * Number(p['2FGM'] ?? 0) + 3 * Number(p['3FGM'] ?? 0) + Number(p.FTM ?? 0)
        p[k] = String(Number(p[k] ?? 0) + Number(line[k] ?? 0))
      }
      for (const [k, v] of Object.entries({
        PPG: 'PTS',
        APG: 'AST',
        RPG: 'REB',
        SPG: 'STL',
        BPG: 'BLK',
        TOPG: 'TO',
      }))
        p[k] = avg(+p[v], +p.GP)
      p['3P%'] = pct(p['3FGM'], p['3FGA'])
      p['FT%'] = pct(p.FTM, p.FTA)
      // This source doesn't include 2-point attempts. Never mix shooting denominators.
      p['2FGA'] = null
      p['FG%'] = null
    }
  }
  team.PPG = avg(+team.PTS, +team.GP)
  team.PAPG = avg(+team.PA, +team.GP)
  team.RPG = avg(rebounds, +team.GP)
  for (const p of players) if (feed.absences?.[nameKey(p.PLAYER)]?.confirmed) p.rosterStatus = 'former'
  return { players, team }
}

export async function download(url) {
  const r = await fetch(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(22000),
    headers: { 'user-agent': 'BelfryLadyPirates/1.0 (varsity results)' },
  })
  if (!r.ok) {
    const e = new Error('Upstream ' + r.status)
    e.stop = [401, 403, 429].includes(r.status)
    throw e
  }
  const s = await r.text()
  assert.ok(s.length < 6_000_000)
  return s
}
export async function collectOpen(previous, read = download, now = new Date(), pause = sleep) {
  assert.equal(previous.season, initial.season)
  const next = structuredClone(previous)
  const errors = []
  let board, games
  for (const [label, url, parseSource] of [
    ['scores', gamesUrl, (s) => parseGames(JSON.parse(s))],
    ['roster', boardUrl, parseBoard],
  ]) {
    if (previous.accessPaused?.[label]) {
      errors.push(label + ': access paused')
      continue
    }
    try {
      if (label === 'scores') games = parseSource(await read(url))
      else board = parseSource(await read(url))
    } catch (e) {
      errors.push(label + ': ' + (e.stop ? e.message : 'unavailable or invalid'))
      if (e.stop) next.accessPaused = { ...next.accessPaused, [label]: true }
    }
  }
  if (!games && !board) return { next, errors }
  const roster = previous.players.map(({ PLAYER, NUMBER, position, grade }) => ({
    PLAYER,
    NUMBER,
    position,
    grade,
  }))
  if (board) {
    const seen = new Set(board.roster.map((p) => nameKey(p.PLAYER)))
    const active = roster.filter((p) => !previous.absences?.[nameKey(p.PLAYER)]?.confirmed)
    // Don't infer departures from a truncated response. Two healthy checks a day
    // apart are required. Season lines stay available in stats and old games.
    const matches = active.filter((p) => seen.has(nameKey(p.PLAYER))).length
    if (matches < Math.max(5, Math.ceil(active.length * 0.8))) {
      errors.push('Incomplete roster')
      board = undefined
    }
  }
  if (board) {
    const seen = new Set(board.roster.map((p) => nameKey(p.PLAYER)))
    next.absences = {}
    for (const p of roster) {
      const id = nameKey(p.PLAYER)
      if (seen.has(id)) continue
      const since = previous.absences?.[id]?.since ?? now.getTime()
      next.absences[id] = { since, confirmed: now.getTime() - since >= 86400000 }
    }
    for (const line of board.roster) {
      const known = roster.find((p) => nameKey(p.PLAYER) === nameKey(line.PLAYER))
      if (known) Object.assign(known, { ...line, PLAYER: known.PLAYER })
      else roster.push(line)
    }
  }
  // Only a final on an exact game can replace a scheduled status. A lone
  // source cannot erase a final, reactivate a cancellation or move a game.
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/New_York' }).format(now)
  const boardGames = board?.games ?? []
  const incoming = new Map([...boardGames, ...(games ?? [])].map((g) => [key(g), g]))
  for (const [k, g] of incoming) {
    if (g.date > today) continue
    const other = boardGames.find((b) => key(b) === k)
    if (other && other.status !== g.status) {
      errors.push('Scores disagree on ' + g.date)
      continue
    }
    const matches = next.schedule.filter((old) => key(old) === k)
    if (!matches.length) {
      if (next.schedule.some((old) => old.id === g.id)) continue
      next.schedule.push({ ...g, time: null })
    } else if (matches.length === 1) {
      const old = matches[0]
      if (old.status === 'Scheduled') old.status = g.status
      else if (isFinal(old) && old.status !== g.status) {
        if (!initial.boxScores[old.id]?.players.length && other && games?.some((x) => key(x) === k)) {
          old.status = g.status
          delete next.boxScores[old.id]
        } else errors.push('Review final on ' + g.date)
      }
    }
  }
  next.schedule.sort((a, b) => a.date.localeCompare(b.date))
  const finals = next.schedule.filter(isFinal)
  const w = finals.filter((g) => g.status.startsWith('W')).length
  next.record = w + '-' + (finals.length - w)
  const pending = []
  for (const g of finals) {
    const entry = (next.boxScores[g.id] ??= { status: 'unreported', players: [], warnings: [], reported: [] })
    const match = boardGames.find((b) => key(b) === key(g) && b.status === g.status)
    if (!match || initial.boxScores[g.id]?.players.length) continue
    if (!entry.players.length || now - Date.parse(entry.checkedAt) > 7 * 86400000)
      pending.push({ g, match, entry })
  }
  pending.sort(
    (a, b) =>
      Number(!!a.entry.players.length) - Number(!!b.entry.players.length) ||
      (a.entry.checkedAt || '').localeCompare(b.entry.checkedAt || ''),
  )
  for (const { g, entry, match } of pending.slice(0, 5)) {
    await pause(1300)
    entry.checkedAt = now.toISOString()
    try {
      const result = parseBoardBox(await read(match.gameUrl), match, roster)
      if (result && result.players.length >= entry.players.length) Object.assign(entry, result)
    } catch (e) {
      errors.push('Box score unavailable on ' + g.date)
      if (e.stop) {
        next.accessPaused = { ...next.accessPaused, roster: true }
        break
      }
    }
  }
  Object.assign(next, totals(next, roster), {
    checkedAt: now.toISOString(),
    mode: errors.length ? 'partial' : 'automatic',
    fromSnapshot: false,
  })
  return { next, errors }
}
