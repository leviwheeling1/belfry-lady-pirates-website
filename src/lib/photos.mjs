import collection from './photo-set.json' with { type: 'json' }

export const gameCredit = 'Live site · Makaylin Meade Photography'
export const studioCredit = 'Live site · Ray Justice Photography'

// The scraper may reorder players or update uniform numbers. Only a match in
// this season's reviewed set may supply a team photo.
const shots = new Map(Object.entries(collection.players))
export function teamPhoto(season, id) {
  const shot = season === collection.season && shots.get(id)
  if (!shot) return null
  const path = '/images/players/' + id
  const portrait = shot.studio ? path + '.webp' : path + '-game.webp'
  return {
    portrait,
    wallpaper: path + '-phone.jpg',
    small: shot.studio ? path + '-sm.webp' : portrait,
    feature: shot.game ? path + '-game.webp' : portrait,
    studio: Boolean(shot.studio),
    game: shot.game,
  }
}
export const photoOrder = Array.from(shots.keys())
