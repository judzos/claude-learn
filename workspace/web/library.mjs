// Original study prompts for the public offline edition. Never bundle a user's vault.
const lessons = [
  {
    field: 'machine-learning',
    slug: 'attention',
    title: 'Why context changes a token',
    work: {
      author: 'Grant Sanderson',
      title: 'Attention in transformers, step-by-step',
      url: 'https://www.3blue1brown.com/lessons/attention/',
    },
    body: 'Imagine reading “a wooden bat” and “a flying bat.” Suppose the tokenizer assigns the same ID to both occurrences of “bat.” A lookup by that ID alone gives the same starting vector.\n\nAttention can mix in information from the surrounding tokens. The representation can now depend on whether “wooden” or “flying” came before it.\n\nWhich part of this process needs information about other positions?',
    question: 'Which operation can distinguish the two uses of the same token at the same position?',
    choices: ['Looking up its token ID alone', 'Attending to earlier words'],
    correct: 1,
    explanation:
      'The ID selects the same row. The earlier words differ, so their contributions through attention can differ.',
  },
  {
    field: 'philosophy',
    slug: 'cave',
    title: 'What can a shadow tell you?',
    work: {
      author: 'Plato',
      title: 'The Republic, Book VII · translated by Benjamin Jowett',
      url: 'https://www.gutenberg.org/files/1497/1497-h/1497-h.htm',
    },
    body: 'In Plato’s cave, prisoners have spent their lives watching shadows. The objects and light producing the display are behind them. One prisoner turns around and begins to understand what produced those familiar shapes.\n\nImagine two different objects that cast the same circular shadow. How much can a perfect prediction of that shadow tell you about which object is there?',
    question: 'What can the circular shadow alone establish?',
    choices: ['The outline seen from this angle', 'The object must be a sphere'],
    correct: 0,
    explanation:
      'A disc and a sphere can both cast circular shadows. A second angle could give you evidence that the first view lacks.',
  },
  {
    field: 'mathematics',
    slug: 'rates',
    title: 'What does a rate measure?',
    work: {
      author: 'Silvanus P. Thompson',
      title: 'Calculus Made Easy, Chapter I',
      url: 'https://www.gutenberg.org/files/33283/33283-h/33283-h.htm',
    },
    body: 'Record the height of a rising balloon every second. A change in height tells you how far it climbed. Divide that change by the time interval and you have its average vertical speed over the interval.\n\nFor a smoothly rising balloon, narrowing the interval around one instant lets you investigate the rate at that instant. Thompson introduces differential notation by comparing small changes.',
    question:
      'A balloon rises six metres in three seconds. Which quantity describes its average rate of ascent?',
    choices: ['Six metres', 'Three seconds', 'Two metres per second'],
    correct: 2,
    explanation: 'Divide the change in height by elapsed time. The units of the ratio are metres per second.',
  },
]
const pages = lessons.map((l) => ({
  key: 'starter/' + l.slug,
  title: l.title,
  field: l.field,
  type: 'concepts',
  authors: l.work.author,
  works: [l.work],
  body: l.body,
  links: [],
  backlinks: [],
}))
export const library = {
  catalog: pages,
  skipped: 0,
  get(key) {
    const page = pages.find((p) => p.key === key)
    if (!page) throw Error('This reading is only available in the original library.')
    return page
  },
}
export function quizFor(key) {
  const lesson = lessons.find((l) => 'starter/' + l.slug === key)
  if (!lesson) return
  return {
    kind: 'quiz',
    question: lesson.question,
    options: lesson.choices.map((label, i) => ({ label, value: String(i) })),
    correctAnswer: String(lesson.correct),
    explanation: lesson.explanation,
  }
}
