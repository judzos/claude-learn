#!/usr/bin/env node
import { stdin, argv } from 'node:process'
import { createWorkspace, openWorkspace } from './store.mjs'

const usage = 'node workspace/cli.mjs init|list|atlas|start|resume|append FOLDER [LESSON [HEAD]]'

async function input() {
  if (stdin.isTTY) throw new Error('Supply JSON on stdin.')
  stdin.setEncoding('utf8')
  let text = ''
  for await (const chunk of stdin) text += chunk
  return JSON.parse(text)
}

async function run([command, folder, lesson, head, ...extra]) {
  if (!folder || extra.length || !['init', 'start', 'list', 'resume', 'append', 'atlas'].includes(command))
    throw new Error(usage)
  if (command === 'init') return { workspace: (await createWorkspace(folder)).id }
  const app = await openWorkspace(folder)
  switch (command) {
    case 'list':
      return app.list()
    case 'atlas':
      return app.map()
    case 'resume':
      return app.resume(lesson, head)
    case 'start':
      return app.start(await input())
    case 'append':
      return app.append(lesson, head, await input())
  }
}

try {
  console.log(JSON.stringify(await run(argv.slice(2)), null, 2))
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
