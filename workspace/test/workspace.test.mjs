import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, cp, readFile, writeFile, readdir, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createWorkspace, openWorkspace } from '../store.mjs'

const source = {
  title: 'Attention in transformers',
  author: 'Grant Sanderson',
  url: 'https://www.3blue1brown.com/lessons/attention/',
}
const goal = {
  goal: 'How GPT works',
  plan: 'graph TD\nvec[Vectors] --> emb[Embeddings] --> att[Attention]',
  concepts: { emb: 'sections/machine-learning/concepts/embedding' },
}
const quiz = {
  kind: 'quiz',
  node: 'att',
  question: 'Which mechanism mixes context?',
  uses: ['emb'],
  options: [
    { label: 'Lookup', value: 'a' },
    { label: 'Attention', value: 'b' },
  ],
  correctAnswer: 'b',
  explanation: 'Hidden until answered',
}
async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'learn-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const root = join(dir, 'user library')
  const db = await createWorkspace(root)
  return { dir, root, db }
}

test('A copied folder resumes a pending question without exposing the answer', async (t) => {
  const { dir, root, db } = await fixture(t)
  let s = await db.start(goal)
  const add = async (data) => {
    s = await db.append(s.lesson, s.head, data)
  }
  await add({ kind: 'read', node: 'emb', source })
  await add({ kind: 'taught', node: 'emb', reading: s.head, text: 'Look up the token vector.' })
  await add({ kind: 'note', node: 'att', input: 'dictated', text: 'What changes with context?' })
  await add(quiz)
  assert.doesNotMatch(JSON.stringify(s), /Hidden until answered|correctAnswer/)
  const clone = join(dir, 'second device')
  await cp(root, clone, { recursive: true })
  const moved = await openWorkspace(clone)
  assert.equal(moved.id, db.id)
  assert.deepEqual(await moved.resume(s.lesson), s)
  const reply = {
    kind: 'answer',
    questionId: s.pending.id,
    picked: [2],
    confidence: 90,
    thinking: 'It uses earlier words',
  }
  const next = await moved.append(s.lesson, s.head, reply)
  assert.match(next.timeline.at(-1).feedback, /Hidden until answered/)
  assert.equal(next.timeline.at(-1).correct, true)
  assert.equal(next.pending, null)
  await assert.rejects(moved.append(s.lesson, s.head, reply), /Stale/)
  await assert.rejects(moved.append(s.lesson, next.head, reply), /no pending/)
  assert.ok((await db.resume(s.lesson)).pending)
  const atlas = await moved.map()
  assert.equal(atlas.nodes.find((n) => n.title === 'Embeddings').taught, true)
  assert.equal(atlas.nodes.find((n) => n.title === 'Attention').checks, 1)
  assert.equal(atlas.nodes.find((n) => n.title === 'Attention').taught, false)
  assert.equal(atlas.paths.length, 2)
  assert.equal((await moved.list())[0].current, 'att')
})

test('A hint survives resume and the answer counts as assisted', async (t) => {
  const { db, root } = await fixture(t)
  const a = await db.start(goal)
  const b = await db.append(a.lesson, a.head, quiz)
  const hint = { kind: 'hint', questionId: b.head, text: 'Consider how earlier tokens affect later ones.' }
  await assert.rejects(db.append(a.lesson, b.head, { ...hint, questionId: a.head }), /pending/)
  await db.append(a.lesson, b.head, hint)
  const reopened = await openWorkspace(root)
  const c = await reopened.resume(a.lesson)
  assert.equal(c.timeline.at(-1).text, hint.text)
  assert.doesNotMatch(JSON.stringify(c), /Hidden until answered|correctAnswer|"value"/)
  const d = await reopened.append(a.lesson, c.head, {
    kind: 'answer',
    questionId: c.pending.id,
    picked: [2],
    confidence: 95,
  })
  assert.equal(d.timeline.at(-1).hint, true)
  const { nodes } = await reopened.map()
  assert.equal(nodes.find((n) => n.title === 'Attention').label, 'Recalled with help')
})

test('Concurrent local answers cannot both advance the same question', async (t) => {
  const { db } = await fixture(t)
  const a = await db.start(goal)
  const b = await db.append(a.lesson, a.head, quiz)
  const attempts = await Promise.allSettled(
    [1, 2].map((n) => db.append(b.lesson, b.head, { kind: 'answer', questionId: b.head, picked: [n] })),
  )
  assert.equal(attempts.filter((r) => r.status === 'fulfilled').length, 1)
  assert.equal((await db.resume(a.lesson)).timeline.length, 2)
})

test('A manifest-only copy opens even when Git omits all the empty folders', async (t) => {
  const { db, dir, root } = await fixture(t)
  const fresh = join(dir, 'clone')
  await cp(join(root, 'workspace.json'), join(fresh, 'workspace.json'))
  const moved = await openWorkspace(fresh)
  assert.equal(moved.id, db.id)
  assert.deepEqual(await moved.list(), [])
})

test('Only explicitly mapped concepts share evidence between subjects', async (t) => {
  const { db } = await fixture(t)
  const first = await db.start(goal)
  await db.append(first.lesson, first.head, { kind: 'read', node: 'emb', source })
  await db.start({ ...goal, goal: 'A second lesson' })
  const { nodes } = await db.map()
  assert.equal(nodes.length, 5)
  assert.equal(nodes.filter((n) => n.read).length, 1)
  assert.equal(nodes.filter((n) => n.title === 'Attention').length, 2)
})

test('Invalid plans and events fail before writing, including stale and incorrect replies', async (t) => {
  const { db } = await fixture(t)
  await assert.rejects(db.start({ ...goal, plan: 'graph TD\na-->b-->a' }), /cycle/)
  assert.deepEqual(await db.list(), [])
  const a = await db.start(goal)
  await assert.rejects(db.append(a.lesson, a.head, { ...quiz, uses: ['vec'] }), /prerequisite/)
  const b = await db.append(a.lesson, a.head, quiz)
  const r = { kind: 'answer', picked: [1], questionId: b.head }
  for (const invalid of [{ picked: [3] }, { confidence: 110 }, { questionId: a.head }, { picked: [1, 2] }]) {
    await assert.rejects(db.append(b.lesson, b.head, { ...r, ...invalid }))
  }
  const c = await db.append(b.lesson, b.head, r)
  assert.equal(c.timeline.length, 2)
  assert.equal(c.timeline.at(-1).correct, false)
})

test('A folder merge preserves both branches and never doubles the evidence', async (t) => {
  const { db, dir, root } = await fixture(t)
  const start = await db.start(goal)
  const a = await db.append(start.lesson, start.head, quiz)
  const copy = join(dir, 'offline')
  await cp(root, copy, { recursive: true })
  const other = await openWorkspace(copy)
  const answer = { kind: 'answer', questionId: a.pending.id }
  const x = await db.append(a.lesson, a.head, { ...answer, picked: [1] })
  const y = await other.append(a.lesson, a.head, { ...answer, picked: [2] })
  assert.equal(x.timeline.at(-1).correct, false)
  assert.equal(y.timeline.at(-1).correct, true)
  await cp(join(copy, 'lessons'), join(root, 'lessons'), { recursive: true, force: false })
  assert.equal((await db.list()).filter((i) => i.conflict).length, 2)
  await assert.rejects(db.map(), /Divergent/)
  assert.deepEqual(await db.resume(a.lesson, x.head), x)
  assert.deepEqual(await db.resume(a.lesson, y.head), y)
})

test('Refuse destructive initialization, invalid paths, and unsupported formats', async (t) => {
  const { dir, root, db } = await fixture(t)
  await assert.rejects(createWorkspace(root), /empty/)
  await assert.rejects(db.resume('../outside'), /UUID/)
  const a = await db.start(goal)
  const path = join(root, 'lessons', a.lesson)
  const name = (await readdir(path))[0]
  const target = join(dir, 'target')
  await writeFile(target, await readFile(join(path, name)))
  await rm(join(path, name))
  await symlink(target, join(path, name))
  await assert.rejects(db.resume(a.lesson), /regular file/)
  await writeFile(join(root, 'workspace.json'), '{"version":2}')
  await assert.rejects(openWorkspace(root), /Unsupported/)
})
