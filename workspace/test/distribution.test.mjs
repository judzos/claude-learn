import { test } from 'node:test'
import assert from 'node:assert/strict'
import { indexedDB } from 'fake-indexeddb'
import { mkdtemp, rm, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deviceStore, indexedStorage } from '../web/device.mjs'
import { library, quizFor } from '../web/library.mjs'
import { createWorkspace, restoreWorkspace } from '../store.mjs'
import { actions } from '../server.mjs'
import { validateArchive } from '../archive.mjs'

globalThis.indexedDB = indexedDB
const setup = async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'distribution-test-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  return root
}

test('An agent switch routes one request and preserves the same response history', async (t) => {
  const db = await createWorkspace(await setup(t))
  const run = actions(db, {
    providers: [
      { name: 'Codex', respond: async () => ({ kind: 'probe', text: 'What is a half?' }) },
      {
        name: 'Claude',
        async respond({ lesson }) {
          assert.equal(lesson.memory.probes[0].response, 'One of two equal parts')
          return { kind: 'taught', text: 'Two halves make one whole.' }
        },
      },
    ],
  })
  assert.deepEqual((await run({ action: 'home' })).agents, ['Codex', 'Claude'])
  const v = await run({ action: 'start', goal: 'Fractions' })
  const base = { lesson: v.lesson, node: 'goal' }
  await assert.rejects(
    run({ ...base, action: 'ask', agent: '/user/command', kind: 'probe', head: v.head }),
    /No agent/,
  )
  const q = await run({ ...base, action: 'ask', agent: 'Codex', kind: 'probe', head: v.head })
  const r = await run({
    ...base,
    action: 'note',
    text: 'One of two equal parts',
    head: q.head,
    probeId: q.probe.id,
  })
  const done = await run({ ...base, action: 'ask', kind: 'taught', agent: 'Claude', head: r.head })
  assert.deepEqual(
    done.timeline.map((e) => e.agent),
    ['Codex', undefined, 'Claude'],
  )
})

test('IndexedDB resumes each offline quiz, rejects stale writes and transfers to Linux', async (t) => {
  const root = await setup(t)
  const phone = deviceStore(indexedStorage())
  const run = actions(phone, { library })
  for (const page of library.catalog) {
    const v = await run({ action: 'reading', key: page.key })
    const q = await phone.append(v.lesson, v.head, { ...quizFor(page.key), node: 'goal' })
    assert.ok(q.pending)
    const reopened = deviceStore(indexedStorage())
    assert.deepEqual(await reopened.resume(q.lesson), q)
    const answer = { kind: 'answer', questionId: q.pending.id, picked: [1] }
    const concurrent = await Promise.allSettled([
      phone.append(q.lesson, q.head, answer),
      reopened.append(q.lesson, q.head, answer),
    ])
    assert.equal(concurrent.filter((r) => r.status === 'fulfilled').length, 1)
  }
  const archive = await phone.backup()
  const db = await restoreWorkspace(join(root, 'Linux'), archive)
  assert.equal((await db.list()).length, library.catalog.length)
  assert.deepEqual(
    (await db.map()).nodes.map((n) => n.checks),
    [1, 1, 1],
  )
  assert.equal(await phone.restore(archive), 0)
  const changed = structuredClone(archive)
  changed.lessons[0][0].data.goal = 'Conflicting edits'
  await assert.rejects(phone.restore(changed), /differs/)
  assert.deepEqual(await phone.backup(), archive)
  changed.lessons[0][0].id = '../unsafe'
  assert.throws(() => validateArchive(changed), /Invalid/)
  const other = await createWorkspace(join(root, 'export'))
  const v = await actions(other)({ action: 'start', goal: 'On Linux' })
  await phone.restore(await other.backup())
  assert.deepEqual(await phone.resume(v.lesson), v)
})

test('Published app is self-contained under a GitHub Pages project path', async () => {
  const path = new URL('../../docs/app/', import.meta.url)
  const read = (name) => readFile(new URL(name, path), 'utf8')
  const index = await read('index.html')
  assert.doesNotMatch(index, /__TOKEN__|(?:href|src)="\//)
  assert.match(index, /Add to Home Screen/)
  const manifest = JSON.parse(await read('manifest.webmanifest'))
  assert.equal(manifest.start_url, './')
  assert.equal(manifest.display, 'standalone')
  const sw = await read('sw.js')
  assert.doesNotMatch(sw, /__REV__/)
  for (const name of [
    'index.html',
    'app.js',
    'app.css',
    'manifest.webmanifest',
    ...manifest.icons.map((i) => i.src),
    '180.png',
  ]) {
    assert.ok(sw.includes('./' + name))
    assert.ok((await read(name)).length)
  }
  assert.doesNotMatch(await read('app.js'), /\/home\/jude|127\.0\.0\.1|node:child_process|ANTHROPIC_API_KEY/)
})
