// Render has the team's database credentials during build. Copy reviewed exports
// into the static bundle once, so page views and card rendering need no photo queries.
import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { database } from '../server/db.mjs'
import photos from '../src/lib/site-photos.json' with { type: 'json' }

if (process.env.RENDER) {
  const db = database()
  try {
    await mkdir('public/images/players', { recursive: true })
    const files = Object.entries(photos)
    for (let index = 0; index < files.length; index += 5) {
      const batch = files.slice(index, index + 5)
      // The first 128 bits of each file digest are its media UUID.
      const ids = batch.map(([, digest]) => digest.slice(0, 32))
      const { rows } = await db.query('SELECT image FROM lp_media WHERE id = ANY($1::uuid[])', [ids])
      const images = new Map(
        rows.map(({ image }) => [createHash('sha256').update(image).digest('hex'), image]),
      )
      for (const [path, digest] of batch) {
        const bytes = images.get(digest)
        if (!/^\/images\/(players\/)?[a-z0-9-]+\.(jpg|webp)$/.test(path) || !bytes)
          throw new Error('Missing or invalid Belfry website photo: ' + path)
        await writeFile('public' + path, bytes)
      }
    }
    console.log('Verified ' + files.length + ' Belfry website photos and wallpapers.')
  } finally {
    await db.end()
  }
}
