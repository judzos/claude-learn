function starter(goal, key) {
  if (typeof goal !== 'string' || !goal.trim() || goal.length > 500)
    throw new Error('Enter a goal of up to 500 characters.')
  const title = goal
    .trim()
    .replace(/[\[\]\r\n]/g, ' ')
    .replace(/-->|==>|-\.->/g, '→')
  return { goal: goal.trim(), plan: 'graph TD\ngoal[' + title + ']', concepts: key ? { goal: key } : {} }
}

export function actions(
  app,
  { provider, providers = provider ? [provider] : [], library, notice, folder, ask } = {},
) {
  const available = new Map(providers.map((p) => [p.name, p]))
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
          agent: providers[0]?.name,
          agents: [...available.keys()],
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
          const selected = input.agent === undefined ? providers[0] : available.get(input.agent)
          if (!selected || !ask) throw new Error('No agent configured for this selection')
          return await ask(app, selected, input)
        } finally {
          busy.delete(lesson)
        }
      default:
        throw new Error('Unknown action')
    }
  }
}
