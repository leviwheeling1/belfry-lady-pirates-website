import { emptyContent } from '../server/feed.mjs'
import { readFile } from 'node:fs/promises'
import { database } from '../server/db.mjs'
import { installHighlights } from '../server/highlights.mjs'
import saved from '../server/data/varsity-2026.json' with { type: 'json' }
const db = database(true)
const client = await db.connect()
try {
  await client.query('BEGIN')
  const { rows } = await client.query('select current_database() as db, current_user as owner')
  if (rows[0].db !== 'lady_pirates' || rows[0].owner !== 'lp_owner') throw Error('Wrong database')
  await client.query(await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8'))
  await installHighlights(client)
  await client.query(
    "INSERT INTO lp_feed(season,payload,next_at) VALUES($1,$2,$3::timestamptz + interval '24 hours') ON CONFLICT DO NOTHING",
    [saved.season, { ...saved, mode: 'snapshot', fromSnapshot: true }, saved.checkedAt],
  )
  await client.query('INSERT INTO lp_content(season) VALUES($1) ON CONFLICT DO NOTHING', [saved.season])
  await client.query(
    "UPDATE lp_content SET content=$2 WHERE season=$1 AND revision=0 AND content->'stories'='[]'::jsonb",
    [saved.season, emptyContent],
  )
  await client.query('COMMIT')
  console.log('Lady Pirates schema ready on', db.branch)
} catch (e) {
  await client.query('ROLLBACK')
  throw e
} finally {
  client.release()
  await db.end()
}
