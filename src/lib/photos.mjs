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

// The scraper may reorder players or update uniform numbers. Only a match in
// this season's reviewed set may supply a team photo.
const shots = new Map(Object.entries(collection.players))
export function teamPhoto(season, id) {
  const shot = season === collection.season && shots.get(id)
  if (!shot) return null
  const path = '/images/players/' + id
  // Action shots belong in the rotation and wallpapers. Without a studio
  // portrait, the roster and stat card use the player's lettered jersey.
  const portrait = shot.studio ? path + '.webp' : null
  const feature = shot.game ? path + '-game.webp' : portrait
  return {
    portrait,
    wallpaper: path + '-phone.jpg',
    small: shot.studio ? path + '-sm.webp' : feature,
    feature,
    studio: Boolean(shot.studio),
    game: shot.game,
  }
}
export const photoOrder = Array.from(shots.keys())
