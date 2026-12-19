import recall from './recall.js'

const day = 86400000

// One interpretation of the record for both the map and the next lesson.
export function evidenceFor(lesson, keys) {
  const evidence = []
  for (const e of lesson.timeline) {
    const base = { id: keys.get(e.node), day: e.at / day }
    if (e.kind === 'read' || e.kind === 'taught') evidence.push({ ...base, kind: e.kind })
    if (e.kind === 'note' && e.probeId) evidence.push({ ...base, kind: 'response' })
    if (e.kind === 'answer')
      evidence.push({
        ...base,
        kind: 'check',
        correct: e.correct,
        hint: e.hint,
        sure: e.confidence === undefined ? undefined : e.confidence >= 75,
        uses: e.uses.map((n) => keys.get(n)),
      })
  }
  return evidence
}

// Match stable IDs only. A saved free response informs teaching without
// certifying that the explanation was correct.
export function memory(lessons, key, now = Date.now()) {
  const evidence = [],
    probes = [],
    attempts = []
  for (const lesson of lessons) {
    const keys = new Map(lesson.nodes.map((n) => [n.id, n.key]))
    if (![...keys.values()].includes(key)) continue
    evidence.push(...evidenceFor(lesson, keys))
    const events = new Map(lesson.timeline.map((e) => [e.id, e]))
    for (const event of lesson.timeline) {
      if (event.at > now) continue
      const id = keys.get(event.node)
      if (event.kind === 'answer') {
        const question = events.get(event.questionId)
        if (id === key)
          attempts.push({
            at: event.at,
            question: question.question,
            correct: event.correct,
            confidence: event.confidence,
            hint: event.hint,
            thinking: event.thinking,
            selected: event.picked.map((i) => question.options[i - 1].label),
          })
      }
      if (id !== key) continue
      if (event.kind === 'note' && event.probeId)
        probes.push({ at: event.at, question: events.get(event.probeId).text, response: event.text })
    }
  }
  const latest = (items) => items.sort((a, b) => a.at - b.at).slice(-3)
  const state = recall(evidence, key, now / day)
  const result = { label: state.label, probes: latest(probes), attempts: latest(attempts) }
  const last = result.probes.at(-1)
  const taught = evidence.filter((e) => e.id === key && e.kind === 'taught' && e.day <= now / day)
  if (taught.some((e) => e.day > Math.max((last?.at ?? 0) / day, state.last?.day ?? 0)))
    return { ...result, next: 'quiz', reason: 'You covered this step. Check what you remember.' }
  // Recheck slowly fading evidence. Re-teach a miss before testing again.
  if (state.last) {
    if (state.last.correct && (state.light < 0.65 || state.last.hint || state.last.sure === false))
      return { ...result, next: 'quiz', reason: 'Try one fresh check on this step.' }
    return {
      ...result,
      next: 'taught',
      reason: state.last.correct ? 'Build on your last answer.' : 'Revisit the step you missed.',
    }
  }
  if (last)
    return now - last.at > 14 * day
      ? {
          ...result,
          next: 'quiz',
          reason: 'Your last explanation was over two weeks ago. Try one quick check.',
        }
      : { ...result, next: 'taught', reason: 'Continue from your saved explanation.' }
  if (state.taught)
    return { ...result, next: 'quiz', reason: 'You covered this step. Check what you remember.' }
  return { ...result, next: 'probe', reason: 'No answer saved for this concept yet.' }
}
