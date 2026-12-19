import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { ask } from './adapters/agent.mjs'

import { actions as dispatchers } from './actions.mjs'
export const actions = (store, options) => dispatchers(store, { ...options, ask })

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
