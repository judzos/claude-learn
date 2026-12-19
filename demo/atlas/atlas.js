;(() => {
  const root = document.getElementById('recall-map')
  const get = (selector) => root.querySelector(selector)
  const paper = 'Radford et al. · Language Models are Unsupervised Multitask Learners'
  const chapter = 'Grant Sanderson · Transformers, the tech behind LLMs'
  const attention = 'Grant Sanderson · Attention in transformers, step-by-step'
  // This is one proposed learning path, not a diagram of a forward pass.
  // needs connects lesson goals. uses is the narrower list a question tests.
  const topics = [
    {
      name: 'Vectors',
      xy: [12, 19],
      mobile: [21, 10],
      needs: [],
      source: chapter,
      q: 'Which object can represent a direction in a space?',
      choices: ['A vocabulary size', 'A vector'],
      answer: 1,
      why: 'A vector can represent a direction and a magnitude.',
    },
    {
      name: 'Tokenization',
      xy: [12, 70],
      mobile: [77, 10],
      needs: [],
      source: paper,
      q: 'Does a tokenizer always assign one ID per word?',
      choices: ['No, a word can span several tokens', 'Yes, precisely one'],
      answer: 0,
      why: 'The vocabulary may contain just parts of a word.',
    },
    {
      name: 'Embeddings',
      xy: [32, 41],
      mobile: [32, 32],
      needs: [0, 1],
      source: chapter,
      uses: [0],
      q: 'Two tokens have the same ID. Before adding position or context, which vectors do they receive?',
      choices: ['Two different vectors', 'The same learned vector'],
      answer: 1,
      why: 'The ID selects a row of the embedding table. Context enters later.',
    },
    {
      name: 'Causal mask',
      xy: [45, 76],
      mobile: [79, 37],
      needs: [1],
      source: attention,
      q: 'At position five, which positions can GPT-2 attend to?',
      choices: ['Positions one through five', 'Every position in the full training example'],
      answer: 0,
      why: 'The mask prevents the model from looking ahead at later tokens.',
    },
    {
      name: 'Self-attention',
      xy: [54, 27],
      mobile: [37, 55],
      needs: [2, 3],
      source: attention,
      uses: [2],
      q: 'The token “bank” starts with the same embedding in two phrases. What can make its representation differ?',
      choices: ['The ID picks a new row for each meaning', 'Attention mixes in different context'],
      answer: 1,
      why: 'The same token starts from one lookup vector. Attention can incorporate different information from preceding tokens.',
    },
    {
      name: 'Transformer blocks',
      xy: [69, 64],
      mobile: [76, 66],
      needs: [4],
      source: chapter,
      uses: [4],
      q: 'Which part of a transformer block moves information between token positions?',
      choices: ['Self-attention', 'The per-position feed-forward network'],
      answer: 0,
      why: 'Attention can combine information across positions. The feed-forward network acts on each position separately.',
    },
    {
      name: 'Next-token prediction',
      xy: [87, 32],
      mobile: [36, 84],
      needs: [5],
      source: paper,
      q: 'After generating a token, what does the model condition its next prediction on?',
      choices: ['Only the original prompt', 'The prompt plus all generated tokens so far'],
      answer: 1,
      why: 'The generated token becomes part of the input for the next step.',
    },
  ]
  const history = [
    ...[0, 1, 2, 4, 5].map((id) => ({ id, day: -32, kind: 'read' })),
    ...[0, 1, 2, 3, 4].map((id) => ({ id, day: -30, kind: 'taught' })),
    ...[
      [0, -30],
      [1, -30],
      [2, -23],
      [0, -19],
      [1, -15],
      [4, -9],
      [0, -5],
      [1, -2],
      [2, -1],
    ].map(([id, day]) => ({ id, day, kind: 'check', correct: true, sure: true })),
  ]
  let selected = 4,
    day = 0,
    mode = 'recall',
    attempts = [],
    quiz = false,
    choice = null,
    verdict = ''
  const events = () => history.concat(attempts)
  const evidence = (id) => recallState(events(), id, day)
  const intensity = (s) => (mode === 'coverage' ? (s.taught ? 1 : s.read ? 0.32 : 0) : s.light)
  const panel = get('aside')
  const plot = get('.plot')
  const canvas = get('canvas')
  const marks = topics.map((t, i) => {
    const b = document.createElement('button')
    b.dataset.id = i
    b.innerHTML = '<span>' + t.name + '</span>'
    get('.points').append(b)
    return b
  })

  // Deterministic filaments and point clouds hold their shape as time moves.
  function draw() {
    const w = plot.clientWidth,
      h = plot.clientHeight
    if (!w || !h) return
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = w * ratio
    canvas.height = h * ratio
    const ctx = canvas.getContext('2d')
    ctx.scale(ratio, ratio)
    const light = getComputedStyle(root).color
    const rust = getComputedStyle(get('aside .tag')).color
    let seed = 1943
    const rnd = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    const small = root.clientWidth <= 540
    const points = topics.map((t, i) => {
      const [u, v] = small ? t.mobile : t.xy
      const r = (i === 4 ? 42 : [0, 2, 5].includes(i) ? 29 : 21) * (small ? 0.71 : 1)
      const s = evidence(i)
      const mark = marks[i]
      mark.style.left = u + '%'
      mark.style.top = v + '%'
      mark.style.setProperty('--r', r + 5 + 'px')
      mark.setAttribute('aria-pressed', String(i === selected))
      mark.setAttribute('aria-label', t.name + ', ' + (mode === 'recall' ? s.label : coverage(s)))
      return [(u * w) / 100, (v * h) / 100, r, intensity(s)]
    })
    ctx.fillStyle = light
    for (let x = 12; x < w; x += 24)
      for (let y = 12; y < h; y += 24) {
        ctx.globalAlpha = 0.13
        ctx.fillRect(x, y, 1, 1)
      }
    topics.forEach((t, i) =>
      t.needs.forEach((j) => {
        const [x, y, r] = points[j],
          [X, Y, R] = points[i]
        const dx = X - x,
          dy = Y - y,
          related = i === selected || j === selected
        ctx.strokeStyle = light
        for (let n = 0; n < 84; n++) {
          const a = (rnd() - 0.5) * r,
            b = (rnd() - 0.5) * R
          ctx.lineWidth = 0.45
          ctx.globalAlpha = (related ? 0.21 : 0.12) * rnd()
          ctx.beginPath()
          ctx.moveTo(x + a * 0.56, y + a)
          ctx.bezierCurveTo(
            x + dx * 0.5 + a,
            y + dy * 0.08 + b * 1.7,
            X - dx * 0.45 + b,
            Y - dy * 0.05 + a * 1.6,
            X + b * 0.52,
            Y + b,
          )
          ctx.stroke()
        }
        const angle = Math.atan2(dy, dx)
        ctx.save()
        ctx.translate((x + X) / 2 + dx * 0.019, (y + Y) / 2 + dy * 0.01)
        ctx.rotate(angle)
        ctx.globalAlpha = related ? 0.98 : 0.56
        ctx.lineWidth = 1.4
        ctx.strokeStyle = related ? rust : light
        ctx.beginPath()
        ctx.moveTo(-4, -4)
        ctx.lineTo(1, 0)
        ctx.lineTo(-4, 4)
        ctx.stroke()
        ctx.restore()
      }),
    )
    points.forEach(([x, y, r, level], i) => {
      const active = i === selected
      ctx.save()
      ctx.translate(x, y)
      ctx.fillStyle = light
      ctx.globalAlpha = 0.43
      ctx.lineWidth = 0.7
      ctx.strokeStyle = light
      ctx.beginPath()
      ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2)
      ctx.stroke()
      for (let k = 0; k < r * 72; k++) {
        const u = rnd() * 2 - 1,
          a = rnd() * Math.PI * 2,
          v = Math.sqrt(1 - u * u)
        const rad = r * (0.72 + 0.14 * Math.cos(3 * a + u * 4 + i) + 0.24 * rnd())
        const sx = v * Math.cos(a) * rad,
          sy = u * rad
        const d = 0.4 + rnd() * 0.85
        const alpha = (0.12 + 0.87 * rnd()) * (0.36 + 0.64 * Math.sin(2 * a + u * 5) ** 2)
        ctx.globalAlpha = level === 0 ? 0 : Math.min(1, alpha * (0.18 + level * 1.95))
        ctx.fillRect(sx, sy, d, d)
      }
      if (active) {
        ctx.strokeStyle = rust
        ctx.lineWidth = 1.4
        ctx.globalAlpha = 1
        for (let n = 0; n < 4; n++) {
          ctx.rotate(Math.PI / 2)
          ctx.beginPath()
          ctx.moveTo(r + 5, 0)
          ctx.lineTo(r + 12, 0)
          ctx.stroke()
        }
      }
      ctx.restore()
    })
  }

  const coverage = (s) => (s.taught ? 'Taught' : s.read ? 'Read only' : 'Not taught')
  const age = (n) => (n === 0 ? 'today' : n === 1 ? '1 day ago' : n + ' days ago')
  function details() {
    const t = topics[selected],
      s = evidence(selected)
    const top =
      '<div class="tag">' + (mode === 'coverage' ? coverage(s) : s.label) + '</div><h2>' + t.name + '</h2>'
    if (quiz) {
      panel.innerHTML =
        '<div class="tag">Quick check · Today</div><h3>' +
        t.q +
        '</h3><div class="quiz">' +
        t.choices
          .map(
            (text, i) =>
              '<button class="choice" data-pick="' +
              i +
              '" aria-pressed="' +
              (choice === i) +
              '">' +
              text +
              '</button>',
          )
          .join('') +
        '</div><div class="secondary">How sure are you?</div><div class="actions">' +
        ['Guessing', 'Confident']
          .map(
            (text, i) =>
              '<button class="choice" data-submit="' +
              i +
              '" ' +
              (choice === null ? 'disabled' : '') +
              '>' +
              text +
              '</button>',
          )
          .join('') +
        '</div><button data-cancel>Back to map</button>'
      return
    }
    const count = s.checks.length
    const description = s.last
      ? (s.last.correct ? 'Answered correctly ' : 'Missed a check ') +
        age(s.days) +
        '. ' +
        count +
        (count === 1 ? ' check' : ' checks') +
        ' on record.'
      : s.taught
        ? 'Covered in a lesson. No answer recorded yet.'
        : s.read
          ? 'You opened the reading. Recall is still untested.'
          : 'This step is ahead of you in the sample plan.'
    const evidenceText = s.support
      ? 'You used this idea again in a later problem. That slows its fading here.'
      : s.last
        ? 'The estimate fades with time. A fresh explanation can update it.'
        : ''
    const links = (ids, label) =>
      ids.length
        ? '<div class="links"><span class="muted">' +
          label +
          '</span>' +
          ids.map((id) => '<button data-id="' + id + '">' + topics[id].name + '</button>').join('') +
          '</div>'
        : ''
    const above = topics.flatMap((n, j) => (n.needs.includes(selected) ? [j] : []))
    panel.innerHTML =
      top +
      '<p>' +
      description +
      '</p>' +
      (verdict
        ? '<p class="secondary">' + verdict + '</p>'
        : evidenceText
          ? '<p class="secondary muted">' + evidenceText + '</p>'
          : '') +
      links(t.needs, 'Builds on') +
      links(above, 'Leads to') +
      '<p class="source">' +
      t.source +
      '</p><button class="primary" data-check>Check recall today <span>↗</span></button>'
  }
  function render() {
    const slider = get('#days')
    slider.value = String(day)
    const time = day ? 'In ' + day + (day === 1 ? ' day' : ' days') : 'Today'
    get('output').textContent = time
    slider.setAttribute('aria-valuetext', time)
    slider.disabled = quiz
    get('[data-today]').disabled = quiz
    root
      .querySelectorAll('[data-mode]')
      .forEach((b) => b.setAttribute('aria-pressed', String(mode === b.dataset.mode)))
    get('.legend').innerHTML = (
      mode === 'recall' ? ['Unexplored', 'Weak evidence', 'Strong recall'] : ['Not taught', 'Read', 'Taught']
    )
      .map((s, i) => '<span><i class="' + ['', 'mid', 'high'][i] + '"></i>' + s + '</span>')
      .join('')
    details()
    draw()
  }
  function save() {
    const state = { selected, day, mode, attempts }
    window.openai
      ?.setWidgetState?.({ modelContent: null, privateContent: { atlasRecall: state } })
      ?.catch(() => {})
  }
  function restore(snapshot) {
    const v = snapshot?.privateContent?.atlasRecall
    if (!v || !Number.isInteger(v.selected) || !topics[v.selected]) return
    selected = v.selected
    day = Number.isInteger(v.day) && v.day >= 0 && v.day <= 60 ? v.day : 0
    mode = v.mode === 'coverage' ? 'coverage' : 'recall'
    attempts = Array.isArray(v.attempts)
      ? v.attempts
          .filter(
            (e) =>
              e &&
              Number.isInteger(e.id) &&
              topics[e.id] &&
              e.day === 0 &&
              e.kind === 'check' &&
              typeof e.correct === 'boolean' &&
              typeof e.sure === 'boolean',
          )
          .slice(-50)
          .map((e) => ({
            id: e.id,
            kind: 'check',
            day: 0,
            correct: e.correct,
            sure: e.sure,
            uses: topics[e.id].uses || [],
          }))
      : []
  }
  root.addEventListener('click', (evt) => {
    const b = evt.target.closest('button')
    if (!b) return
    const d = b.dataset
    if ('about' in d) {
      const intro = get('.intro')
      intro.hidden = !intro.hidden
      b.setAttribute('aria-expanded', String(!intro.hidden))
      b.querySelector('span').textContent = intro.hidden ? '+' : '−'
      return
    }
    verdict = ''
    if ('pick' in d) {
      choice = Number(d.pick)
      panel.querySelectorAll('[data-pick]').forEach((p) => p.setAttribute('aria-pressed', String(p === b)))
      panel.querySelectorAll('[data-submit]').forEach((p) => (p.disabled = false))
      return
    }
    if ('submit' in d && quiz && choice !== null) {
      const t = topics[selected],
        correct = t.answer === choice,
        sure = d.submit === '1'
      attempts.push({ id: selected, kind: 'check', day: 0, correct, sure, uses: t.uses || [] })
      attempts = attempts.slice(-50)
      verdict = (correct ? 'Correct. ' : 'Try this distinction. ') + t.why
      if (correct && sure && t.uses && evidence(t.uses[0]).support)
        verdict += ' This also reinforced ' + topics[t.uses[0]].name.toLowerCase() + '.'
    }
    quiz = 'check' in d
    choice = null
    if (quiz) {
      day = 0
      mode = 'recall'
    }
    if ('today' in d) day = 0
    if (d.mode) mode = d.mode
    if (d.id !== undefined) selected = Number(d.id)
    render()
    save()
  })
  get('#days').oninput = (e) => {
    day = Number(e.target.value)
    verdict = ''
    render()
  }
  get('#days').onchange = save
  restore(window.openai?.widgetState)
  render()
  new ResizeObserver(draw).observe(plot)
  window.addEventListener('openai:set_globals', (e) => {
    const w = e.detail?.globals?.widgetState
    if (
      w?.privateContent?.atlasRecall &&
      JSON.stringify(w.privateContent.atlasRecall) !== JSON.stringify({ selected, day, mode, attempts })
    ) {
      restore(w)
      quiz = false
      verdict = ''
      render()
    }
  })
})()
