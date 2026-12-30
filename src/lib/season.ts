import { allGames, archivePath, pastSeason } from './results.mjs'
export type StatLine = Record<string, string | null> & {
  PLAYER: string
  NUMBER: string | null
  id: string | null
}
export type Player = StatLine & { id: string; bio: string; photo: string; grade: string; position: string }
export type Game = {
  id: string
  date: string
  time: string | null
  site: 'vs' | '@'
  opponent: string
  status: string
  gameUrl: string
  venue?: string
  neutral?: boolean
  watch?: string
  recap?: string
}
export type Story = { id: string; year: number; title: string; body: string; source?: string; photo?: string }
export type Highlight = {
  id: string
  teamId: string
  title: string
  sport: string
  team: string
  opponent?: string
  gameDate?: string
  publishedAt?: string
  thumbnailUrl?: string
  embedUrl: string
  originalUrl: string
  duration?: number
  views?: number
  result?: string
  gameId?: string
  pinned?: boolean
  season: string
}
export type Data = {
  highlights?: Highlight[]
  season: string
  players: Player[]
  schedule: Game[]
  record: string
  team: Record<string, string>
  reports: number
  finals: number
  boxScores: Record<
    string,
    { status: string; source?: string; players: StatLine[]; discrepancy?: boolean; refreshFailed?: boolean }
  >
  stories: Story[]
  announcement: string
  coach: string
  checkedAt: string
  mode: string
  fromSnapshot: boolean
}
export type State = { data: Data; path: string; now: number }
export const sponsor = 'https://duncanfamilydental.com'
export const homeCourt = 'Belfry High School, Belfry, KY'
export const other = (g: Game) => g.opponent.replace(/ High School$/i, '')
export const pretty = (season: string) => season.replace('-', '–')
export const when = (d: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) =>
  new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'America/New_York' }).format(
    new Date(d.includes('T') ? d : d + 'T12:00:00Z'),
  )
const eastern = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/New_York' })
export const dateET = (now: number) => eastern.format(now)
export const tip = (g: Game) => (g.time ? g.time.replace(':00 ', ' ') + ' ET' : 'Time TBA')
export const place = (g: Game) => (g.neutral ? 'Neutral' : g.site === 'vs' ? 'Home' : 'Away')
export const venue = (g: Game) => g.venue || (g.site === 'vs' ? homeCourt : g.opponent)
export const final = (g: Game) => /^[WL] \d+-\d+$/.test(g.status)
export const score = (g: Game) => pretty(g.status.substring(2))
export const gameLink = (g: Game) => '/game/' + g.id
export const roster = (data: Data, includePast = false) =>
  data.players
    .filter((p) => includePast || p.rosterStatus !== 'former')
    .sort((a, b) => Number(a.NUMBER ?? 100) - Number(b.NUMBER ?? 100))
export const playerLink = (p: StatLine) => '/player/' + p.id
export function gamesAt(schedule: Game[], now: number) {
  const today = dateET(now)
  const scheduled = schedule.filter((g) => g.status === 'Scheduled' && g.date >= today)
  const results = schedule.filter(final).reverse()
  const next = scheduled[0]
  const last = results[0]
  const featured = next?.date === today ? next : last?.date === today ? last : next
  return {
    today,
    next,
    last,
    scheduled,
    results,
    featured,
    mode: featured?.date === today ? (final(featured) ? 'final' : 'today') : next ? 'season' : 'archive',
  }
}
export const statNames: Record<string, string> = {
  GP: 'Games played',
  PPG: 'Points per game',
  APG: 'Assists per game',
  RPG: 'Rebounds per game',
  SPG: 'Steals per game',
  BPG: 'Blocks per game',
  TOPG: 'Turnovers per game',
  PTS: 'Points',
  REB: 'Rebounds',
  AST: 'Assists',
  STL: 'Steals',
  BLK: 'Blocks',
  TO: 'Turnovers',
  '2FGM': 'Two-pointers made',
  '2FGA': 'Two-pointers attempted',
  '3FGM': 'Three-pointers made',
  '3FGA': 'Three-pointers attempted',
  FTM: 'Free throws made',
  FTA: 'Free throws attempted',
  'FG%': 'Field goal percentage',
  'FT%': 'Free throw percentage',
  '3P%': 'Three-point percentage',
  PF: 'Personal fouls',
  MIN: 'Minutes played',
  DREB: 'Defensive rebounds',
  OREB: 'Offensive rebounds',
  PAPG: 'Points allowed per game',
}
export function value(line: StatLine, key: string) {
  if (
    key === 'PTS' &&
    !('PTS' in line) &&
    Number(line.GP) > 0 &&
    ['2FGM', '3FGM', 'FTM'].some((k) => line[k] != null)
  ) {
    return 2 * Number(line['2FGM']) + 3 * Number(line['3FGM']) + Number(line.FTM)
  }
  return line[key] == null ? null : Number(line[key])
}
export function stat(line: StatLine, key: string) {
  const n = value(line, key)
  if (n == null || !Number.isFinite(n)) return '–'
  return key.endsWith('%') ? (n * 100).toFixed(1) + '%' : (line[key] ?? String(n))
}
export const ordered = (people: StatLine[], field: string, asc = false) =>
  [...people].sort((a, b) => {
    if (field === 'PLAYER') return a.PLAYER.localeCompare(b.PLAYER) * (asc ? 1 : -1)
    const x = value(a, field),
      y = value(b, field)
    return x === y ? 0 : x == null ? 1 : y == null ? -1 : (x - y) * (asc ? 1 : -1)
  })
// Export real UTC instants. Eastern standard and daylight offsets differ by date.
function stamp(g: Game) {
  const t = g.time?.match(/(\d+):(\d+) ([AP])M/)
  if (!t) return null
  const [y, m, d] = g.date.split('-').map(Number)
  const utc = Date.UTC(y, m - 1, d, (+t[1] % 12) + (t[3] === 'P' ? 12 : 0), +t[2])
  const offset = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    timeZoneName: 'longOffset',
  })
    .formatToParts(utc)
    .find((p) => p.type === 'timeZoneName')!.value
  return utc - Number(offset.slice(3, 6)) * 3600000
}
const utcText = (ms: number) => new Date(ms).toISOString().replaceAll(/[:-]/g, '').slice(0, 15) + 'Z'
const escapeEvent = (s: string) =>
  s
    .replace(/[\\;,]/g, '\\$&')
    .replace(/\r?\n/g, '\\n')
    .replace(/\r/g, '')
export function calendar(games: Game[], now = Date.now()) {
  const events = games.map((g) => {
    const t = stamp(g)
    return [
      'BEGIN:VEVENT',
      'UID:lp-' + g.id + '@belfry-basketball',
      'DTSTAMP:' + utcText(now),
      ...(t
        ? ['DTSTART:' + utcText(t), 'DURATION:PT90M']
        : ['DTSTART;VALUE=DATE:' + g.date.replaceAll('-', '')]),
      'SUMMARY:' + escapeEvent('Belfry Lady Pirates ' + g.site + ' ' + other(g)),
      'LOCATION:' + escapeEvent(venue(g)),
      'END:VEVENT',
    ]
  })
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Belfry Lady Pirates//Basketball//EN',
    ...events.flat(),
    'END:VCALENDAR',
    '',
  ]
    .map((s) => s.replace(/(.{64})(?=.)/gu, '$1\r\n '))
    .join('\r\n')
}
export function pageTitle({ path, data }: State) {
  const clip = data.highlights?.find((h) => '/highlights/' + h.id === path)
  const game = allGames(data.schedule).find((x) => gameLink(x) === path)
  const player = data.players.find((x) => playerLink(x) === path)
  const names: Record<string, string> = {
    '/': 'Belfry Lady Pirates | Girls Basketball',
    '/schedule': 'Schedule',
    [archivePath]: pretty(pastSeason) + ' Results',
    '/team': 'Roster',
    '/stats': 'Stats',
    '/history': 'History',
    '/highlights': 'Highlights',
    '/sponsor': 'Our Sponsor · Dr. Tiffany Todd Duncan',
    '/privacy': 'Privacy Policy',
    '/terms': 'Terms of Service',
    '/admin': 'Team editor',
  }
  const name = game ? 'Belfry ' + game.site + ' ' + other(game) : player?.PLAYER || clip?.title || names[path]
  return {
    title: path === '/' ? name : (name || 'Page not found') + ' | Belfry Lady Pirates',
    status: name ? 200 : 404,
  }
}
