import '@fontsource/ibm-plex-sans/latin-400.css'
import '@fontsource/ibm-plex-sans/latin-500.css'
import '@fontsource/ibm-plex-sans/latin-600.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import './style.css'
import { elapsed, failures, settle, stages, start, type Outcome } from './game.ts'
import { challenges } from './challenges.ts'

const icon = (path: string, size = 20) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`
const check = icon('<path d="m5 12 4 4L19 6"/>', 14)
const shield = icon('<path d="M12 3 4.5 6v5.2c0 4.2 2.6 7.5 7.5 9.8 4.9-2.3 7.5-5.6 7.5-9.8V6z"/><path d="m8.5 12 2.3 2.3 4.8-5"/>', 23)
const lock = icon('<rect x="6" y="11" width="12" height="9" rx="2"/><path d="M9 11V8a3 3 0 0 1 6 0v3m-3 4v1"/>', 15)
const number = (value: number) => String(value).padStart(2, '0')

const app = document.getElementById('app')
if (!app) throw new Error('Missing app root')

app.innerHTML = `
  <header class="topbar"><div class="frame topbar-inner">
    <div class="brand"><span class="brand-mark">${shield}</span><div><strong>Humanity Check</strong><span>Verification Services</span></div></div>
    <span class="system"><i></i> System online</span>
  </div></header>
  <main class="frame">
    <section class="intro">
      <div class="portal-label">SECURITY CHECKPOINT</div>
      <h1>Human verification</h1>
      <p>Complete the checks below to verify that you are human.</p>
    </section>
    <div class="layout">
      <section class="card" aria-labelledby="challenge-title">
        <div class="card-top"><span id="check-number"></span><span id="stage-status" class="status"></span></div>
        <div class="card-body">
          <h2 id="challenge-title" tabindex="-1"></h2>
          <p id="instruction"></p>
          <div id="challenge"></div>
          <p id="feedback" role="status"></p>
        </div>
        <div class="card-bottom"><span>${lock} Verification session</span><span id="attempts"></span></div>
      </section>
      <aside class="sidebar" aria-label="Session progress">
        <div class="progress-header"><h2>Verification progress</h2><span id="completed"></span></div>
        <div class="segments" id="segments" aria-hidden="true"></div>
        <ol class="stage-list" id="stage-list"></ol>
        <div class="metrics"><div><span>Elapsed time</span><strong id="elapsed">00:00</strong></div><div><span>Failed attempts</span><strong id="failures">0</strong></div></div>
      </aside>
    </div>
  </main>
  <footer class="frame footer"><span>Humanity Check · Verification Services</span><span>PROTOCOL HC-12</span></footer>`

function element(id: string) {
  const node = document.getElementById(id)
  if (!node) throw new Error('Missing element: ' + id)
  return node
}

const title = element('challenge-title')
const challenge = element('challenge')
const feedback = element('feedback')
let game = start(performance.now())
let scope = new AbortController()

function updateTime() {
  const seconds = Math.floor(elapsed(game, performance.now()) / 1000)
  element('elapsed').textContent = number(Math.floor(seconds / 60)) + ':' + number(seconds % 60)
}

function updateAttempts() {
  element('failures').textContent = String(failures(game))
  element('attempts').textContent = game.kind === 'checking' ? 'Attempts ' + game.attempts[game.stage] : 'Checks passed 12'
}

function render(moveFocus = false) {
  scope.abort()
  scope = new AbortController()
  const signal = scope.signal
  const verified = game.kind === 'verified'
  const active = game.kind === 'checking' ? game.stage : stages.length
  element('completed').textContent = number(active) + ' / ' + stages.length
  element('segments').innerHTML = stages.map((_, index) => `<i class="${index < active ? 'done' : index === active ? 'current' : ''}"></i>`).join('')
  element('stage-list').innerHTML = stages.map((stage, index) => `
    <li class="${index < active ? 'done' : index === active ? 'current' : ''}" ${index === active ? 'aria-current="step"' : ''}>
      <span class="step-number">${index < active ? check : number(index + 1)}</span><span>${stage.name}</span>
    </li>`).join('')
  element('check-number').textContent = verified ? 'SESSION COMPLETE' : 'CHECK ' + number(active + 1) + ' / ' + stages.length
  element('stage-status').textContent = verified ? 'Verified' : 'In progress'
  feedback.textContent = ''
  updateAttempts()
  updateTime()

  if (verified) {
    title.textContent = 'Humanity verified'
    element('instruction').textContent = 'All twelve checks passed. Your verification is complete.'
    challenge.innerHTML = `<div class="success-mark">${shield}</div><button class="primary" type="button">Start a new session</button>`
    challenge.querySelector('button')?.addEventListener('click', () => {
      game = start(performance.now())
      render(true)
    }, { signal })
  } else {
    const stage = stages[active]
    title.textContent = stage.title
    element('instruction').textContent = stage.instruction
    const report = (outcome: Outcome) => {
      if (signal.aborted) return
      game = settle(game, outcome, performance.now())
      if (game.kind === 'verified' || outcome.kind === 'pass') render(true)
      else {
        feedback.textContent = game.feedback
        updateAttempts()
      }
    }
    challenges[stage.kind]({
      root: challenge,
      signal,
      pass: () => report({ kind: 'pass' }),
      fail: (message) => report({ kind: 'fail', feedback: message }),
      clear: () => { feedback.textContent = '' },
    })
  }

  if (moveFocus) title.focus({ preventScroll: true })
}

render()
window.setInterval(updateTime, 250)
