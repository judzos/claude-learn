// A lesson is reconstructed from its events. No engine IDs, network calls or UI.
import { parsePlan } from '../hooks/plan.ts'
import { DONT_KNOW_LABEL, grade, normalizeOptions, resolveCorrect, quizResultText } from '../hooks/format.ts'
import recall from './recall.js'
import { evidenceFor } from './memory.mjs'

function check(condition, message) {
  if (!condition) throw new Error(message)
}

function text(value, field) {
  check(typeof value === 'string' && value.trim(), 'Missing ' + field)
  return value
}

function makePlan(start, lesson) {
  const plan = parsePlan(text(start.plan, 'plan'))
  if (!plan.ok) throw new Error(plan.problems.join(' / '))
  const refs = start.concepts ?? {}
  check(typeof refs === 'object' && !Array.isArray(refs), 'Expected a concept map')
  const ids = new Set(plan.nodes.map((n) => n.id))
  for (const id of Object.keys(refs)) check(ids.has(id), 'Unknown node ' + id)
  const nodes = plan.nodes.map((node) => {
    // Only an explicit shared key can combine evidence across different plans.
    const key = Object.hasOwn(refs, node.id) ? text(refs[node.id], 'concept key') : null
    if (key) check(/^[a-z0-9][a-z0-9_/-]*$/i.test(key), 'Invalid concept key')
    return {
      ...node,
      key: key ?? lesson + ':' + node.id,
      needs: plan.edges.filter((e) => e.to === node.id).map((e) => e.from),
    }
  })
  check(new Set(nodes.map((n) => n.key)).size === nodes.length, 'Duplicate concept key')
  return nodes
}

function reference(source) {
  check(source && /^https?:$/.test(new URL(text(source.url, 'source URL')).protocol), 'Expected a source URL')
  return { author: text(source.author, 'author'), title: text(source.title, 'work'), url: source.url }
}

function question(input, node, id) {
  const options = normalizeOptions(input.options)
  const correct = resolveCorrect(input.correctAnswer, options)
  const uses = input.uses ?? []
  check(Array.isArray(uses) && uses.every((key) => node.needs.includes(key)), 'Invalid prerequisite')
  const visible = {
    id,
    node: node.id,
    question: text(input.question, 'question'),
    options: options.map(({ label, description }) => ({ label, description })),
    multiSelect: input.multiSelect === true || correct.length > 1,
    skip: DONT_KNOW_LABEL,
  }
  return { visible, correct, uses, hint: false, explanation: text(input.explanation, 'explanation') }
}

function answer(input, pending) {
  check(pending && pending.visible.id === input.questionId, 'No matching pending question')
  const { options, multiSelect } = pending.visible
  const picks = input.picked
  check(
    Array.isArray(picks) &&
      new Set(picks).size === picks.length &&
      (multiSelect || picks.length <= 1) &&
      picks.every((n) => Number.isInteger(n) && n >= 1 && n <= options.length),
    'Invalid selection',
  )
  const { confidence, thinking } = input
  if (confidence !== undefined)
    check(
      picks.length && Number.isFinite(confidence) && confidence >= 0 && confidence <= 100,
      'Invalid confidence',
    )
  if (thinking !== undefined) text(thinking, 'thinking')
  const outcome = grade(
    picks.length ? { kind: 'graded', picked: picks, correct: false } : { kind: 'dont-know' },
    pending.correct,
  )
  const labels = options.map(({ label }, i) => ({ index: i + 1, label }))
  return {
    questionId: input.questionId,
    hint: pending.hint,
    picked: picks,
    confidence,
    thinking,
    correct: outcome.kind === 'graded' && outcome.correct,
    feedback: quizResultText(outcome, labels, pending.correct, pending.explanation, { confidence, thinking }),
  }
}

// Only this projection should be returned to a learner. The local event store
// contains the key committed by the teacher before the question was exposed.
export function replay(records) {
  const [first, ...tail] = records
  check(first?.data?.kind === 'start', 'Missing lesson start')
  const nodes = makePlan(first.data, first.id)
  let nodeById = new Map(nodes.map((n) => [n.id, n]))
  const view = {
    lesson: first.id,
    goal: text(first.data.goal, 'goal'),
    nodes,
    head: first.id,
    current: null,
    pending: null,
    probe: null,
    proposal: null,
    timeline: [],
  }
  let pending = null
  for (const { id, at, data } of tail) {
    const forQuestion = data.kind === 'answer' || data.kind === 'hint'
    const node = nodeById.get(forQuestion ? pending?.visible.node : data.node)
    check(node, 'Unknown node or no pending question')
    const item = { id, at, kind: data.kind, node: node.id }
    if (data.agent) item.agent = text(data.agent, 'agent')
    switch (data.kind) {
      case 'read': {
        const source = data.source
        item.source = reference(source)
        if (source.passage) item.source.passage = text(source.passage, 'passage')
        if (data.page) {
          item.page = {
            key: text(data.page.key, 'page key'),
            title: text(data.page.title, 'page title'),
            passage: text(data.page.passage, 'page excerpt'),
            works: data.page.works.map(reference),
          }
          if (data.match === true) {
            check(
              !view.proposal &&
                node.key === first.id + ':' + node.id &&
                /^[a-z0-9][a-z0-9_/-]*$/i.test(item.page.key) &&
                !view.nodes.some((n) => n.key === item.page.key),
              'Step already linked or invalid page',
            )
            view.nodes = view.nodes.map((n) => (n.id === node.id ? { ...n, key: item.page.key } : n))
            nodeById = new Map(view.nodes.map((n) => [n.id, n]))
          }
          check(item.page.works.length && item.page.works[0].url === source.url, 'Missing page source')
        }
        break
      }
      case 'probe':
        item.text = text(data.text, 'probe')
        view.probe = item
        break
      case 'proposal': {
        check(!view.proposal && !pending, 'Finish the current step first')
        const proposed = makePlan({ plan: data.plan, concepts: first.data.concepts }, first.id)
        const ids = new Set(proposed.map((n) => n.id))
        check(
          view.nodes.every((n) => ids.has(n.id)),
          'A plan must keep existing nodes',
        )
        item.nodes = proposed.map((n) => ({
          ...n,
          title: nodeById.get(n.id)?.title ?? n.title,
          key: nodeById.get(n.id)?.key ?? n.key,
        }))
        view.proposal = item
        break
      }
      case 'decision': {
        check(
          view.proposal && data.proposalId === view.proposal.id && typeof data.accept === 'boolean',
          'Invalid plan decision',
        )
        item.accept = data.accept
        item.proposalId = data.proposalId
        if (item.accept) {
          view.nodes = view.proposal.nodes
          nodeById = new Map(view.nodes.map((n) => [n.id, n]))
        }
        view.proposal = null
        break
      }
      case 'taught':
        item.text = text(data.text, 'explanation')
        if (data.reading) {
          check(
            view.timeline.some((r) => r.kind === 'read' && r.id === data.reading),
            'Missing reading',
          )
          item.reading = data.reading
        }
        break
      case 'note':
        item.text = text(data.text, 'learner note')
        item.input = data.input ?? 'typed'
        check(['typed', 'dictated'].includes(item.input), 'Invalid note origin')
        if (data.probeId !== undefined) {
          check(
            view.probe && view.probe.id === data.probeId && view.probe.node === data.node,
            'Invalid probe response',
          )
          item.probeId = data.probeId
          view.probe = null
        }
        break
      case 'quiz':
        check(!pending && !view.proposal, 'Finish the current step first')
        pending = question(data, node, id)
        Object.assign(item, pending.visible)
        break
      case 'hint':
        check(pending.visible.id === data.questionId, 'No matching pending question')
        item.questionId = data.questionId
        item.text = text(data.text, 'hint')
        pending.hint = true
        break
      case 'answer':
        Object.assign(item, answer(data, pending))
        item.uses = pending.uses
        pending = null
        break
      default:
        throw new Error('Unknown lesson event')
    }
    if (['proposal', 'quiz', 'taught'].includes(data.kind)) view.probe = null
    view.timeline.push(item)
    view.head = id
    view.current = pending?.visible.node ?? node.id
  }
  view.pending = pending?.visible ?? null
  return view
}

// Prerequisites belong to a goal. Evidence belongs to a concept. Do not
// combine unrelated subjects because both happen to use the slug "model".
export function atlas(lessons, now = Date.now()) {
  const concepts = new Map()
  const evidence = []
  const paths = []
  for (const lesson of lessons) {
    const keys = new Map(lesson.nodes.map((n) => [n.id, n.key]))
    for (const { key, title, needs } of lesson.nodes) {
      if (!concepts.has(key)) concepts.set(key, { key, title, trail: [] })
      for (const dependency of needs)
        paths.push({ from: keys.get(dependency), to: key, lesson: lesson.lesson })
    }
    evidence.push(...evidenceFor(lesson, keys))
    for (const item of lesson.timeline) {
      const id = keys.get(item.node)
      concepts.get(id).trail.push({ lesson: lesson.lesson, event: item.id, kind: item.kind, at: item.at })
    }
  }
  const nodes = [...concepts.values()].map((concept) => {
    const { read, taught, label, light, support, checks } = recall(evidence, concept.key, now / 86400000)
    return { ...concept, read, taught, label, light, support, checks: checks.length }
  })
  return { nodes, paths }
}
