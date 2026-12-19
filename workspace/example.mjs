// Run with a new folder. This never imports an existing vault or contacts an agent.
import { createWorkspace } from './store.mjs'

if (!process.argv[2]) throw new Error('Provide a new folder for the sample workspace.')
const app = await createWorkspace(process.argv[2])
let state = await app.start({
  goal: 'Explain how context affects a token',
  plan: 'graph TD\nids[Token IDs] --> emb[Embeddings] --> att[Self-attention]',
  concepts: {
    emb: 'sections/machine-learning/concepts/embedding',
    att: 'sections/machine-learning/concepts/self-attention',
  },
})

async function record(event) {
  state = await app.append(state.lesson, state.head, event)
}

await record({
  kind: 'read',
  node: 'emb',
  source: {
    author: 'Grant Sanderson',
    title: 'Attention in transformers, step-by-step',
    url: 'https://www.3blue1brown.com/lessons/attention/',
  },
})
await record({
  kind: 'taught',
  node: 'emb',
  reading: state.head,
  text: 'A token ID selects a vector from the embedding table.',
})
await record({ kind: 'note', node: 'emb', text: 'Does the same ID always start with the same vector?' })
await record({
  kind: 'quiz',
  node: 'emb',
  question: 'The same token ID occurs twice. What does the initial token lookup return?',
  options: [
    { label: 'The same row', value: 'a' },
    { label: 'Two different rows', value: 'b' },
  ],
  correctAnswer: 'a',
  explanation: 'The lookup uses the ID alone.',
})
await record({
  kind: 'answer',
  questionId: state.pending.id,
  picked: [1],
  confidence: 90,
  thinking: 'The token ID selects a row before the model uses context.',
})
await record({
  kind: 'quiz',
  node: 'att',
  uses: ['emb'],
  question: 'What can change the representation of the same token in two contexts?',
  options: [
    { label: 'The initial token lookup', value: 'a' },
    { label: 'Self-attention', value: 'b' },
  ],
  correctAnswer: 'b',
  explanation: 'Attention can combine information from different preceding tokens.',
})
console.log(JSON.stringify(state, null, 2))
