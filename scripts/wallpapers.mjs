// Rasterize the vector lettering once. Pillow composes the photographs.
import { spawnSync } from 'node:child_process'
import { openSync } from 'fontkit'
import sharp from 'sharp'
import { fileURLToPath } from 'node:url'
import { photoOrder } from '../src/lib/photos.mjs'

const local = (path) => fileURLToPath(new URL(path, import.meta.url))
const display = openSync(local('../node_modules/@fontsource/anton/files/anton-latin-400-normal.woff2'))
function namePlate(id) {
  const run = display.layout(id.split('-').at(-1).toUpperCase())
  let start = 0
  const letters = run.glyphs.map((g, i) => {
    const path = '<path transform="translate(' + start + ' 0)" d="' + g.path.toSVG() + '"/>'
    start += run.positions[i].xAdvance + display.unitsPerEm * 0.012
    return path
  })
  const sx = Math.min(1120 / start, 350 / display.capHeight)
  return Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1290" height="540">' +
      '<g fill="#fbf7eb" transform="translate(645 445) rotate(-5) skewX(-11) scale(' +
      sx +
      ' ' +
      -374 / display.capHeight +
      ') translate(' +
      -start / 2 +
      ' 0)">' +
      letters.join('') +
      '</g></svg>',
  )
}
const raster = async (img) => (await img.png().toBuffer()).toString('base64')
const lettering = { mark: await raster(sharp(local('../public/images/team-mark.svg'), { density: 144 })) }
for (const id of photoOrder) lettering[id] = await raster(sharp(namePlate(id)))
const proc = spawnSync(process.env.PYTHON || 'python3', ['scripts/wallpapers.py'], {
  cwd: new URL('..', import.meta.url),
  input: JSON.stringify(lettering),
  stdio: ['pipe', 'inherit', 'inherit'],
})
if (proc.error) throw proc.error
if (proc.status !== 0) throw new Error('Could not export the wallpapers')
