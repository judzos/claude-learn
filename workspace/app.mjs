import { parseArgs } from 'node:util'
import { join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { existsSync } from 'node:fs'
import { createWorkspace, openWorkspace } from './store.mjs'
import { createApp } from './server.mjs'
import { claude, commandAgent } from './adapters/agent.mjs'

const { values } = parseArgs({
  options: {
    folder: { type: 'string', default: join(homedir(), 'Learn Workspace') },
    symposium: { type: 'string', default: process.env.SYMPOSIUM_VAULT },
    agent: { type: 'string', default: 'claude' },
    port: { type: 'string', default: '4317' },
  },
})
const folder = resolve(values.folder)
const db = await (existsSync(join(folder, 'workspace.json')) ? openWorkspace : createWorkspace)(folder)
const provider =
  values.agent === 'none' ? null : values.agent === 'claude' ? claude() : commandAgent(resolve(values.agent))
let library, notice
if (values.symposium) {
  try {
    const { symposium } = await import('./adapters/symposium.mjs')
    library = await symposium(resolve(values.symposium))
  } catch (e) {
    notice = 'Symposium unavailable. Check the content folder and install the workspace dependencies.'
    console.error(notice, e.message)
  }
}
const server = await createApp(db, { folder, provider, library, notice })
server.listen(Number(values.port), '127.0.0.1', () => {
  console.log('Learn  http://127.0.0.1:' + server.address().port + '/\nWorkspace  ' + folder)
  if (library) console.log('Symposium  ' + library.catalog.length + ' pages, ' + library.skipped + ' skipped')
})
