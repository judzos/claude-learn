import { randomUUID } from 'node:crypto'
import { link, lstat, mkdir, open, readFile, readdir, unlink } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { atlas, replay } from './lesson.mjs'
import { memory } from './memory.mjs'
import { validateArchive } from './archive.mjs'

const folders = ['lessons', 'library', 'practice', 'notes', 'guides', 'assets', 'graph']
const version = 1

function uuid(value) {
  if (typeof value !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value))
    throw new Error('Expected a workspace, lesson or event UUID')
  return value
}

async function directory(path) {
  if (!(await lstat(path)).isDirectory()) throw new Error('Expected a directory: ' + path)
  return path
}

async function read(path) {
  if (!(await lstat(path)).isFile()) throw new Error('Expected a regular file: ' + path)
  return JSON.parse(await readFile(path, 'utf8'))
}

// Publish complete files only. link fails rather than overwriting a concurrent
// save. A crash can leave a temporary file, which is never treated as an event.
async function publish(dir, name, record) {
  const temp = join(dir, '.' + randomUUID() + '.tmp')
  const handle = await open(temp, 'wx', 0o600)
  try {
    try {
      await handle.writeFile(JSON.stringify(record, null, 2) + '\n')
      await handle.sync()
    } finally {
      await handle.close()
    }
    await link(temp, join(dir, name))
  } finally {
    await unlink(temp)
  }
}

export async function createWorkspace(folder) {
  const root = resolve(folder)
  await mkdir(root, { recursive: true, mode: 0o700 })
  await directory(root)
  if ((await readdir(root)).length)
    throw new Error('Choose an empty folder. Use open for an existing workspace.')
  for (const dir of folders) await mkdir(join(root, dir), { mode: 0o700 })
  await publish(root, 'workspace.json', { version, id: randomUUID() })
  return openWorkspace(root)
}

export async function openWorkspace(folder) {
  const root = await directory(resolve(folder))
  const meta = await read(join(root, 'workspace.json'))
  if (meta.version !== version) throw new Error('Unsupported workspace version')
  const workspace = uuid(meta.id)
  // Git does not preserve empty directories. Recreate them after a clone.
  for (const folder of folders) {
    await mkdir(join(root, folder), { mode: 0o700, recursive: true })
    await directory(join(root, folder))
  }
  const lessons = join(root, 'lessons')

  async function load(lesson) {
    const dir = await directory(join(lessons, uuid(lesson)))
    const records = new Map()
    for (const name of await readdir(dir)) {
      if (name.startsWith('.') && name.endsWith('.tmp')) continue
      if (name === '.DS_Store') continue
      const record = await read(join(dir, name))
      if (
        record.workspace !== workspace ||
        record.lesson !== lesson ||
        name !== uuid(record.id) + '.json' ||
        !Number.isSafeInteger(record.at) ||
        !record.data ||
        (record.id === lesson ? record.parent !== null : !record.parent)
      )
        throw new Error('Invalid event: ' + name)
      records.set(record.id, record)
    }
    const heads = new Set(records.keys())
    for (const r of records.values()) {
      if (r.parent === null) continue
      if (!records.has(r.parent)) throw new Error('Missing event ' + r.parent)
      heads.delete(r.parent)
    }
    if (!records.has(lesson)) throw new Error('Missing lesson start: ' + lesson)
    const paths = new Map()
    const reached = new Set()
    for (const head of heads) {
      const path = []
      for (let id = head; id; id = records.get(id).parent) {
        if (path.length >= records.size) throw new Error('Cyclic event history')
        reached.add(id)
        path.push(records.get(id))
      }
      paths.set(head, path.reverse())
    }
    if (reached.size !== records.size) throw new Error('Disconnected event history')
    return { dir, paths }
  }

  function select(paths, head) {
    if (head === undefined && paths.size !== 1)
      throw new Error('Divergent copies. Choose an explicit head: ' + [...paths.keys()].join(', '))
    const path = paths.get(head ?? paths.keys().next().value)
    if (!path) throw new Error('Stale lesson head. Reopen the lesson.')
    return path
  }

  async function start({ goal, plan, concepts }) {
    const id = randomUUID()
    const event = {
      workspace,
      lesson: id,
      id,
      parent: null,
      at: Date.now(),
      data: { kind: 'start', goal, plan, concepts },
    }
    const view = replay([event])
    const dir = join(lessons, id)
    await mkdir(dir, { mode: 0o700 })
    await publish(dir, id + '.json', event)
    return view
  }

  async function append(lesson, head, data) {
    // One local writer per parent. Separate offline copies can still diverge.
    const dir = await directory(join(lessons, uuid(lesson)))
    const lock = join(dir, '.' + uuid(head) + '.tmp')
    const handle = await open(lock, 'wx', 0o600)
    try {
      await handle.close()
      const { paths } = await load(lesson)
      const path = select(paths, head)
      const id = randomUUID()
      const record = { workspace, lesson, id, parent: head, at: Math.max(Date.now(), path.at(-1).at), data }
      const view = replay([...path, record])
      await publish(dir, id + '.json', record)
      return view
    } finally {
      await unlink(lock)
    }
  }

  async function resume(lesson, head) {
    const { paths } = await load(lesson)
    return replay(select(paths, head))
  }

  async function list() {
    const result = []
    for (const id of (await readdir(lessons)).sort()) {
      if (id === '.DS_Store') continue
      const { paths } = await load(id)
      for (const path of paths.values()) {
        const { lesson, goal, head, current, pending, nodes } = replay(path)
        result.push({
          lesson,
          goal,
          head,
          current,
          concepts: nodes.map((n) => n.key),
          waiting: !!pending,
          conflict: paths.size > 1,
          updated: path.at(-1).at,
        })
      }
    }
    return result.sort((a, b) => b.updated - a.updated)
  }

  async function map(now) {
    const views = []
    for (const id of (await readdir(lessons)).sort()) {
      if (id !== '.DS_Store') views.push(await resume(id))
    }
    return atlas(views, now)
  }
  async function recallFor(view, node, now) {
    const key = view.nodes.find((n) => n.id === node)?.key
    if (!key) throw new Error('Select a lesson step')
    const related = [view]
    if (!key.includes(':')) {
      for (const id of await readdir(lessons)) {
        if (id === view.lesson || id === '.DS_Store') continue
        const { paths } = await load(id)
        if (paths.size === 1) related.push(replay(select(paths)))
      }
    }
    return memory(related, key, now)
  }
  async function backup() {
    const histories = []
    for (const { lesson, conflict } of await list()) {
      if (conflict) throw Error('Resolve divergent histories before exporting a single lesson archive.')
      histories.push(select((await load(lesson)).paths))
    }
    return { format: 'learn-lessons-v1', lessons: histories }
  }
  return { id: workspace, start, append, resume, list, map, recallFor, backup }
}

// Restore to a fresh folder. Never overwrite an existing workspace.
export async function restoreWorkspace(folder, data) {
  const lessons = validateArchive(data)
  const db = await createWorkspace(folder)
  for (const rows of lessons) {
    const dir = join(resolve(folder), 'lessons', uuid(rows[0].id))
    await mkdir(dir, { mode: 0o700 })
    for (const row of rows) await publish(dir, uuid(row.id) + '.json', { ...row, workspace: db.id })
  }
  return db
}
