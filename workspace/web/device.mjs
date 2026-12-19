import { atlas, replay } from '../lesson.mjs'
import { memory } from '../memory.mjs'
import { validateArchive } from '../archive.mjs'

export function indexedStorage() {
  const db = new Promise((resolve, reject) => {
    const request = indexedDB.open('learn.workspace.v1', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('lessons')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  async function transaction(write, process) {
    const tx = (await db).transaction('lessons', write ? 'readwrite' : 'readonly')
    const table = tx.objectStore('lessons')
    return new Promise((resolve, reject) => {
      let result
      tx.oncomplete = () => resolve(result)
      tx.onabort = () => reject(tx.error || Error('Could not save. Check device storage.'))
      const query = table.getAll()
      query.onsuccess = () => {
        try {
          result = process(query.result, (rows) => table.put(rows, rows[0].id))
        } catch (err) {
          tx.abort()
          reject(err)
        }
      }
    })
  }
  return transaction
}

export function deviceStore(transaction) {
  function find(all, id, head) {
    const rows = all.find((rows) => rows[0].id === id)
    if (!rows) throw Error('Lesson unavailable')
    if (head !== undefined && rows.at(-1).id !== head) throw Error('Lesson changed. Reopen it to continue.')
    return rows
  }
  function save(rows, put) {
    const view = replay(rows)
    put(rows)
    return view
  }
  return {
    start(input) {
      const id = crypto.randomUUID()
      return transaction(true, (_, put) =>
        save([{ id, lesson: id, parent: null, at: Date.now(), data: { ...input, kind: 'start' } }], put),
      )
    },
    resume(lesson, head) {
      return transaction(false, (all) => replay(find(all, lesson, head)))
    },
    append(lesson, head, data) {
      return transaction(true, (all, put) => {
        if (!head) throw Error('Missing lesson head')
        const rows = find(all, lesson, head)
        return save(
          [
            ...rows,
            { id: crypto.randomUUID(), lesson, parent: head, at: Math.max(Date.now(), rows.at(-1).at), data },
          ],
          put,
        )
      })
    },
    list() {
      return transaction(false, (all) =>
        all
          .map((rows) => {
            const { lesson, goal, head, current, nodes, pending } = replay(rows)
            return {
              lesson,
              goal,
              head,
              current,
              concepts: nodes.map((n) => n.key),
              waiting: !!pending,
              updated: rows.at(-1).at,
            }
          })
          .sort((a, b) => b.updated - a.updated),
      )
    },
    recallFor(view, node) {
      const key = view.nodes.find((n) => n.id === node)?.key
      if (!key) throw Error('Select a step')
      return transaction(false, (all) => memory(all.map(replay), key))
    },
    map() {
      return transaction(false, (all) => atlas(all.map(replay)))
    },
    backup() {
      return transaction(false, (lessons) => ({ format: 'learn-lessons-v1', lessons }))
    },
    restore(data) {
      const lessons = validateArchive(data)
      return transaction(true, (all, put) => {
        const existing = new Map(all.map((rows) => [rows[0].id, rows]))
        let count = 0
        for (const rows of lessons) {
          const old = existing.get(rows[0].id)
          if (old) {
            if (JSON.stringify(old) !== JSON.stringify(rows))
              throw Error('A lesson differs on this device. Restore to an empty library to keep both copies.')
            continue
          }
          put(rows)
          count++
        }
        return count
      })
    },
  }
}
