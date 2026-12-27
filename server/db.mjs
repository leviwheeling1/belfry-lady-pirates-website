import { createHash } from 'node:crypto'
import pg from 'pg'

// Pin the exact production pool hostname without including it or any credentials in the public repo.
// Independent deployments must enroll their own hosts. Never trust an inherited DATABASE_URL.
const fingerprint = (host) => createHash('sha256').update(host).digest('hex')
const endpoints = new Map([
  [fingerprint('db-dev.example.invalid'), 'development'],
  [fingerprint('db-dev-pooler.example.invalid'), 'development'],
  ['8a34eb82fe2fa7b2413457fd6da2b8a4d6cc9db03293c39fa8176c074a984586', 'production'],
])

export function connection(raw, direct = false) {
  // URL parsing exceptions include the raw input, which can contain a database password.
  if (!URL.canParse(raw)) throw new Error('Lady Pirates database URL is malformed')
  const url = new URL(raw)
  if (url.protocol !== 'postgresql:' || (url.port && url.port !== '5432') || url.hash)
    throw new Error('Lady Pirates database requires a PostgreSQL URL on the default port')
  if (url.pathname !== '/lady_pirates' || url.username !== 'lp_owner')
    throw new Error('Lady Pirates database name or role is incorrect')
  const branch = endpoints.get(fingerprint(url.hostname))
  if (!branch) throw new Error('Lady Pirates database endpoint is not registered. Check LADY_PIRATES_DB.')
  if (direct && url.hostname.split('.')[0].endsWith('-pooler'))
    throw new Error('Lady Pirates database migrations require a direct connection')
  url.search = '?sslmode=verify-full'
  return { branch, connectionString: url.href }
}
export function database(direct = false) {
  const raw = direct ? process.env.LADY_PIRATES_DIRECT_DB : process.env.LADY_PIRATES_DB
  if (!raw && !direct && !process.env.RENDER) return null
  if (!raw) throw new Error('Lady Pirates database URL missing')
  const config = connection(raw, direct)
  if (process.env.RENDER && config.branch !== 'production')
    throw new Error('Lady Pirates database on Render requires the production pool')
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
