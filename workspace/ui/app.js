const $ = (s) => document.querySelector(s)
const main = $('#main'),
  status = $('#status')
const device = globalThis.learnDevice
const token = $('meta[name=learn]')?.content
let teacher
let home,
  active,
  step,
  route = 0
const drafts = new Map()
const el = (tag, cls, ...children) => {
  const element = document.createElement(tag)
  element.className = cls
  element.append(...children.filter((c) => c !== undefined && c !== null))
  return element
}
const div = (cls, ...children) => el('div', cls, ...children)
const title = (t) => el('h1', '', t)
const heading = (t) => el('h2', '', t)
const eyebrow = (t) => el('div', 'eyebrow', t)
const info = (t) => el('small', '', t)
const body = (t) => el('p', 'body', t)
const muted = (t) => el('p', 'muted', t)
const link = (to, cls, ...contents) => Object.assign(el('a', cls, ...contents), { href: to })
const item = (href, t, detail) => link(href, 'item', div('', el('strong', '', t), info(detail)), '↗')
const button = (t, fn, cls = '') =>
  Object.assign(el('button', cls, t), { type: 'button', onclick: () => work(fn), disabled: busy })
const field = (placeholder, tag = 'input') =>
  Object.assign(el(tag, ''), { placeholder, ariaLabel: placeholder })
const label = (t, input) => el('label', '', t, ' ', input)
const option = (name, value) => Object.assign(el('option', '', name), { value })
const form = (cls, fn, ...children) =>
  Object.assign(el('form', cls, ...children), {
    onsubmit: (e) => {
      e.preventDefault()
      work(fn)
    },
  })
const submit = (t) => Object.assign(el('button', 'primary', t), { type: 'submit', disabled: busy })
const date = (ms) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
const lessonLink = (id, node, head) => '#lesson/' + [id, node || '', head || ''].join('/')
const pageLink = (key) => '#page/' + encodeURIComponent(key)
const where = () => ({ lesson: active.lesson, head: active.head, node: step })
const human = (s) => s.replaceAll('-', ' ')
let busy = false
async function api(action, data = {}) {
  if (device) return device.dispatch({ action, ...data })
  if (action === 'ask') data.agent = teacher
  const res = await fetch('/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Learn': token },
    body: JSON.stringify({ ...data, action }),
  })
  const result = await res.json()
  if (!res.ok) throw Error(result.error)
  return result
}
function error(e) {
  status.textContent = e.message
}
async function work(fn) {
  if (busy) return
  busy = true
  document.querySelectorAll('button,#agent select').forEach((b) => (b.disabled = true))
  status.textContent = 'Working…'
  try {
    await fn()
    status.textContent = ''
  } catch (e) {
    error(e)
  } finally {
    busy = false
    document.querySelectorAll('button,#agent select').forEach((b) => (b.disabled = false))
  }
}
async function refresh() {
  home = await api('home')
  const agent = $('#agent')
  if (home.agents?.length) {
    if (teacher === undefined) {
      try {
        teacher = localStorage.getItem('learn.teacher')
      } catch {}
    }
    if (teacher !== '' && !home.agents.includes(teacher)) teacher = home.agent
    home.agent = teacher
    const picker = el(
      'select',
      '',
      ...home.agents.map((name) => option(name, name)),
      option('Local only', ''),
    )
    picker.value = teacher
    picker.disabled = busy
    picker.ariaLabel = 'Lesson agent'
    picker.onchange = () => {
      teacher = home.agent = picker.value
      try {
        localStorage.setItem('learn.teacher', teacher)
      } catch {}
      if (location.hash.startsWith('#lesson/') && !active?.pending) render()
    }
    agent.replaceChildren(picker)
  } else if (device) agent.replaceChildren(link('#install', 'accent', 'Download app ↗'))
  else agent.textContent = 'Local only'
  $('#folder').textContent = home.folder
}
const saved = (lessons = home.lessons) =>
  lessons.length
    ? div(
        '',
        ...lessons.map((l) =>
          item(
            lessonLink(l.lesson, null, l.conflict ? l.head : null),
            l.goal,
            [
              date(l.updated),
              l.current,
              l.waiting ? 'Quiz waiting' : '',
              l.conflict ? 'Separate copy ' + l.head.slice(0, 6) : '',
            ]
              .filter(Boolean)
              .join(' · '),
          ),
        ),
      )
    : muted('Start with a question or a reading. Your place will be saved here.')
function goalForm() {
  const goal = field('A question, idea or skill')
  goal.maxLength = 500
  goal.required = true
  return form(
    'row',
    async () => {
      const existing = home.lessons.find(
        (l) => !l.conflict && l.goal.trim().toLowerCase() === goal.value.trim().toLowerCase(),
      )
      if (existing) {
        location.hash = lessonLink(existing.lesson)
        return
      }
      const view = await api('start', { goal: goal.value })
      await openView(view)
    },
    goal,
    submit('Start →'),
  )
}

const svg = (tag, attrs = {}) => {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, value)
  return element
}
function signal() {
  const image = svg('svg', { viewBox: '0 0 460 340', 'aria-hidden': true })
  for (let row = 0; row < 51; row++) {
    let d = ''
    for (let i = 0; i <= 96; i++) {
      const x = i * 4.7,
        y =
          165 +
          (row - 25) * 3 +
          Math.sin(i / 16 + row * 0.04) * 68 * Math.sin(i / 30) +
          Math.cos(i / 10 - row * 0.06) * 42
      d += (i ? ' L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)
    }
    image.append(
      svg('path', {
        d,
        stroke: row === 28 ? '#f4936f' : '#9c9da0',
        opacity: row === 28 ? 1 : 0.4,
        'stroke-width': row === 28 ? 1.7 : 0.65,
        fill: 'none',
      }),
    )
  }
  return image
}
function start() {
  const fields = [...new Set(home.catalog?.map((p) => p.field))].sort()
  const section = el(
    'section',
    '',
    eyebrow(device ? '02 / Starter library' : '02 / Symposium'),
    heading('Explore a field'),
  )
  for (const name of fields.slice(0, 5))
    section.append(
      item(
        '#explore/' + name,
        human(name),
        home.catalog.filter((p) => p.field === name).length + (device ? ' reading' : ' readings'),
      ),
    )
  section.append(link('#explore', 'item', fields.length ? 'All fields and authors →' : 'Connect a library →'))
  return div(
    '',
    div(
      'hero',
      signal(),
      eyebrow('Personal learning workspace'),
      title('What do you want to learn?'),
      goalForm(),
      device
        ? div(
            'actions',
            link('#install', 'accent', 'Download app ↗'),
            info('Saved on this device · No account needed'),
          )
        : null,
    ),
    div(
      'split',
      el(
        'section',
        '',
        eyebrow('01 / Lessons'),
        heading('Pick up where you left off'),
        saved(home.lessons.slice(0, 5)),
      ),
      section,
    ),
  )
}

function explore(initial) {
  if (!home.catalog)
    return div(
      '',
      title('Explore'),
      body(
        home.notice ||
          'Start Learn with --symposium pointing to the content folder of a local Symposium checkout. Your saved readings remain in Lessons.',
      ),
    )
  const search = field('Search by concept, work or author')
  const select = el('select', '', option('All fields', ''))
  select.ariaLabel = 'Field'
  for (const name of [...new Set(home.catalog.map((p) => p.field))].sort())
    select.append(option(human(name), name))
  select.value = initial || ''
  const results = div('')
  function filter() {
    const q = search.value.trim().toLowerCase()
    const list = home.catalog.filter(
      (p) =>
        (!select.value || p.field === select.value) &&
        (p.title + ' ' + p.authors + ' ' + human(p.field)).toLowerCase().includes(q),
    )
    results.replaceChildren(
      info(
        list.length + ' results · ' + home.skipped + ' files omitted for incomplete or unresolved metadata',
      ),
    )
    let i = 0
    function more() {
      const batch = list.slice(i, i + 40)
      for (const p of batch)
        results.append(item(pageLink(p.key), p.title, human(p.field) + ' · ' + p.authors))
      i += batch.length
      if (i < list.length) {
        const next = button('More readings', () => {
          next.remove()
          more()
        })
        results.append(next)
      }
    }
    more()
  }
  search.oninput = select.onchange = filter
  filter()
  return div(
    '',
    eyebrow(device ? 'Starter library / Offline' : 'Symposium / Read only'),
    title('Explore'),
    div('row', search, select),
    results,
  )
}

function sources(works) {
  return div(
    '',
    ...works.map((w) =>
      Object.assign(item(w.url, w.title, w.author), { target: '_blank', rel: 'noopener noreferrer' }),
    ),
  )
}
// Wiki files are untrusted text. Only link to pages in the resolved catalog.
function article(page) {
  const result = el('article', '')
  const links = new Map(page.links.map((p) => [p.key.split('/').at(-1).toLowerCase(), p]))
  for (const [index, part] of page.body.split(/^```/gm).entries()) {
    if (index % 2) {
      const [type, ...lines] = part.split('\n')
      result.append(
        el(
          'details',
          '',
          el('summary', '', type === 'mermaid' ? 'Diagram source' : type || 'Example'),
          body(lines.join('\n')),
        ),
      )
      continue
    }
    for (const text of part.trim().split(/\n\s*\n/)) {
      if (!text || text === '# ' + page.title) continue
      if (/^#{1,4} /.test(text)) {
        result.append(heading(text.replace(/^#+ /, '')))
        continue
      }
      const para = el('p', 'body')
      const parts = text.replace(/\*\*/g, '').split(/\[\[([^\]\n]+)\]\]/g)
      parts.forEach((part, i) => {
        if (i % 2 === 0) {
          para.append(part)
          return
        }
        const [path, alias] = part.split('|')
        const key = path
          .split('#')[0]
          .split('/')
          .at(-1)
          .replace(/\.md$/i, '')
          .replaceAll(' ', '-')
          .toLowerCase()
        const match = links.get(key)
        para.append(match ? link(pageLink(match.key), 'accent', alias || match.title) : alias || path)
      })
      result.append(para)
    }
  }
  return result
}
async function reading(key) {
  const p = await api('page', { key })
  const from = active && where()
  const prior = home.lessons.find((l) => l.concepts?.includes(key) && !l.conflict)
  const controls = div(
    'actions',
    button(
      prior ? 'Resume lesson' : 'Learn from this page',
      async () => {
        if (prior) {
          const v = await api('resume', { lesson: prior.lesson })
          location.hash = lessonLink(prior.lesson, v.nodes.find((n) => n.key === key)?.id)
          return
        }
        await openView(await api('reading', { key }))
      },
      'primary',
    ),
  )
  if (from && active.lesson !== prior?.lesson) {
    const target = active.nodes.find((n) => n.id === from.node)
    const match = Object.assign(el('input', ''), { type: 'checkbox' })
    controls.append(
      button('Add to ' + active.goal, async () =>
        openView(await api('reading', { key, ...from, match: match.checked }), from.node),
      ),
    )
    if (target.key.includes(':') && !active.proposal && !active.nodes.some((n) => n.key === key)) {
      controls.append(
        label('This is the same concept as ' + target.title + '. Share its progress across lessons.', match),
      )
    }
  }
  const related = (name, list) =>
    list.length
      ? div('', heading(name), ...list.map((p) => item(pageLink(p.key), p.title, human(p.field))))
      : null
  return div(
    '',
    link('#explore/' + p.field, 'eyebrow', '← ' + human(p.field)),
    title(p.title),
    controls,
    muted('Saving this reading keeps the first 5,000 characters and the work references in your lesson.'),
    div(
      'columns',
      el('section', '', article(p)),
      el(
        'aside',
        '',
        eyebrow('Works cited'),
        sources(p.works),
        related('Links', p.links),
        related('Backlinks', p.backlinks),
      ),
    ),
  )
}

const names = {
  probe: 'Opening question',
  proposal: 'Suggested plan',
  decision: 'Your choice',
  taught: 'Explanation',
  quiz: 'Check',
  hint: 'Hint',
  answer: 'Your answer',
  note: 'You',
  read: 'Reading',
}
function eventRow(e) {
  const row = div(
    'event ' + e.kind,
    eyebrow([e.agent, names[e.kind], date(e.at)].filter(Boolean).join(' / ')),
  )
  if (e.text) row.append(body(e.text))
  if (e.kind === 'read') {
    const details = el(
      'details',
      '',
      el('summary', '', e.page?.title || e.source.title),
      body(e.page?.passage || e.source.passage || ''),
      sources(e.page?.works || [e.source]),
    )
    row.append(details)
    if (e.page && home.catalog?.some((p) => p.key === e.page.key))
      row.append(link(pageLink(e.page.key), 'accent', 'Open in Explore ↗'))
  }
  if (e.kind === 'quiz') row.append(body(e.question))
  if (e.kind === 'answer') row.append(body(e.feedback))
  if (e.kind === 'proposal')
    row.append(...e.nodes.map((n) => body(n.title + (n.needs.length ? ' ← ' + n.needs.join(', ') : ''))))
  if (e.kind === 'decision') row.append(body(e.accept ? 'Plan accepted' : 'Plan declined'))
  return row
}
async function openView(view, node) {
  await refresh()
  const branch = home.lessons.some((l) => l.lesson === view.lesson && l.conflict)
  history.replaceState(null, '', lessonLink(view.lesson, node, branch ? view.head : null))
  await render(true)
}
async function record(action, data, node = step) {
  const view = await api(action, { ...where(), ...data })
  await openView(view, node)
}
function quiz(q) {
  const choices = q.options.map((o, i) =>
    Object.assign(el('input', ''), {
      type: q.multiSelect ? 'checkbox' : 'radio',
      name: 'choice',
      value: i + 1,
    }),
  )
  const confidence = Object.assign(field('0–100'), { type: 'number', min: 0, max: 100 })
  const thinking = field('How did you decide? (optional)', 'textarea')
  const answer = (skip) => {
    const picked = skip ? [] : choices.filter((c) => c.checked).map((c) => Number(c.value))
    if (!skip && !picked.length) throw Error('Select a choice first.')
    return record('answer', {
      questionId: q.id,
      picked,
      thinking: thinking.value.trim() || undefined,
      confidence: !skip && confidence.value ? Number(confidence.value) : undefined,
    })
  }
  return form(
    '',
    () => answer(false),
    heading(q.question),
    ...choices.map((choice, i) =>
      el('label', 'pick', choice, ' ', q.options[i].label, ' ', info(q.options[i].description || '')),
    ),
    label('Confidence % (optional)', confidence),
    thinking,
    div(
      'actions',
      submit('Check answer'),
      button(q.skip, () => answer(true)),
    ),
  )
}

async function lesson(id, node, head, version) {
  if (!id) return div('', title('Lessons'), goalForm(), heading('Saved lessons'), saved())
  const view = await api('resume', { lesson: id, head: head || undefined })
  const selected = view.pending?.node || view.proposal?.node || node || view.current || view.nodes[0].id
  const memory = await api('memory', { lesson: id, head: view.head, node: selected })
  if (version !== route) return
  active = view
  step = selected
  const content = el('section', '', ...view.timeline.filter((e) => e.id !== view.pending?.id).map(eventRow))
  const composer = div('')
  composer.id = 'composer'
  if (view.pending) composer.append(quiz(view.pending))
  else if (view.proposal) {
    const decide = (accept) => record('decision', { proposalId: view.proposal.id, accept })
    composer.append(
      div(
        'actions',
        button('Use this plan', () => decide(true), 'primary'),
        button('Decline', () => decide(false)),
      ),
    )
  } else {
    const draft = id + '/' + step
    const probe = view.probe?.node === step && view.probe
    const note = field(probe ? 'Explain it in your own words' : 'A thought, question or answer…', 'textarea')
    note.value = drafts.get(draft) || ''
    note.oninput = () => drafts.set(draft, note.value)
    const save = async () => {
      if (!note.value.trim()) throw Error('Write a thought first.')
      const next = await api('note', { ...where(), text: note.value, probeId: probe?.id })
      drafts.delete(draft)
      return next
    }
    const next = probe ? 'taught' : memory.next
    composer.append(
      note,
      div(
        'actions',
        button(probe ? 'Save response' : 'Save note', async () => openView(await save(), selected)),
      ),
    )
    if (device) {
      const starter = device.quizFor(view.nodes.find((n) => n.id === selected)?.key)
      if (starter)
        composer.append(
          button(
            'Check your understanding',
            async () => {
              const target = where()
              if (note.value.trim()) target.head = (await save()).head
              await openView(await device.check(target), selected)
            },
            'primary',
          ),
        )
      composer.append(
        muted('Write your explanation here. For live teaching with Codex or Claude, use Learn on Linux.'),
        link('#install', 'accent', 'Get the desktop app ↗'),
      )
    }
    if (home.agent) {
      if (home.agent === 'Claude')
        composer.append(
          info('Uses Claude Code on this computer. If signed out, run claude auth login in a terminal.'),
        )
      const ask = async (kind) => {
        let target = where()
        if (note.value.trim()) {
          const updated = await save()
          target.head = updated.head
          await openView(updated, selected)
        }
        status.textContent = 'Waiting for ' + home.agent + '…'
        await openView(await api('ask', { ...target, kind }), selected)
      }
      const choices = { probe: 'Probe', proposal: 'Suggest plan', taught: 'Teach', quiz: 'Quiz me' }
      composer.append(
        muted(probe ? 'Answer above or go straight to an explanation.' : memory.reason),
        div(
          'actions',
          ...[next, ...Object.keys(choices).filter((k) => k !== next)].map((k) =>
            button(choices[k], () => ask(k), k === next ? 'primary' : ''),
          ),
        ),
        info(
          'Agent buttons save your draft and send recent lesson activity, reading excerpts and relevant past answers to ' +
            home.agent +
            '. Save alone stays local.',
        ),
      )
    }
  }
  content.append(composer)
  const aside = el(
    'aside',
    '',
    eyebrow('Lesson plan'),
    ...view.nodes.map((n) =>
      link(
        lessonLink(id, n.id, head),
        'node ' + (n.id === selected ? 'chosen' : ''),
        n.title,
        n.needs.length ? info('After ' + n.needs.join(', ')) : null,
      ),
    ),
    heading('Your evidence'),
    body(memory.label),
    ...memory.probes.map((p) =>
      el('details', '', el('summary', '', date(p.at) + ' · ' + p.question), body(p.response)),
    ),
    ...memory.attempts.map((a) =>
      info((a.correct ? 'Correct' : 'Revisit') + ' · ' + date(a.at) + ' · ' + a.question + ' '),
    ),
    link('#atlas/' + id, 'item', 'View in Atlas ↗'),
    link('#explore', 'item', 'Find a reading ↗'),
  )
  return div('', link('#lesson', 'eyebrow', '← Lessons'), title(view.goal), div('columns', content, aside))
}
function graph(view, byKey) {
  const positions = new Map()
  const levels = new Map()
  const nodes = new Map(view.nodes.map((n) => [n.id, n]))
  function depth(n) {
    if (!levels.has(n.id))
      levels.set(n.id, n.needs.length ? 1 + Math.max(...n.needs.map((id) => depth(nodes.get(id)))) : 0)
    return levels.get(n.id)
  }
  const columns = []
  for (const n of view.nodes) (columns[depth(n)] ??= []).push(n)
  const height = Math.max(180, ...columns.map((c) => c.length * 95))
  const width = Math.max(570, columns.length * 215)
  const image = svg('svg', {
    viewBox: '0 0 ' + width + ' ' + height,
    role: 'group',
    'aria-label': 'Prerequisites from left to right',
  })
  for (const [i, column] of columns.entries()) {
    column.forEach((n, j) =>
      positions.set(n.id, {
        x: (width * (i + 0.5)) / columns.length,
        y: (height * (j + 0.5)) / column.length,
      }),
    )
  }
  for (const n of view.nodes) {
    const { x, y } = positions.get(n.id)
    for (const need of n.needs) {
      const p = positions.get(need)
      const mid = (x + p.x) / 2
      image.append(
        svg('path', {
          d:
            'M ' +
            (p.x + 14) +
            ' ' +
            p.y +
            ' C ' +
            mid +
            ' ' +
            p.y +
            ' ' +
            mid +
            ' ' +
            y +
            ' ' +
            (x - 14) +
            ' ' +
            y +
            ' m -5 -4 l 5 4 -5 4',
        }),
      )
    }
  }
  for (const n of view.nodes) {
    const { x, y } = positions.get(n.id)
    const evidence = byKey.get(n.key)
    const a = svg('a', { href: lessonLink(view.lesson, n.id) })
    const name = svg('text', { x, y: y + 32, 'text-anchor': 'middle' })
    name.textContent = n.title.length > 26 ? n.title.slice(0, 25) + '…' : n.title
    const tip = svg('title')
    tip.textContent = n.title + ' · ' + evidence.label
    a.append(
      tip,
      svg('circle', {
        cx: x,
        cy: y,
        r: 10,
        fill: '#f4936f',
        'fill-opacity': evidence.light,
        stroke: evidence.taught ? 'white' : '#888',
        'stroke-width': evidence.taught ? 2 : 1,
      }),
      name,
    )
    image.append(a)
  }
  return div('map', image)
}

async function atlas(id) {
  if (!home.lessons.length)
    return div(
      '',
      title('Atlas'),
      muted('Your first lesson or saved reading will appear here.'),
      link('#home', 'accent', 'Start learning →'),
    )
  if (home.lessons.some((l) => l.conflict))
    return div(
      '',
      title('Atlas'),
      muted(
        'Your workspace has diverging lesson histories. Open a specific copy in Lessons to review it. The map is paused to avoid double counting.',
      ),
      saved(),
    )
  const { nodes } = await api('atlas')
  const byKey = new Map(nodes.map((n) => [n.key, n]))
  const view = await api('resume', { lesson: id || home.lessons[0].lesson })
  const select = el('select', '', ...home.lessons.map((l) => option(l.goal, l.lesson)))
  select.ariaLabel = 'Goal'
  select.value = view.lesson
  select.onchange = () => (location.hash = '#atlas/' + select.value)
  const details = div('')
  for (const node of view.nodes) {
    const ev = byKey.get(node.key)
    details.append(
      item(
        lessonLink(view.lesson, node.id),
        node.title,
        [ev.read ? 'Read' : '', ev.taught ? 'Taught' : '', ev.label, ev.checks + ' checks']
          .filter(Boolean)
          .join(' · '),
      ),
    )
    if (home.catalog?.some((p) => p.key === node.key))
      details.append(link(pageLink(node.key), 'accent', device ? 'Open reading ↗' : 'Read in Symposium ↗'))
  }
  return div(
    '',
    eyebrow('Personal map'),
    title('Atlas'),
    select,
    graph(view, byKey),
    muted(
      'Arrows lead from foundations to the ideas that use them. A white outline keeps track of teaching. Brightness estimates recall and can fade. Open any point to return to the lesson.',
    ),
    details,
  )
}

function copyInstaller(page) {
  const button = page.querySelector('[data-copy-install]')
  const field = page.querySelector('[data-instructions]')
  const notice = page.querySelector('[data-copy-result]')
  field.value =
    'Install Learn for me on this device. For a phone or a browser install, open https://judzos.github.io/claude-learn/app/ and guide me through Add to Home Screen or Install app. For Linux, use the official release https://github.com/judzos/claude-learn/releases/tag/learn-v0.1.0 and download learn-linux.tar.gz plus learn-linux.tar.gz.sha256 into a new temporary folder. Verify the archive with sha256sum -c learn-linux.tar.gz.sha256 before extracting. Inspect the installer and check Node 24+, Python 3, PyGObject, GTK 3 and WebKitGTK 4.1. From the extracted learn folder run sh workspace/linux/install.sh, then ~/.local/bin/learn-workspace --check. Tell me how to launch it. Preserve existing lessons, settings and any existing installation. Stop if verification fails. Never request passwords or API keys.'
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(field.value)
    } catch {
      field.parentElement.open = true
      field.focus()
      field.select()
      try {
        if (!document.execCommand('copy')) throw Error()
      } catch {
        notice.textContent = 'Instructions selected. Use Copy, then paste into your agent.'
        return
      }
    }
    notice.textContent = 'Copied. Paste these instructions into your agent.'
  }
  return page
}

async function render(scroll = false) {
  const version = ++route
  const [tab, id, node, head] = location.hash.slice(1).split('/')
  if (!busy) status.textContent = ''
  let page
  try {
    if (tab === 'lesson') page = await lesson(id, node, head, version)
    else if (tab === 'explore') page = explore(id)
    else if (tab === 'page') page = await reading(decodeURIComponent(id))
    else if (tab === 'atlas') page = await atlas(id)
    else if (tab === 'install' && device) page = copyInstaller(device.installPage())
    else if (tab === 'about')
      page = div(
        '',
        title('How Learn works'),
        heading('Start anywhere'),
        body(
          'Bring a question to Lessons or find a work through Explore. Follow a link, save a reading and explain an idea in your own words. Your lesson holds the history.',
        ),
        heading('Pick up where you stopped'),
        body(
          'Atlas separates the path you covered from what you might still recall. Earlier answers guide the next step. A new idea may need a probe. You can always skip it.',
        ),
        heading('Keep your own library'),
        body(
          'Your files stay in ' +
            home.folder +
            '. Reading and saving notes work independently of an agent. Use an agent button to send context. Source records preserve attribution. Check claims against the original works.',
        ),
      )
    else page = start()
    if (version !== route) return
    main.replaceChildren(page)
    document
      .querySelectorAll('nav a')
      .forEach((a) =>
        a.classList.toggle('active', a.hash === '#' + (tab === 'page' ? 'explore' : tab || 'home')),
      )
    if (scroll || (tab === 'lesson' && id)) $('#composer')?.scrollIntoView({ block: 'end' })
    else window.scrollTo(0, 0)
  } catch (e) {
    error(e)
    main.replaceChildren(link('#home', 'accent', 'Return home'))
  }
}
try {
  await refresh()
  window.addEventListener('hashchange', () => render())
  await render()
} catch (e) {
  error(e)
}
