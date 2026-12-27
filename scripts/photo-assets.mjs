// Bundle just the hash of each reviewed image in the Worker. The private mirror
// and local Express builds still contain the same public image files on disk.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import collection from '../src/lib/photo-set.json' with { type: 'json' }
import { photoOrder, teamPhoto } from '../src/lib/photos.mjs'

export async function* photoAssets() {
  const paths = new Set(['/images/belfry-team-phone.jpg', '/images/belfry-team-desktop.jpg'])
  for (const id of photoOrder) {
    assert.match(id, /^[a-z0-9-]+$/)
    const photo = teamPhoto(collection.season, id)
    if (photo.portrait) paths.add(photo.portrait)
    paths.add(photo.small)
    paths.add(photo.feature)
    paths.add(photo.wallpaper)
  }
  for (const path of paths) {
    const bytes = await readFile(new URL('../public' + path, import.meta.url))
    assert.ok(bytes.length > 0 && bytes.length <= 2500000, path)
    yield { path, bytes, digest: createHash('sha256').update(bytes).digest('hex') }
  }
}
