// Generate local jersey artwork from the bundled season. Never fetch or overwrite photographs.
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import { drawUniform } from '../server/graphic.mjs'
import { published, snapshot, emptyContent } from '../server/feed.mjs'
import { assistantPortraits, teamPhoto, photoOrder } from '../src/lib/photos.mjs'
import collection from '../src/lib/photo-set.json' with { type: 'json' }

// Production artwork is verified and installed before Vite builds the site.
if (process.env.RENDER) process.exit(0)

const root = 'public/images/'
await mkdir(root + 'players', { recursive: true })
async function save(path, render) {
  if (existsSync(path)) return
  const image = await render()
  const bytes = await (
    path.endsWith('.webp') ? image.webp({ quality: 89 }) : image.jpeg({ quality: 88 })
  ).toBuffer()
  await writeFile(path, bytes, { flag: 'wx' })
}

const arena = root + 'arena.webp'
const mark = root + 'team-mark.svg'
const emblem = (file, width) => sharp(file, { density: 600 }).resize(width).png().toBuffer()
function poster(width, height, input) {
  return sharp(arena)
    .resize(width, height)
    .modulate({ brightness: 0.64 })
    .removeAlpha()
    .composite([{ input }])
}
await save(root + 'belfry-team-desktop.jpg', async () => poster(2560, 1440, await emblem(mark, 1320)))
await save(root + 'belfry-team-phone.jpg', async () => poster(1290, 2796, await emblem(mark, 1100)))
await save(root + 'team-grid.webp', async () => poster(640, 800, await emblem(mark, 535)).flatten())
await save(root + 'bobby-varney.webp', async () =>
  poster(768, 1152, await emblem('public/flag.svg', 420)).flatten(),
)
for (const { id, width, height } of assistantPortraits) {
  await save(root + id + '.webp', async () =>
    sharp(await emblem('public/flag.svg', Math.round(width * 0.65))).resize(width, height, {
      fit: 'contain',
      background: '#0000',
    }),
  )
}
await save(root + 'at-the-line.jpg', () =>
  sharp(root + 'ball.webp')
    .resize(2048, 1293)
    .removeAlpha(),
)

const data = published(snapshot, emptyContent)
const jerseys = new Map()
for (const id of photoOrder) {
  const files = teamPhoto(data.season, id)
  const player = data.players.find((p) => p.id === id) ?? { NUMBER: id === 'kylie-rogers' ? '1' : null }
  const jersey = await drawUniform(player, id.split('-').at(-1))
  const art = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="960" height="1200" viewBox="334 14 780 975">' +
      jersey +
      '</svg>',
  )
  jerseys.set(id, art)
  if (files.portrait) {
    await save('public' + files.portrait, () => sharp(art))
    await save('public' + files.small, () => sharp(art).resize(480, 600))
  }
  if (files.game) await save('public' + files.feature, () => sharp(art).resize(800, 1000))
  await save('public' + files.wallpaper, async () => poster(1290, 2796, await sharp(art).png().toBuffer()))
}

// Local clones use the same lineup order as the team photos without needing the media store.
async function lineup(width, height, compact) {
  const players = collection.teamLineup
  const step = width / (compact ? players.length + 1 : players.length)
  const size = Math.floor(step * (compact ? 1.9 : 1))
  const layers = []
  for (const [i, id] of players.entries()) {
    const input = await sharp(jerseys.get(id)).resize(size).png().toBuffer()
    const left = Math.round((i + (compact ? 1 : 0.5)) * step - size / 2)
    const top = compact && i % 2 === 0 ? 50 : height - Math.round(size * 1.25)
    layers.push({ input, left, top })
  }
  return sharp({ create: { width, height, channels: 4, background: '#0000' } }).composite(
    layers.sort((a, b) => a.top - b.top),
  )
}
await save(root + 'lineup-wide.webp', () => lineup(2688, 690, false))
await save(root + 'lineup-compact.webp', () => lineup(1536, 720, true))
