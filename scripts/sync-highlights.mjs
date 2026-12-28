import { database } from '../server/db.mjs'
import { syncHighlights } from '../server/highlights.mjs'

const db = database()
try {
  if (!db) throw Error()
  const result = await syncHighlights(db, { force: process.argv.includes('--now') })
  if (result.error) {
    console.error(result.error)
    process.exitCode = 1
  } else console.log(result.mode === 'waiting' ? 'No refresh due.' : 'Highlights updated: ' + result.changed)
} catch {
  console.error('Check the dedicated Lady Pirates database and highlight configuration.')
  process.exitCode = 1
} finally {
  await db?.end()
}
