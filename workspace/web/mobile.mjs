import { deviceStore, indexedStorage } from './device.mjs'
import { library, quizFor } from './library.mjs'
import { actions } from '../actions.mjs'

const db = deviceStore(indexedStorage())
let prompt
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  prompt = event
  const button = document.querySelector('#install-now')
  if (button) button.hidden = false
})
window.addEventListener('appinstalled', () => {
  prompt = null
  const button = document.querySelector('#install-now')
  if (button) button.hidden = true
})
if ('serviceWorker' in navigator)
  navigator.serviceWorker.register('./sw.js').catch(() => {
    document.querySelector('#status').textContent = 'Offline installation failed. Reconnect and reload.'
  })

function installPage() {
  const page = document.querySelector('#download').content.firstElementChild.cloneNode(true)
  const install = page.querySelector('#install-now')
  install.hidden = !prompt
  install.onclick = async () => {
    if (!prompt) return
    await prompt.prompt()
    prompt = null
    install.hidden = true
  }
  const outcome = page.querySelector('output')
  page.querySelector('#backup').onclick = async () => {
    try {
      const file = new Blob([JSON.stringify(await db.backup())], { type: 'application/json' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(file)
      a.download = 'learn-' + new Date().toISOString().slice(0, 10) + '.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 60000)
    } catch (e) {
      outcome.textContent = e.message
    }
  }
  page.querySelector('input').onchange = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    try {
      const data = JSON.parse(await file.text())
      await db.restore(data)
      location.replace('./#lesson')
      location.reload()
    } catch (e) {
      outcome.textContent = e.message
    }
  }
  return page
}

globalThis.learnDevice = {
  dispatch: actions(db, { folder: 'this browser on this device', library }),
  installPage,
  quizFor,
  async check({ lesson, node, head }) {
    const view = await db.resume(lesson, head)
    const quiz = quizFor(view.nodes.find((n) => n.id === node)?.key)
    if (!quiz) throw Error('No starter quiz for this topic.')
    return db.append(lesson, head, { ...quiz, node })
  },
}
