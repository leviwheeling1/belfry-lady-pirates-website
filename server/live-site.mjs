// The scheduled job can add immutable image files and switch the public feed.
// Only the last completed release is visible, even if an upload is interrupted.
const hex = /^[a-f0-9]{64}$/
const pathOf = /^\/(?:cards\/[a-z0-9-]+\.png|results\/(?:kh-|bb-)?\d+\.png|media\/[a-f0-9-]{36}\.webp)$/
const liveKey = 'season/2026-27.json'
const response = (body, status = 200, type = 'text/plain;charset=utf-8', cache = 'no-store') =>
  new Response(body, {
    status,
    headers: {
      'content-type': type,
      'cache-control': cache,
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'strict-origin-when-cross-origin',
    },
  })
async function digest(bytes) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
}
async function authorized(req, secret) {
  if (!secret || secret.length < 40) return false
  const input = req.headers.get('x-lp-sync') ?? ''
  const enc = new TextEncoder()
  if (input.length !== secret.length) return false
  const a = await digest(enc.encode(input)),
    b = await digest(enc.encode(secret))
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}
const current = async (bucket) => (await bucket.get(liveKey))?.json()
async function sync(req, env, path) {
  if (!(await authorized(req, env.LP_SYNC_KEY))) return response('Forbidden', 403)
  const bucket = env.BUCKET
  if (path === '/sync/current' && req.method === 'GET') {
    const state = await current(bucket)
    return Response.json(
      { files: state?.files ?? {}, updated: state?.updated },
      { headers: { 'cache-control': 'no-store' } },
    )
  }
  if (req.method !== 'POST') return response('Method not allowed', 405)
  const length = Number(req.headers.get('content-length'))
  if (!(length > 0 && length <= 2500000)) return response('Invalid length', 413)
  const hash = path.slice('/sync/file/'.length)
  if (path.startsWith('/sync/file/') && hex.test(hash)) {
    const bytes = await req.arrayBuffer()
    if ((await digest(bytes)) !== hash) return response('Invalid file', 400)
    await bucket.put('files/' + hash, bytes)
    return response('Saved')
  }
  if (path !== '/sync/current' || length > 500000) return response('Invalid upload', 400)
  const { data, files, updated } = await req.json()
  if (
    data.school !== 'Belfry High School' ||
    data.season !== '2026-27' ||
    data.players?.length < 5 ||
    !data.schedule?.length ||
    !Number.isSafeInteger(updated) ||
    updated > Date.now() + 300000
  )
    return response('Invalid season', 400)
  const expected = new Set([
    ...data.players.map((p) => '/cards/' + p.id + '.png'),
    ...data.schedule.filter((g) => /^[WL] \d+-\d+$/.test(g.status)).map((g) => '/results/' + g.id + '.png'),
    ...[...data.players, ...data.stories].map((p) => p.photo).filter(Boolean),
  ])
  if (
    Object.keys(files).length !== expected.size ||
    [...expected].some((k) => !pathOf.test(k) || !hex.test(files[k]))
  )
    return response('Incomplete files', 400)
  const old = await bucket.get(liveKey)
  const prev = await old?.json()
  if (prev && prev.updated >= updated) return response('Superseded', 409)
  for (const file of expected) {
    if (prev?.files[file] !== files[file] && !(await bucket.head('files/' + files[file])))
      return response('Missing image', 409)
  }
  const ok = await bucket.put(liveKey, JSON.stringify({ data, files, updated }), {
    onlyIf: old ? { etagMatches: old.etag } : { etagDoesNotMatch: '*' },
  })
  return ok ? response('Updated') : response('Conflict', 409)
}
function decode(b64) {
  const raw = atob(b64),
    bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}
export function site({ assets, template, render, pageHtml, fallback }) {
  let last
  return {
    async fetch(req, env) {
      const path = new URL(req.url).pathname.replace(/\/+$/, '') || '/'
      if (path.startsWith('/sync/')) return sync(req, env, path)
      if (req.method !== 'GET' && req.method !== 'HEAD') return response('Method not allowed', 405)
      const asset = assets[path]
      if (asset && Object.hasOwn(assets, path)) {
        const [type, source] = asset
        if (typeof source !== 'string') {
          const key = 'files/' + source.digest
          const tag = '"' + source.digest + '"'
          const cache = 'public,max-age=86400'
          if (req.headers.get('if-none-match') === tag)
            return new Response(null, { status: 304, headers: { etag: tag, 'cache-control': cache } })
          const head = req.method === 'HEAD'
          const file = head ? await env.BUCKET.head(key) : await env.BUCKET.get(key)
          if (!file) return response('Image unavailable', 503)
          const result = response(head ? null : file.body, 200, type, cache)
          result.headers.set('etag', tag)
          return result
        }
        return response(
          req.method === 'HEAD' ? null : decode(source),
          200,
          type,
          path.startsWith('/assets/') ? 'public,max-age=31536000,immutable' : 'public,max-age=86400',
        )
      }
      const image = pathOf.test(path)
      if (
        !image &&
        !/^\/(?:api\/belfry|team|stats|schedule(?:\/2025-26)?|history|sponsor|privacy|terms|highlights(?:\/[a-f0-9]{24})?|player\/[a-z0-9-]+|game\/(?:kh-|bb-)?\d+)?$/.test(
          path,
        )
      )
        return response('Not found', 404)
      try {
        const feed = await current(env.BUCKET)
        if (feed && (!last || feed.updated >= last.updated)) last = feed
      } catch {
        if (!last && path === '/api/belfry') return response('Temporarily unavailable', 503)
      }
      const data = last?.data ?? fallback
      if (image) {
        const file = last?.files[path]
        if (!file) return response('Not found', 404)
        const blob = await env.BUCKET.get('files/' + file)
        if (!blob) return response('Image unavailable', 503)
        return response(
          blob.body,
          200,
          path.endsWith('.png') ? 'image/png' : 'image/webp',
          'public,max-age=60',
        )
      }
      if (path === '/api/belfry') return Response.json(data, { headers: { 'cache-control': 'no-store' } })
      const state = { data, path, now: Date.now() }
      const page = render(state)
      const html = response(pageHtml(template, state, page), page.status, 'text/html;charset=utf-8')
      html.headers.set('content-security-policy', 'frame-src https://www.hudl.com/embed/video/2/162927/')
      return html
    },
  }
}
