import assert from 'node:assert/strict'
import { mkdir, readdir, readFile, writeFile, rm } from 'node:fs/promises'
import { archivePath, pastGames } from '../src/lib/results.mjs'
import { join, resolve, extname } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parse } from 'node-html-parser'
import { build } from 'vite'
import { photoAssets } from './photo-assets.mjs'
import { snapshot, published, emptyContent } from '../server/feed.mjs'

const root = resolve(import.meta.dirname, '..')
const out = join(root, '.local/sites/belfry-lady-pirates')
const meta = join(out, '.openai/hosting.json')
const manifest = JSON.parse(await readFile(meta, 'utf8'))
assert.ok(process.env.LP_SITES_PROJECT_ID, 'Set LP_SITES_PROJECT_ID')
assert.equal(manifest.project_id, process.env.LP_SITES_PROJECT_ID)
delete manifest.static
manifest.r2 = 'BUCKET'
const config = { root, mode: 'sites', envDir: false, logLevel: 'warn' }
const client = join(root, '.local/sites-client')
await build({ ...config, build: { outDir: client, emptyOutDir: true, copyPublicDir: false } })
const types = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
}
const assets = {}
for (const name of [
  'flag.svg',
  'grain.svg',
  'images/team-mark.svg',
  'images/team-grid.webp',
  'images/arena.webp',
  'images/ball.webp',
  'images/lineup-wide.webp',
  'images/lineup-compact.webp',
  'images/rafters.webp',
  'images/jersey.webp',
  'images/at-the-line.jpg',
  'images/bobby-varney.webp',
  'images/les-todd.webp',
  'images/sasha-spence.webp',
  'images/tiffany-duncan.webp',
  ...(await readdir(join(client, 'assets'))).map((f) => 'assets/' + f),
]) {
  const buf = await readFile(join(name.startsWith('assets/') ? client : 'public', name))
  const type = types[extname(name)]
  assert.ok(type)
  if (type === 'text/javascript')
    assert.doesNotMatch(buf.toString(), /\/api\/admin|LP_ADMIN_|postgresql:|LP_SYNC_KEY/)
  assets['/' + name] = [type, buf.toString('base64')]
}
for await (const { path, digest } of photoAssets()) assets[path] = [types[extname(path)], { digest }]
const template = await readFile(join(client, 'index.html'), 'utf8')
const fallback = published(snapshot, emptyContent)
const bundle = join(root, '.local/sites-server')
await build({
  ...config,
  ssr: { target: 'webworker', noExternal: true },
  resolve: { alias: { 'react-dom/server': 'react-dom/server.edge' } },
  plugins: [
    {
      name: 'belfry-public',
      resolveId(id) {
        if (id === 'virtual:belfry-public') return '\0' + id
      },
      load(id) {
        if (id === '\0virtual:belfry-public')
          return (
            'export const assets=' +
            JSON.stringify(assets) +
            ',template=' +
            JSON.stringify(template) +
            ',fallback=' +
            JSON.stringify(fallback)
          )
      },
    },
  ],
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    ssr: 'server/site-entry.mjs',
    outDir: bundle,
    emptyOutDir: true,
    copyPublicDir: false,
    minify: true,
    rolldownOptions: { output: { entryFileNames: 'index.js', codeSplitting: false } },
  },
})
const artifact = join(bundle, 'index.js')
const { default: worker } = await import(pathToFileURL(artifact))
const paths = new Set([
  '/',
  '/team',
  '/schedule',
  '/stats',
  '/history',
  '/sponsor',
  '/privacy',
  '/terms',
  '/highlights',
  ...fallback.highlights.map((h) => '/highlights/' + h.id),
  ...fallback.players.map((p) => '/player/' + p.id),
  archivePath,
  ...pastGames.map((g) => '/game/' + g.id),
  ...fallback.schedule.map((g) => '/game/' + g.id),
])
for (const path of paths) {
  const r = await worker.fetch(new Request('https://example.com' + path), {
    BUCKET: { get: async () => null },
  })
  assert.equal(r.status, 200, path)
  const html = await r.text()
  const doc = parse(html)
  assert.equal(doc.querySelectorAll('header.mast').length, 1, path)
  assert.equal(doc.querySelectorAll('.sponsor[href="https://duncanfamilydental.com"]').length, 2, path)
  assert.doesNotMatch(html, /season snapshot|<!--(app|data)-->|\/admin|LP_ADMIN_|postgresql:\/\//i, path)
  for (const el of doc.querySelectorAll('[src],[href]')) {
    const href = el.getAttribute('href') || el.getAttribute('src')
    if (!href?.startsWith('/')) continue
    const url = href.split(/[?#]/)[0]
    assert.ok(paths.has(url) || assets[url], path + ' links to missing ' + href)
  }
}
const code = await readFile(artifact, 'utf8')
assert.doesNotMatch(code, /postgresql:|LP_ADMIN_|from\s*["']node:/)
const dist = join(out, 'dist')
await rm(dist, { recursive: true, force: true })
await mkdir(join(dist, 'server'), { recursive: true })
await mkdir(join(dist, '.openai'), { recursive: true })
await writeFile(join(dist, 'server/index.js'), code)
for (const file of [meta, join(dist, '.openai/hosting.json')])
  await writeFile(file, JSON.stringify(manifest, null, 2) + '\n')
console.log('Verified Worker with %d fan pages and %d assets.', paths.size, Object.keys(assets).length)
