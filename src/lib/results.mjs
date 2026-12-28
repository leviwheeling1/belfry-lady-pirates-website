import scores from './results-2025.json' with { type: 'json' }

// Kentucky Hoops Source open results, event kygbk25, Belfry team 53042.
// Keep the archive out of the active roster, calendar, record and season statistics.
export const pastSeason = '2025-26'
export const archivePath = '/schedule/' + pastSeason
/** @type {import('./season').Game[]} */
export const pastGames = scores.map(([id, date, site, opponent, status, venue]) => ({
  id: 'kh-' + id,
  date,
  site,
  opponent,
  status,
  time: null,
  venue,
  neutral: Boolean(venue),
  gameUrl: 'https://kentuckyhoopssource.com/game/' + id + '/',
}))
/** @param {import('./season').Game[]} current */
export const allGames = (current) => [...pastGames, ...current]
export const pastRecord =
  pastGames.filter((g) => g.status.startsWith('W')).length +
  '-' +
  pastGames.filter((g) => g.status.startsWith('L')).length
