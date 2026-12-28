import portraits from './data/roster-portraits.json' with { type: 'json' }
import stories from './data/chapters.json' with { type: 'json' }
import { randomUUID } from 'node:crypto'
import saved from './data/varsity-2026.json' with { type: 'json' }
import { retrieve, collectGames, readHtml, isFinal, DAY } from './arbiter.mjs'
import { publicClips, starter } from './hudl.mjs'
export const snapshot = { ...saved, mode: 'snapshot', fromSnapshot: true }
export const season = snapshot.season

export async function refresh(db, { load = retrieve, getGame = readHtml, now = Date.now, pause } = {}) {
  const token = randomUUID()
  // Claim before any request. A crash cannot accidentally reset the waiting period.
  const {
    rows: [row],
  } = await db.query(
    `UPDATE lp_feed SET token=$2,next_at=now()+interval '24 hours',last_attempt=now()
    WHERE season=$1 AND NOT paused AND next_at<=now() RETURNING payload`,
    [season, token],
  )
  if (!row) {
    const {
      rows: [state],
    } = await db.query('SELECT paused,next_at FROM lp_feed WHERE season=$1', [season])
    if (!state) throw Error('Run the Lady Pirates migration first')
    return state.paused ? Infinity : Math.max(60000, +state.next_at - now())
  }
  const previous = row.payload
  let data,
    issue = null
  try {
    const team = await load()
    if (
      team.season !== season ||
      !team.team?.GP ||
      team.players.length < previous.players.length ||
      new Set(team.players.map((p) => slug(p.PLAYER))).size !== team.players.length ||
      previous.players.some((old) => !team.players.some((p) => p.PLAYER === old.PLAYER)) ||
      team.schedule.length < previous.schedule.length ||
      +team.team.GP < +previous.team.GP ||
      previous.schedule.some((old) => !team.schedule.some((g) => old.id === g.id))
    )
      throw Error('Coverage changed')
    const { boxes, failed, paused } = await collectGames(team, previous, getGame, now, pause)
    data = {
      ...team,
      boxScores: boxes,
      mode: paused ? 'paused' : failed ? 'partial' : 'daily',
      checkedAt: new Date(now()).toISOString(),
      fromSnapshot: false,
    }
    if (paused || failed)
      issue = paused
        ? 'Source access paused. Review authorization.'
        : 'Some game reports could not be refreshed.'
  } catch (error) {
    data = { ...previous, mode: error.stop ? 'paused' : 'stale' }
    issue = error.stop
      ? 'Source access paused. Review authorization.'
      : 'Refresh failed or coverage decreased. Last good copy retained.'
  }
  const result = await db.query(
    `UPDATE lp_feed SET payload=$3, paused=$4,issue=$5,next_at=now()+interval '24 hours'
    WHERE season=$1 AND token=$2`,
    [season, token, data, data.mode === 'paused', issue],
  )
  if (!result.rowCount) throw Error('Update reservation changed')
  return data.mode === 'paused' ? Infinity : DAY
}
export function startFeed(db, invalidate) {
  if (process.env.ARBITER_FETCH_ENABLED !== 'true') return
  if (!db || db.branch !== 'production')
    throw Error('Only the production database can reserve an authorized import')
  async function run() {
    let delay = 300000
    try {
      delay = await refresh(db)
      invalidate()
    } catch {
      console.warn('Feed unavailable. No uncoordinated refresh attempted.')
    }
    if (Number.isFinite(delay)) setTimeout(run, delay + 1500).unref()
  }
  void run()
}

export const emptyContent = { players: {}, games: {}, stories, announcement: '', coach: 'Bobby Varney' }
const slug = (name) =>
  name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
export function published(raw, content, dbIssue = false) {
  const boxes = {},
    numbers = new Map(),
    names = new Map()
  for (const report of Object.values(raw.boxScores))
    for (const line of report.players) {
      if (line.NUMBER != null) numbers.set(line.PLAYER, line.NUMBER)
    }
  // The editor also supplies portraits to deployments without the full photo set.
  // Use the bundled sizes, action shots and credits when the selected image is the same portrait.
  const defaults = raw.season === portraits.season ? portraits.players : {}
  const players = raw.players.map((p) => {
    const id = slug(p.PLAYER),
      edit = content.players[id] ?? {}
    const name = edit.name || p.PLAYER,
      number = edit.number ?? p.NUMBER ?? numbers.get(p.PLAYER) ?? null
    names.set(p.PLAYER, { id, name, number })
    return {
      ...p,
      ...edit.stats,
      id,
      PLAYER: name,
      NUMBER: number,
      bio: edit.bio || '',
      position: edit.position || p.position || '',
      grade: edit.grade || p.grade || '',
      photo: edit.photo === defaults[id] ? '' : edit.photo || '',
    }
  })
  const games = raw.schedule
    .map((g) => {
      const override = content.games[g.id] ?? {}
      const game = { ...g, ...override }
      if (['Cancelled', 'Postponed'].includes(game.status)) delete game.watch
      const original = raw.boxScores[g.id]
      if (isFinal(game)) {
        const keep =
          original && game.status === g.status && game.opponent === g.opponent && game.date === g.date
        boxes[game.id] = keep
          ? {
              status: original.status,
              ...(original.source === undefined ? {} : { source: original.source }),
              players: original.players.map((p) => {
                const person = names.get(p.PLAYER)
                return {
                  ...p,
                  id: person?.id ?? null,
                  PLAYER: person?.name ?? p.PLAYER,
                  NUMBER: person?.number ?? p.NUMBER,
                }
              }),
              discrepancy: !!original.warnings.length,
              refreshFailed: !!original.refreshFailed,
            }
          : { status: 'unreported', players: [] }
      }
      if (game.opponent !== g.opponent || game.date !== g.date) game.gameUrl = ''
      return game
    })
    .sort((a, b) => a.date.localeCompare(b.date))
  const finals = games.filter(isFinal)
  const won = finals.filter((g) => g.status.startsWith('W')).length
  const reports = Object.values(boxes).filter((b) => ['reported', 'partial'].includes(b.status)).length
  return {
    school: raw.school,
    sport: raw.sport,
    season: raw.season,
    timezone: raw.timezone,
    record: won + '-' + (finals.length - won),
    schedule: games,
    highlights: publicClips(starter, games),
    players,
    team: raw.team,
    boxScores: boxes,
    reports,
    finals: finals.length,
    checkedAt: raw.checkedAt,
    mode: dbIssue ? 'stale' : raw.mode,
    fromSnapshot: raw.fromSnapshot,
    stories: content.stories.filter((s) => s.published).map(({ published, ...s }) => s),
    announcement: content.announcement,
    coach: content.coach,
  }
}

export function createStore(db) {
  let lastGood,
    expires = 0,
    pending,
    generation = 0
  function reset() {
    generation++
    expires = 0
    pending = null
  }
  async function current() {
    const {
      rows: [state],
    } = await db.query(
      `SELECT f.payload,f.next_at,f.issue,f.paused,c.revision,c.content FROM lp_feed f JOIN lp_content c USING(season) WHERE season=$1`,
      [season],
    )
    if (!state) throw Error('No data. Run database migration.')
    return state
  }
  async function read() {
    if (!db) return published(snapshot, emptyContent)
    if (expires > Date.now()) return lastGood
    if (pending) return pending
    const version = generation
    pending = current()
      .then((r) => {
        const data = published(r.payload, r.content)
        if (version === generation) {
          lastGood = data
          expires = Date.now() + 30000
        }
        return data
      })
      .catch(() => {
        const data = lastGood ? { ...lastGood, mode: 'stale' } : published(snapshot, emptyContent, true)
        if (version === generation) {
          expires = Date.now() + 5000
          lastGood = data
        }
        return data
      })
      .finally(() => {
        if (version === generation) pending = null
      })
    return pending
  }
  return { current, read, reset }
}
