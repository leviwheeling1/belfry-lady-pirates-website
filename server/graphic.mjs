import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { openSync } from 'fontkit'
import sharp from 'sharp'
import { teamPhoto } from '../src/lib/photos.mjs'
import { isFinal } from './arbiter.mjs'

const font = (relative) => openSync(fileURLToPath(new URL('../node_modules/' + relative, import.meta.url)))
const display = font('@fontsource/anton/files/anton-latin-400-normal.woff2')
const jersey = font('@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2')
const white = '#f7f5ee',
  red = '#f21b31'
const art = (file, layout) =>
  readFileSync(new URL('../public/' + file + '.svg', import.meta.url), 'utf8').replace(
    '<svg ',
    '<svg ' + layout + ' ',
  )
// The public graphics use the same court as the homepage.
const arena = await sharp(fileURLToPath(new URL('../public/images/arena.webp', import.meta.url)))
  .jpeg({ quality: 93 })
  .toBuffer()
const top =
  '<image x="-420" width="1584" height="660" xlink:href="data:image/jpeg;base64,' +
  arena.toString('base64') +
  '"/>' +
  '<rect width="1080" height="660" fill="url(#sky)"/>' +
  art('images/team-mark', 'x="189" y="128" width="702" height="502"')
// Typeset as paths. No host fonts, external URLs or interpolated markup.
function typeface(label, x, y, size, maxWidth, color = white, tracking = 0, face = display, align = 'left') {
  const run = face.layout(String(label).toUpperCase())
  let offset = 0
  const paths = run.glyphs.map((g, i) => {
    const path = '<path transform="translate(' + offset + ' 0)" d="' + g.path.toSVG() + '"/>'
    offset += run.positions[i].xAdvance + face.unitsPerEm * tracking
    return path
  })
  const factor = Math.min(size / face.unitsPerEm, maxWidth / offset)
  // Keep longer names vertically centered when making the lettering smaller.
  const baseline = y - ((size / face.unitsPerEm - factor) * face.capHeight) / 2
  const shift = align === 'right' ? 1 : align === 'center' ? 0.5 : 0
  return (
    '<g fill="' +
    color +
    '" transform="translate(' +
    (x - shift * factor * offset) +
    ' ' +
    baseline +
    ') scale(' +
    factor +
    ' ' +
    -factor +
    ')">' +
    paths.join('') +
    '</g>'
  )
}
function rule(y, color = '#444') {
  return '<path stroke="' + color + '" stroke-width="2" d="M54 ' + y + 'H1026"/>'
}
const canvas =
  '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1080" height="1350" viewBox="0 0 1080 1350">'
const footer =
  rule(1243) +
  typeface('Powered by Dr. Tiffany Todd Duncan', 54, 1310, 35, 750, white, 0.048, jersey) +
  typeface('Belfry, KY', 1026, 1310, 35, 219, white, 0.048, jersey, 'right') +
  '</svg>'
const png = (svg) => sharp(Buffer.from(svg)).png({ compressionLevel: 8 }).toBuffer()
export async function graphic(g) {
  if (!isFinal(g)) throw Error('A confirmed result is required.')
  const [home, other] = g.status.substring(2).split('-')
  const date = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'America/New_York',
  }).format(new Date(g.date + 'T16:00:00Z'))
  const name = g.opponent.replace(/ High School$/i, '')
  const svg =
    canvas +
    '<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#0c0c0d" stop-opacity=".88"/><stop offset=".6" stop-color="#0c0c0d" stop-opacity=".2"/><stop offset="1" stop-color="#0c0c0d" stop-opacity=".66"/></linearGradient></defs>' +
    '<rect width="1080" height="1350" fill="#101011"/>' +
    top +
    art('flag', 'x="46" y="22" width="96" height="84"') +
    typeface('Girls basketball', 165, 79, 34, 570, white, 0.11, jersey) +
    typeface(date, 1026, 79, 34, 366, white, 0.095, jersey, 'right') +
    '<path fill="#d3112b" d="M0 660H1080V747H0Z"/>' +
    typeface('Final', 54, 720, 45, 222, white, 0.105, jersey) +
    typeface(g.site === 'vs' ? 'Home' : 'Away', 1026, 720, 40, 330, white, 0.09, jersey, 'right') +
    typeface('Belfry', 54, 931, 132, 690, white, -0.018) +
    typeface(home, 1026, 953, 187, 275, +home > +other ? red : white, 0, display, 'right') +
    rule(1004) +
    typeface(name, 54, 1161, 115, 670, white, -0.012) +
    typeface(other, 1026, 1191, 187, 275, white, 0, display, 'right') +
    footer
  return png(svg)
}

// Render the blank jersey just once. Names, numbers and averages always come from
// the same published roster as the profile. Never draw an unreported stat as zero.
let uniform
export async function drawUniform(player, last) {
  uniform ??= sharp(fileURLToPath(new URL('../public/images/jersey.webp', import.meta.url)))
    .resize(780)
    .png()
    .toBuffer()
  const kit = (await uniform).toString('base64')
  const num =
    player.NUMBER == null
      ? ''
      : typeface(player.NUMBER, 724, 637, 376, 438, '#c11126', 0.023, display, 'center')
  return (
    '<image x="334" y="14" width="780" height="975" xlink:href="data:image/png;base64,' +
    kit +
    '"/>' +
    typeface(last, 724, 235, 86, 470, '#151418', 0.05, jersey, 'center') +
    '<g stroke-linejoin="round"><g stroke="#141214" stroke-width="82">' +
    num +
    '</g><g stroke="#fff" stroke-width="40">' +
    num +
    '</g></g>'
  )
}

async function drawPortrait(player, season, last, upload) {
  const art = teamPhoto(season, player.id)
  if (!upload && (!art?.portrait || player.photo)) return drawUniform(player, last)
  // Only reviewed local paths or already validated editor bytes reach the renderer.
  const input = upload || fileURLToPath(new URL('../public' + art.portrait, import.meta.url))
  const image = (await sharp(input).png().toBuffer()).toString('base64')
  return (
    '<image x="408" y="0" width="680" height="875" preserveAspectRatio="xMidYMin meet" xlink:href="data:image/png;base64,' +
    image +
    '"/>'
  )
}

export async function playerGraphic(player, season, upload) {
  const words = player.PLAYER.trim().split(/\s+/)
  const last = words.pop()
  const portrait = await drawPortrait(player, season, last, upload)
  const stats = [
    ['GP', 'Games'],
    ['PPG', 'Points / game'],
    ['RPG', 'Rebounds / game'],
    ['APG', 'Assists / game'],
  ]
  const svg =
    canvas +
    '<defs><linearGradient id="edge"><stop stop-color="#0c0c0d" stop-opacity=".86"/><stop offset="1" stop-color="#0c0c0d" stop-opacity="0"/></linearGradient></defs>' +
    '<rect width="1080" height="1350" fill="#101011"/>' +
    '<image x="-702" width="1920" height="800" xlink:href="data:image/jpeg;base64,' +
    arena.toString('base64') +
    '"/>' +
    '<rect width="1080" height="800" fill="url(#edge)"/>' +
    typeface(season, 50, 85, 45, 192, white, 0.085, jersey) +
    (player.NUMBER == null
      ? ''
      : typeface('#' + player.NUMBER, 350, 85, 45, 93, white, 0.04, jersey, 'right')) +
    '<path d="M53 112H352" stroke="#EC1831" stroke-width="5"/>' +
    portrait +
    art('images/team-mark', 'x="37" y="168" width="408" height="292"') +
    '<rect y="798" width="1080" height="210" fill="#101011"/>' +
    '<g transform="matrix(1 -.069 -.09 1 0 0)">' +
    '<path d="M0 611H558L527 741H0Z" fill="#d20f29"/>' +
    typeface(words.join(' ') || 'Varsity', 117, 709, 102, 382, white, 0.028, jersey) +
    '<rect y="739" width="1230" height="261" fill="#f6f4eb"/>' +
    typeface(last, 130, 957, 204, 812, '#111112', -0.018) +
    '<path d="M1040 739H1085L1020 1000H975ZM1111 739H1260V1000H1046Z" fill="#cf1228"/>' +
    '</g>' +
    stats
      .map(([key, label], i) => {
        const x = 150 + 260 * i
        return (
          (i ? '<path stroke="#474748" stroke-width="2" d="M' + (x - 130) + ' 1059V1187"/>' : '') +
          typeface(player[key] ?? '–', x, 1137, 107, 201, white, 0, display, 'center') +
          typeface(label, x, 1191, 29, 220, '#d7d5cf', 0.065, jersey, 'center')
        )
      })
      .join('') +
    footer
  return png(svg)
}
