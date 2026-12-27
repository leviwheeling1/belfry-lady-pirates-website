import pg from 'pg'

// Separate from any inherited DATABASE_URL. New endpoints require explicit enrollment.
const hosts = new Map([
  ['db-dev.example.invalid', 'development'],
  ['db-prod.example.invalid', 'production'],
])
export function connection(raw, direct = false) {
  const url = new URL(raw)
  const base = url.hostname.replace(/-pooler\./, '.')
  if (
    !hosts.has(base) ||
    url.pathname !== '/lady_pirates' ||
    url.protocol !== 'postgresql:' ||
    url.username !== 'lp_owner' ||
    (direct && base !== url.hostname)
  )
    throw new Error('Expected the dedicated Lady Pirates database and endpoint')
  const branch = hosts.get(base)
  url.search = '?sslmode=verify-full'
  return { branch, connectionString: url.href }
}
export function database(direct = false) {
  const raw = direct ? process.env.LADY_PIRATES_DIRECT_DB : process.env.LADY_PIRATES_DB
  if (!raw && !direct && !process.env.RENDER) return null
  if (!raw) throw new Error('Lady Pirates database URL missing')
  const config = connection(raw, direct)
  if (
    direct &&
    process.env.LADY_PIRATES_DB &&
    config.branch !== connection(process.env.LADY_PIRATES_DB).branch
  )
    throw new Error('Mismatched migration target')
  const pool = new pg.Pool({
    connectionString: config.connectionString,
    application_name: 'lady-pirates',
    max: direct ? 1 : 4,
    allowExitOnIdle: true,
    connectionTimeoutMillis: 9000,
    query_timeout: 12000,
  })
  pool.on('error', () => console.warn('Reconnect needed for Lady Pirates'))
  Object.assign(pool, { branch: config.branch })
  return pool
}
