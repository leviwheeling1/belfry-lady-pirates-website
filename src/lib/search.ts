import { coachingStaff } from './photos.mjs'
import { allGames } from './results.mjs'
import { finalists, games, players as seasons } from './archive'
import { final, gameLink, other, playerLink, pretty, roster, tip, when, type Data } from './season'

type Hit = { title: string; subtitle: string; href: string; number?: string | null; terms?: string }
const normalize = (q: string) =>
  q
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

// Keep results inside the currently published copy, including staff corrections.
export function findTeam(data: Data, input: string): Hit[] {
  const people = roster(data).map((player) => ({
    title: player.PLAYER,
    subtitle: 'Roster',
    href: playerLink(player),
    number: player.NUMBER,
    terms: [player.position, player.grade, player.NUMBER].join(' '),
  }))
  if (/^#\s*\d*$/.test(input.trim())) {
    const n = input.replace(/\D/g, '')
    return people.filter((p) => !n || p.number === n)
  }
  const query = normalize(input)
  if (!query) return []
  const fixtures = allGames(data.schedule).map((game) => ({
    title: 'Belfry ' + game.site + ' ' + other(game),
    subtitle:
      when(game.date, { day: 'numeric', month: 'short', year: 'numeric' }) +
      ' · ' +
      (final(game) ? pretty(game.status) : game.status === 'Scheduled' ? tip(game) : game.status),
    href: gameLink(game),
    terms: when(game.date, { month: 'long' }) + ' ' + game.date,
  }))
  const past = Object.entries(games).flatMap(([year, rounds]) =>
    rounds.map(([round, opponent, result, , story], i) => ({
      title: year + ' · ' + opponent,
      subtitle: round + ' · ' + result,
      href: '/history?season=' + year + '&round=' + i,
      terms: story + ' State tournament',
    })),
  )
  const chapters = data.stories.map((s) => ({
    title: s.title,
    subtitle: 'History · ' + s.year,
    href: '/history?season=' + s.year,
    terms: s.body,
  }))
  const pastPlayers = finalists.map(([number, name, line]) => ({
    title: name,
    subtitle: ['1984 state final', '#' + number, line].filter(Boolean).join(' · '),
    href: '/history?view=Players&q=' + encodeURIComponent(name),
  }))
  const leaders = seasons.map(({ season, body }) => ({
    title: season,
    subtitle: body,
    href: '/history?view=Players&q=' + encodeURIComponent(season),
    terms: String(Number(season.slice(0, 4)) + 1),
  }))
  const terms = query.split(' ')
  const hits: Hit[] = [
    ...people,
    ...fixtures,
    ...past,
    ...chapters,
    ...pastPlayers,
    ...leaders,
    { title: 'Schedule', subtitle: pretty(data.season), href: '/schedule', terms: 'calendar results scores' },
    { title: 'Roster', subtitle: 'Varsity', href: '/team', terms: 'team players' },
    {
      title: 'Highlights',
      subtitle: 'Girls basketball',
      href: '/highlights',
      terms: 'Hudl videos game recaps',
    },
    ...(data.highlights ?? []).map((h) => ({
      title: h.title,
      subtitle: h.team,
      href: '/highlights/' + h.id,
      terms: ['Hudl highlights video recap', h.opponent, h.gameDate, h.team].join(' '),
    })),
    ...coachingStaff(data).assistants.map(({ id, first, last }) => ({
      title: first + ' ' + last,
      subtitle: 'Assistant coach',
      href: '/team#' + id,
      terms: 'staff',
    })),
    ...(data.coach
      ? [{ title: data.coach, subtitle: 'Head coach', href: '/team#head-coach', terms: 'coach staff' }]
      : []),
    {
      title: 'Stats',
      subtitle: pretty(data.season),
      href: '/stats',
      terms: 'statistics averages totals shooting',
    },
    {
      title: 'Dr. Tiffany Todd Duncan',
      subtitle: 'Our Sponsor',
      href: '/sponsor',
      terms: 'Duncan Family Dentistry dental dentist south williamson women sports',
    },
    { title: 'Records', subtitle: 'History', href: '/history?view=Records', terms: 'champions' },
    {
      title: 'Privacy Policy',
      subtitle: 'Player photos and family requests',
      href: '/privacy',
      terms:
        'Logan Copley contact email children under 13 parents guardians COPPA correction remove photo picture removal opt out',
    },
    { title: 'Terms of Service', subtitle: 'Using this site', href: '/terms', terms: 'rules use copyright' },
  ]
  return hits
    .filter((hit) => {
      const words = normalize([hit.title, hit.subtitle, hit.terms].join(' '))
      return terms.every((term) => words.includes(term))
    })
    .sort((a, b) => {
      const score = (hit: Hit) =>
        hit.number === query || normalize(hit.title) === query
          ? 2
          : normalize(hit.title).includes(query)
            ? 1
            : 0
      return score(b) - score(a)
    })
}
