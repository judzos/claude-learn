import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { ask } from './adapters/agent.mjs'

function starter(goal, key) {
  if (typeof goal !== 'string' || !goal.trim() || goal.length > 500)
    throw new Error('Enter a goal of up to 500 characters.')
  const title = goal
    .trim()
    .replace(/[\[\]\r\n]/g, ' ')
    .replace(/-->|==>|-\.->/g, '→')
  return { goal: goal.trim(), plan: 'graph TD\ngoal[' + title + ']', concepts: key ? { goal: key } : {} }
}

export function actions(app, { provider, library, notice, folder } = {}) {
  function page(key) {
    if (!library) throw new Error('No Symposium library connected')
    return library.get(key)
  }
  const busy = new Set()
  return async function dispatch(input) {
    const { action, lesson, head, node, key } = input
    switch (action) {
      case 'home':
        return {
          agent: provider?.name,
          folder,
          notice,
          lessons: await app.list(),
          catalog: library?.catalog,
          skipped: library?.skipped,
        }
      case 'page':
        return page(key)
      case 'atlas':
        return app.map()
      case 'start':
        return app.start(starter(input.goal))
      case 'resume':
        return app.resume(lesson, head)
      case 'memory':
        return app.recallFor(await app.resume(lesson, head), node)
      case 'reading': {
        const p = page(key)
        const view = lesson ? await app.resume(lesson, head) : await app.start(starter(p.title, p.key))
        if (lesson && !head) throw new Error('Missing lesson head')
        return app.append(view.lesson, view.head, {
          kind: 'read',
          node: lesson ? node : 'goal',
          source: p.works[0],
          match: !!lesson && input.match === true,
          page: { key, title: p.title, passage: p.body.slice(0, 5000), works: p.works },
        })
      }
      case 'note':
        return app.append(lesson, head, { kind: 'note', node, text: input.text, probeId: input.probeId })
      case 'decision':
        return app.append(lesson, head, {
          kind: 'decision',
          node,
          proposalId: input.proposalId,
          accept: input.accept,
        })
      case 'answer': {
        const { questionId, picked, confidence, thinking } = input
        return app.append(lesson, head, { kind: 'answer', questionId, picked, confidence, thinking })
      }
      case 'ask':
        if (busy.has(lesson)) throw new Error('A request for this lesson is already running.')
        busy.add(lesson)
        try {
          return await ask(app, provider, input)
        } finally {
          busy.delete(lesson)
        }
      default:
        throw new Error('Unknown action')
    }
  }
}

// Serve only three packaged assets. No file paths or executable names come
// from the client. Reject cross-origin writes, foreign Hosts and framed pages.
export async function createApp(store, options) {
  const dispatch = actions(store, options)
  const token = randomUUID()
  const assets = new Map()
  for (const [path, name, type] of [
    ['/', 'index.html', 'text/html'],
    ['/app.js', 'app.js', 'text/javascript'],
    ['/app.css', 'app.css', 'text/css'],
  ]) {
    const body = await readFile(new URL('./ui/' + name, import.meta.url), 'utf8')
    assets.set(path, { type, body: body.replace('__TOKEN__', token) })
  }
  return createServer(async (req, res) => {
    const host = '127.0.0.1:' + req.socket.localPort
    const reply = (code, data, type = 'application/json') => {
      res.writeHead(code, {
        'Content-Type': type + '; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy':
          "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; object-src 'none'",
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'Cross-Origin-Resource-Policy': 'same-origin',
      })
      res.end(typeof data === 'string' ? data : JSON.stringify(data))
    }
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://' + host))
      return reply(403, { error: 'Invalid origin' })
    if (req.method === 'GET' && assets.has(req.url)) {
      const { type, body } = assets.get(req.url)
      return reply(200, body, type)
    }
    if (req.method !== 'POST' || req.url !== '/api') return reply(404, { error: 'Not found' })
    if (req.headers['x-learn'] !== token || req.headers['content-type'] !== 'application/json')
      return reply(403, { error: 'Reload Learn to reconnect.' })
    try {
      let body = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        body += chunk
        if (body.length > 64000) return reply(413, { error: 'Input too long' })
      }
      reply(200, await dispatch(JSON.parse(body)))
    } catch (e) {
      reply(400, { error: e.message })
    }
  })
}
