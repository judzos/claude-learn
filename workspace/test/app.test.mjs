import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm, symlink } from 'node:fs/promises'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createWorkspace, openWorkspace } from '../store.mjs'
import { actions, createApp } from '../server.mjs'
import { symposium } from '../adapters/symposium.mjs'
import { ask, claude, commandAgent } from '../adapters/agent.mjs'

const key = 'sections/math/concepts/fraction'
const source = 'sections/math/sources/book'
const mock = (kind, more) => ({ name: 'test', respond: async () => ({ kind, ...more }) })
const step = (view) => ({ lesson: view.lesson, head: view.head, node: 'goal' })
const quiz = {
  question: 'Which value is half?',
  options: [
    { label: '0.5', value: 'yes' },
    { label: '2', value: 'no' },
  ],
  correctAnswer: 'yes',
  explanation: 'One of two equal parts.',
}

async function setup(t) {
  const dir = await mkdtemp(join(tmpdir(), 'learn-app-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const folder = join(dir, 'workspace')
  const store = await createWorkspace(folder)
  return { dir, folder, store }
}
async function wiki(dir) {
  async function page(key, meta, body) {
    const target = join(dir, key + '.md')
    await mkdir(join(target, '..'), { recursive: true })
    await writeFile(target, '---\n' + meta + '\n---\n' + body)
  }
  await page(
    source,
    'author: [Jane, Sam]\nsource_url: https://example.org/book',
    '# Test book\n[[Fraction|a fraction]]',
  )
  await page(key, 'title: Fractions\nsources: [book]\nauthors: [invented]', 'One part. [[book]]')
  await page('sections/math/concepts/no-source', 'title: Omitted\nsources: [book, missing]', 'private')
  await page(
    'sections/math/sources/unsafe',
    'title: Unsafe\nauthor: Jane\nsource_url: javascript:alert(1)',
    'private',
  )
  await page('raw/secret', 'title: Private', 'secret')
  await symlink(join(dir, 'raw/secret.md'), join(dir, key + '-link.md'))
  return symposium(dir)
}

test('Symposium works without agents and retains authors, page links and an offline excerpt', async (t) => {
  const { dir, store, folder } = await setup(t)
  const library = await wiki(dir)
  const run = actions(store, { library })
  assert.equal(library.catalog.length, 2)
  const page = await run({ action: 'page', key })
  assert.equal(page.works[0].author, 'Jane, Sam')
  assert.equal(page.works[0].title, 'Test book')
  assert.equal(page.links[0].key, source)
  assert.equal(page.backlinks[0].key, source)
  await assert.rejects(run({ action: 'page', key: '../../raw/secret' }))
  const saved = await run({ action: 'reading', key })
  assert.equal((await store.map()).nodes[0].key, key)
  const offline = actions(await openWorkspace(folder))
  assert.deepEqual(await offline({ action: 'resume', ...step(saved) }), saved)
  assert.match(saved.timeline[0].page.passage, /One part/)
  await assert.rejects(offline({ action: 'ask', kind: 'probe', ...step(saved) }), /No agent/)
})

test('Saved probes travel to a different agent for the same concept. Old ones suggest one check', async (t) => {
  const { dir, store, folder } = await setup(t)
  const library = await wiki(dir)
  const first = actions(store, { library, provider: mock('probe', { text: 'What is a fraction?' }) })
  let a = await first({ action: 'reading', key })
  assert.equal((await store.recallFor(a, 'goal')).next, 'probe')
  a = await first({ action: 'ask', kind: 'probe', ...step(a) })
  const response = { action: 'note', text: 'One part of a whole', probeId: a.probe.id }
  a = await first({ ...response, ...step(a) })
  await assert.rejects(first({ ...response, ...step(a) }), /probe response/)
  const db = await openWorkspace(folder)
  const second = actions(db, {
    library,
    provider: {
      name: 'new',
      async respond({ lesson }) {
        assert.equal(lesson.memory.probes[0].response, response.text)
        assert.equal(lesson.memory.next, 'taught')
        assert.equal(lesson.readings[0].page.works[0].author, 'Jane, Sam')
        return { kind: 'taught', text: 'Divide into equal parts.' }
      },
    },
  })
  let b = await second({ action: 'start', goal: 'Another lesson' })
  assert.equal((await db.recallFor(b, 'goal')).next, 'probe')
  b = await second({ action: 'reading', key, match: true, ...step(b) })
  const m = await db.recallFor(b, 'goal')
  assert.equal(m.label, 'Probe answered, unchecked')
  assert.equal(m.next, 'taught')
  assert.equal((await db.recallFor(b, 'goal', Date.now() + 15 * 86400000)).next, 'quiz')
  b = await second({ action: 'ask', kind: 'taught', ...step(b) })
  assert.equal(b.timeline.at(-1).agent, 'new')
  assert.equal(b.timeline.at(-1).reading, b.timeline[0].id)
  assert.equal((await db.map()).nodes[0].checks, 0)
})

test('Agent plan needs acceptance. An agent cannot grade itself or answer a pending quiz', async (t) => {
  const { store } = await setup(t)
  const run = actions(store, { provider: mock('proposal', { plan: 'graph TD\nunit[Unit] --> goal' }) })
  let a = await run({ action: 'start', goal: 'Learn fractions' })
  a = await run({ action: 'ask', kind: 'proposal', ...step(a) })
  assert.equal(a.nodes.length, 1)
  a = await run({ action: 'decision', proposalId: a.proposal.id, accept: true, ...step(a) })
  assert.equal(a.nodes.length, 2)
  await assert.rejects(ask(store, mock('answer', {}), { kind: 'quiz', ...step(a) }), /Unexpected/)
  a = await ask(store, mock('quiz', quiz), { kind: 'quiz', ...step(a) })
  assert.doesNotMatch(JSON.stringify(a), /One of two|correctAnswer/)
  await assert.rejects(ask(store, mock('probe', {}), { kind: 'probe', ...step(a) }), /pending/)
  a = await run({ action: 'answer', picked: [1], confidence: 95, questionId: a.pending.id, ...step(a) })
  assert.equal((await store.recallFor(a, 'goal')).next, 'taught')
  assert.equal((await store.recallFor(a, 'goal', Date.now() + 35 * 86400000)).next, 'quiz')
})

test('Claude and an external command can alternate on one lesson without Symposium', async (t) => {
  const { store, dir } = await setup(t)
  const executable = join(dir, 'fake agent')
  await writeFile(
    executable,
    [
      '#!/usr/bin/env node',
      'const input=JSON.parse(require("node:fs").readFileSync(0,"utf8"))',
      'if(process.argv.includes("-p")){',
      'if(!process.argv.includes("--no-session-persistence") || process.argv[process.argv.indexOf("--tools")+1]!=="" || input.kind!=="probe")process.exit(1)',
      'console.log(JSON.stringify({result:JSON.stringify({kind:"probe",text:"First question"})}))',
      '}else{',
      'if(input.version!==1 || input.lesson.memory.probes[0].response!=="My answer")process.exit(1)',
      'console.log(JSON.stringify({kind:"taught",text:"Next step"}))}',
    ].join('\n'),
    { mode: 0o700 },
  )
  const start = await actions(store)({ action: 'start', goal: 'A topic' })
  const a = await ask(store, claude(executable), { kind: 'probe', ...step(start) })
  const b = await actions(store)({ action: 'note', text: 'My answer', probeId: a.probe.id, ...step(a) })
  const c = await ask(store, commandAgent(executable), { kind: 'taught', ...step(b) })
  assert.deepEqual(
    c.timeline.map((e) => e.text),
    ['First question', 'My answer', 'Next step'],
  )
})

test('Loopback API serves the UI, rejects foreign writes, and never serves stored keys', async (t) => {
  const { store } = await setup(t)
  const server = await createApp(store, { provider: mock('quiz', quiz) })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port
  const html = await (await fetch(url)).text()
  const token = html.match(/name="learn" content="([^"]+)"/)[1]
  assert.notEqual(token, '__TOKEN__')
  const post = (data, headers = {}) =>
    fetch(url + '/api', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-learn': token, ...headers },
      body: JSON.stringify(data),
    })
  assert.equal((await post({ action: 'home' }, { origin: 'https://example.org' })).status, 403)
  assert.equal((await post({ action: 'home' }, { 'x-learn': '' })).status, 403)
  const a = await (await post({ action: 'start', goal: 'Test' })).json()
  const b = await (await post({ action: 'ask', kind: 'quiz', ...step(a) })).json()
  assert.equal(b.pending.question, quiz.question)
  assert.doesNotMatch(JSON.stringify(b), /One of two|correctAnswer/)
  assert.equal((await fetch(url + '/lessons/' + b.lesson + '/' + b.head + '.json')).status, 404)
  assert.equal((await post({ action: 'append', ...step(b) })).status, 400)
})
