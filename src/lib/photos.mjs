import collection from './photo-set.json' with { type: 'json' }
import photos from './site-photos.json' with { type: 'json' }

// Only browser URLs get versions. The image exporter and card renderer use raw file paths.
export function photoSrc(path) {
  if (!path || !Object.hasOwn(photos, path)) return path
  const digest = photos[path]
  return path + '?v=' + digest.slice(0, 12)
}

export const gameCredit = 'Makaylin Meade Photography'
export const studioCredit = 'Ray Justice Photography'
export const photoSeason = collection.season
export const assistantPortraits = [
  { id: 'les-todd', first: 'Les', last: 'Todd', width: 595, height: 525 },
  { id: 'sasha-spence', first: 'Sasha', last: 'Spence', width: 476, height: 420 },
]

// Only show the reviewed staff portraits with their roster.
export function coachingStaff({ season, coach }) {
  const showCoach = coach.trim().toLowerCase() === 'bobby varney'
  return { showCoach, assistants: showCoach && season === photoSeason ? assistantPortraits : [] }
}

// The scraper may reorder players or update uniform numbers. Only a match in
// this season's reviewed set may supply a team photo.
const shots = new Map(Object.entries(collection.players))
export function teamPhoto(season, id) {
  const shot = season === photoSeason && shots.get(id)
  if (!shot) return null
  const path = '/images/players/' + id
  // A separately supplied headshot replaces the action shot in the carousel
  // without attributing the new photo to the studio photographer.
  const submitted = collection.submittedPortraits.includes(id)
  const portrait = shot.studio || submitted ? path + '.webp' : null
  const game = submitted ? undefined : shot.game
  const feature = game ? path + '-game.webp' : portrait
  return {
    portrait,
    wallpaper: path + '-phone.jpg',
    small: portrait ? path + '-sm.webp' : feature,
    feature,
    studio: Boolean(shot.studio),
    game,
  }
}
export const photoOrder = Array.from(shots.keys())
