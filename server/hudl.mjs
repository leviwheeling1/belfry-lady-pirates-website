import { parse } from 'node-html-parser'
import { z } from 'zod'
import { embed, hudlHome, imageHosts, organization, seasonFor, girls, varsity } from '../src/lib/hudl.mjs'
import { allGames } from '../src/lib/results.mjs'
import initial from './data/highlights.json' with { type: 'json' }

export class HighlightError extends Error {}
class OtherTeam extends HighlightError {}
const invalid = (message) => {
  throw new HighlightError(message)
}
const badLink = 'Use a Hudl team video URL, Belfry Fan watch link or official Share iframe.'
const idPattern = /^[a-f0-9]{24}$/
const teamPattern = /^[1-9]\d{0,11}$/
const key = z.string().regex(idPattern)
const text = (max) => z.string().trim().min(1).max(max)
const date = z.iso.date()
const metadata = z.strictObject({
  source: text(4096).optional(),
  embedUrl: text(2048).optional(),
  originalUrl: text(2048).optional(),
  id: key.optional(),
  teamId: z.string().regex(teamPattern).optional(),
  title: text(180).optional(),
  sport: text(60).optional(),
  team: text(90).optional(),
  opponent: text(120).optional(),
  gameDate: date.optional(),
  publishedAt: z.union([date, z.iso.datetime({ offset: true })]).optional(),
  duration: z.int().positive().max(86400).optional(),
  views: z.int().nonnegative().optional(),
  thumbnailUrl: text(2048).optional(),
  status: z.enum(['public', 'private', 'removed', 'unavailable']).default('public'),
})

function safeUrl(raw) {
  if (
    !raw ||
    !/^https:\/\/[^/]+\//i.test(raw) ||
    /[\s\\<>"'@]/.test(raw.split('?')[0]) ||
    /[\r\n\t\\]/.test(raw) ||
    !URL.canParse(raw)
  )
    invalid(badLink)
  const url = new URL(raw)
  if (url.username || url.password || url.port || url.hash) invalid(badLink)
  return url
}

// Only extract identifiers. Never render pasted markup, request a share URL, or follow short links.
export function parseHudl(source) {
  if (typeof source !== 'string' || source.length > 4096) invalid(badLink)
  let raw = source.trim(),
    title
  if (raw.startsWith('<')) {
    if (
      !/^<iframe\b[^>]*>\s*<\/iframe>$/i.test(raw) ||
      raw.match(/\bsrc\s*=/gi)?.length !== 1 ||
      /\s(?:on[a-z]+|srcdoc)\s*=/i.test(raw)
    )
      invalid(badLink)
    const frame = parse(raw).querySelector('iframe')
    raw = frame?.getAttribute('src')
    title = frame?.getAttribute('title')?.trim()
  }
  const url = safeUrl(raw)
  let teamId, id, originalUrl
  if (url.origin === 'https://www.hudl.com' || url.origin === 'https://hudl.com') {
    const match = url.pathname.match(/^\/(?:embed\/)?video\/2\/([1-9]\d{0,11})\/([a-f0-9]{24})\/?$/i)
    if (!match) invalid(badLink)
    teamId = match[1]
    id = match[2].toLowerCase()
    originalUrl = 'https://www.hudl.com/video/2/' + teamId + '/' + id
  } else if ((url.origin + url.pathname).startsWith(hudlHome + '/')) {
    const watch = (url.origin + url.pathname).slice(hudlHome.length)
    const path = watch.match(/^\/(?:team\/([1-9]\d{0,11})\/([a-z0-9-]+)\/)?watch\/?$/)
    if (!path) invalid(badLink)
    const params = url.searchParams
    teamId = params.get('oi')
    const hr = params.get('hr')
    if (
      !teamId ||
      !teamPattern.test(teamId) ||
      (path[1] && path[1] !== teamId) ||
      params.get('ot') !== 'TEAM' ||
      !hr ||
      !/^[a-zA-Z0-9+/]{1,96}={0,2}$/.test(hr) ||
      ['oi', 'ot', 'hr'].some((k) => params.getAll(k).length !== 1)
    )
      invalid(badLink)
    const match = Buffer.from(hr, 'base64')
      .toString('utf8')
      .match(/^HighlightReelSummary([a-f0-9]{24})$/)
    if (!match) invalid(badLink)
    id = match[1]
    if (teamId === varsity && path[2] && path[2] !== 'girls-varsity-basketball') invalid(badLink)
    originalUrl = hudlHome + watch + '?' + new URLSearchParams({ hr, oi: teamId, ot: 'TEAM' })
  } else invalid(badLink)
  if (teamId !== varsity)
    throw new OtherTeam('Only Belfry girls varsity basketball videos (team 162927) are allowed.')
  return { id, teamId, originalUrl, embedUrl: embed(id), title }
}

// Accept pasted share links, including links copied as Markdown. Never follow the links.
export function reviewLinks(value, schedule = []) {
  if (typeof value !== 'string' || value.length > 200000) invalid('Paste up to 300 Hudl links.')
  const links = new Map()
  const lines = value
    .trim()
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
  if (!lines.length || lines.length > 300) invalid('Paste up to 300 Hudl links.')
  for (const [index, line] of lines.entries()) {
    // Staff can paste two columns from their own sheet, or a Markdown share link.
    const matched = line.match(/^\[([^\]]*)\]\((https:\/\/[^\s]+)\)$/)
    const fields = matched
      ? [matched[2], matched[1]]
      : line
          .split('\t')
          .map((s) => s.trim())
          .filter(Boolean)
    const url = fields.find((v) => v.startsWith('https://'))
    const label = fields.find((v) => !v.startsWith('https://'))
    const source = (url || '').replaceAll('\\&', '&').replaceAll('&amp;', '&')
    try {
      if (fields.length > 2 || fields.some((v) => v !== url && v.startsWith('https://') && !matched))
        invalid('Use a share link and optional game title.')
      const clip = label ? normalizeHighlight({ source, title: label }) : parseHudl(source)
      const match = matchingGame(clip, schedule)?.id
      if (!links.has(clip.id) || match) links.set(clip.id, { ...clip, match })
    } catch (error) {
      throw new HighlightError(
        'Line ' + (index + 1) + '. ' + (error instanceof HighlightError ? error.message : badLink),
      )
    }
  }
  return [...links.values()]
}

function fromTitle(title) {
  const game = title.split(/\s*(?:[•·|–]| - | highlights?\b| game recap| \d{4}-\d{2}-\d{2}\b)/i)[0]
  const match =
    game.match(/^Belfry(?: High School)?\s+(?:at|vs\.?|@)\s+(.+)$/i) ||
    game.match(/^(.+?)\s+(?:at|vs\.?|@)\s+Belfry(?: High School)?$/i)
  const d = title.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2}),\s+(\d{4})\b/i)
  const iso = d
    ? d[3] +
      '-' +
      String(
        'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(d[1].toLowerCase()) + 1,
      ).padStart(2, '0') +
      '-' +
      d[2].padStart(2, '0')
    : title.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0]
  return { opponent: match?.[1].trim(), gameDate: date.safeParse(iso).data }
}
export function normalizeHighlight(input) {
  const result = metadata.safeParse(input)
  if (!result.success)
    invalid('Check ' + (result.error.issues[0].path.join(' / ') || 'highlight fields') + '.')
  const { source, embedUrl, originalUrl, ...data } = result.data
  const clip = parseHudl(source ?? embedUrl ?? originalUrl)
  const { teamId, id } = clip
  if (
    (data.id && data.id !== id) ||
    (data.teamId && data.teamId !== teamId) ||
    [originalUrl, embedUrl].some((v) => v && parseHudl(v).embedUrl !== clip.embedUrl)
  )
    invalid('The Hudl team and highlight IDs must match.')
  if (originalUrl) clip.originalUrl = parseHudl(originalUrl).originalUrl
  if ((data.team && data.team !== girls.team) || (data.sport && data.sport !== girls.sport))
    invalid('Use Girls Varsity Basketball only.')
  const title = data.title || clip.title
  if (!title || title.length > 180) invalid('Enter a title or paste an iframe with a title.')
  if (data.thumbnailUrl && !imageHosts.includes(safeUrl(data.thumbnailUrl).origin))
    invalid('Choose an approved Hudl thumbnail URL.')
  const details = fromTitle(title)
  return {
    ...clip,
    ...data,
    ...girls,
    title,
    opponent: data.opponent || details.opponent,
    gameDate: data.gameDate || details.gameDate,
  }
}

export const starter = initial.map(normalizeHighlight)
export function parseCatalog(value, limit = 2000, schoolFeed = false) {
  if (
    !value ||
    ![organization, Number(organization)].includes(value.organizationId) ||
    !Array.isArray(value.highlights) ||
    value.highlights.length > limit
  )
    invalid('Expected a Belfry 21194 highlights list with up to ' + limit + ' entries.')
  const items = new Map()
  for (const [index, row] of value.highlights.entries()) {
    try {
      let item
      if (
        row &&
        typeof row.id === 'string' &&
        idPattern.test(row.id) &&
        ['private', 'removed', 'unavailable'].includes(row.status)
      ) {
        if (row.teamId != null && String(row.teamId) !== varsity)
          throw new OtherTeam('Only girls varsity basketball is allowed.')
        item = { id: row.id, status: row.status }
      } else item = normalizeHighlight(row)
      const old = items.get(item.id)
      if (!old || old.status === 'public') items.set(item.id, item)
    } catch (error) {
      if (schoolFeed && error instanceof OtherTeam) continue
      throw new HighlightError(
        'Entry ' +
          (index + 1) +
          '. ' +
          (error instanceof HighlightError ? error.message : 'Check this item.'),
      )
    }
  }
  return [...items.values()]
}

const schoolName = (s) =>
  s
    .toLowerCase()
    .replace(/\s+high school$/, '')
    .replace(/[^a-z0-9]/g, '')
const completed = (g) => /^[WL] \d+-\d+$/.test(g.status)
export function matchingGame(clip, schedule) {
  if (clip.teamId !== varsity || clip.gameId === null) return
  if (clip.gameId) return schedule.find((g) => completed(g) && g.id === clip.gameId)
  if (!clip.gameDate || !clip.opponent || !schoolName(clip.opponent)) return
  const matches = schedule.filter(
    (g) => completed(g) && g.date === clip.gameDate && schoolName(g.opponent) === schoolName(clip.opponent),
  )
  return matches.length === 1 ? matches[0] : undefined
}
export function publicClips(rows, current) {
  const schedule = allGames(current)
  const timestamp = (h) => Date.parse(h.publishedAt || h.gameDate || '') || 0
  return rows
    .filter((x) => !x.hidden && x.status === 'public' && x.teamId === varsity && x.embedUrl === embed(x.id))
    .map((item) => {
      const { hidden, status, revision, ...clip } = item
      const game = matchingGame(clip, schedule)
      const gameDate = game?.date || clip.gameDate
      return {
        ...clip,
        gameId: game?.id,
        result: game?.status,
        opponent: game?.opponent.replace(/ High School$/i, '') || clip.opponent,
        gameDate,
        season: seasonFor(gameDate || clip.publishedAt),
      }
    })
    .sort((a, b) => timestamp(b) - timestamp(a) || b.id.localeCompare(a.id))
}

// Read only explicit Watch links in the site's own results. Never visit a video URL.
export function scheduleClips(schedule) {
  const found = new Map()
  for (const g of schedule) {
    if (!g.watch || !completed(g)) continue
    let clip
    try {
      const opponent = g.opponent.replace(/ High School$/i, '')
      clip = normalizeHighlight({
        source: g.watch,
        title: 'Belfry ' + (g.site === '@' ? 'at' : 'vs') + ' ' + opponent + ' Highlights',
        opponent,
        gameDate: g.date,
      })
    } catch {
      continue
    }
    // Repeated links can be a generic watch link. Avoid attributing them to a specific game.
    found.set(clip.id, found.has(clip.id) ? null : clip)
  }
  return [...found.values()].filter(Boolean)
}
