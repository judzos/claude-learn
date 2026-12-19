import { replay } from './lesson.mjs'

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/

// Validate the complete archive before touching storage. One unambiguous
// history per lesson. The original event IDs preserve probe and source links.
export function validateArchive(data) {
  if (data?.format !== 'learn-lessons-v1' || !Array.isArray(data.lessons))
    throw Error('Choose a Learn lesson backup.')
  const seen = new Set()
  for (const rows of data.lessons) {
    if (!Array.isArray(rows) || !rows.length) throw Error('Empty lesson')
    let parent = null
    for (const row of rows) {
      if (
        typeof row.id !== 'string' ||
        !uuid.test(row.id) ||
        row.lesson !== rows[0].id ||
        row.parent !== parent ||
        !Number.isSafeInteger(row.at) ||
        seen.has(row.id)
      )
        throw Error('Invalid or duplicate lesson event')
      seen.add(row.id)
      parent = row.id
    }
    replay(rows)
  }
  return data.lessons
}
