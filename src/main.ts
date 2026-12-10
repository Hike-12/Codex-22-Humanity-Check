import './style.css'
import { elapsed, failures, settle, stages, start, type Game, type Outcome } from './game.ts'
import { challenges } from './challenges.ts'
import { createAudio, vibrate } from './audio.ts'
import { rank, readCertificate, retrySymbols, retryTier, saveCertificate, shareResult, timeLabel, totalFails, type Certificate } from './certificate.ts'

const icon = (path: string, size = 20) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`
const check = icon('<path d="m5 12 4 4L19 6"/>', 14)
const shield = icon('<path d="M12 3 4.5 6v5.2c0 4.2 2.6 7.5 7.5 9.8 4.9-2.3 7.5-5.6 7.5-9.8V6z"/><path d="m8.5 12 2.3 2.3 4.8-5"/>', 23)
const lock = icon('<rect x="6" y="11" width="12" height="9" rx="2"/><path d="M9 11V8a3 3 0 0 1 6 0v3m-3 4v1"/>', 15)
const speaker = icon('<path d="M11 5 6 9H3v6h3l5 4z"/><path class="sound-waves" d="M15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/><path class="sound-muted" d="m16 10 4 4m0-4-4 4"/>', 16)
const copy = icon('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M5 16H4a1 1 0 0 1-1-1V5a2 2 0 0 1 2-2h10a1 1 0 0 1 1 1v1"/>', 16)
const number = (value: number) => String(value).padStart(2, '0')

function element(id: string) {
  const node = document.getElementById(id)
  if (!node) throw new Error('Missing element: ' + id)
  return node
}

element('app').innerHTML = `
  <header class="topbar"><div class="frame topbar-inner">
    <div class="brand"><span class="brand-mark">${shield}</span><div><strong>Humanity Check</strong><span>Verification Services</span></div></div>
    <div class="header-controls">
      <button id="sound" class="secondary sound-toggle" type="button" aria-pressed="false">${speaker}<span>Sound: off</span></button>
    </div>
  </div></header>
  <main class="frame">
    <section class="intro">
      <h1>Human verification</h1>
      <p>Complete twelve checks to verify your identity.</p>
    </section>
    <div class="layout">
      <section class="card" id="verification-card" aria-labelledby="challenge-title">
        <div class="card-top"><span id="check-number"></span><time id="elapsed" aria-label="Elapsed time">00:00.0</time></div>
        <div class="card-body" id="card-body">
          <h2 id="challenge-title" tabindex="-1"></h2>
          <p id="instruction"></p>
          <div id="challenge"></div>
          <p id="feedback" role="status"></p>
        </div>
        <div class="card-bottom"><span id="session-label">${lock} Verification session</span><span id="attempts"></span></div>
      </section>
      <aside class="sidebar" aria-label="Session progress">
        <div class="progress-header"><h2>Verification progress</h2><span id="completed"></span></div>
        <div class="segments" id="segments" aria-hidden="true"></div>
        <ol class="stage-list" id="stage-list"></ol>
        <div class="metrics"><span>Failed attempts</span><strong id="failures">0</strong></div>
        <button id="sidebar-practice" class="secondary sidebar-practice" type="button" hidden>Stage Select / Practice</button>
      </aside>
    </div>
  </main>
  <dialog id="practice-drawer" class="practice-drawer" aria-labelledby="practice-title">
    <div class="drawer-heading">
      <div><h2 id="practice-title">Stage Select / Practice</h2><p>Practice attempts are separate from your verification score.</p></div>
      <form method="dialog"><button class="secondary" aria-label="Close practice drawer" autofocus>${icon('<path d="m6 6 12 12M18 6 6 18"/>', 18)}</button></form>
    </div>
    <ol class="drawer-stages">${stages.map((stage, index) => `<li><button class="secondary" type="button" data-stage="${index}"><span class="step-number">${number(index + 1)}</span>${stage.name}</button></li>`).join('')}</ol>
  </dialog>`

type View = { kind: 'session' } | {
  kind: 'practice'
  stage: number
  pausedAt: number
  attempts: number
  status: 'playing' | 'passed'
}

const card = element('verification-card')
const cardBody = element('card-body')
const clock = element('elapsed')
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')
const title = element('challenge-title')
const instruction = element('instruction')
const challenge = element('challenge')
const feedback = element('feedback')
const sidebarPractice = element('sidebar-practice')
const drawer = element('practice-drawer')
if (!(drawer instanceof HTMLDialogElement)) throw new Error('Missing practice drawer')

const audio = createAudio()
const soundToggle = element('sound')
let soundEnabled = false
soundToggle.addEventListener('click', () => {
  soundEnabled = !soundEnabled
  soundToggle.setAttribute('aria-pressed', String(soundEnabled))
  const label = soundToggle.querySelector('span')
  if (label) label.textContent = soundEnabled ? 'Sound: on' : 'Sound: off'
  audio.setEnabled(soundEnabled)
})

let certificate = readCertificate()
let game: Game = certificate
  ? { kind: 'verified', startedAt: 0, finishedAt: certificate.milliseconds, attempts: certificate.attempts }
  : start(performance.now())
let view: View = { kind: 'session' }
let scope = new AbortController()

function updateTime() {
  const now = view.kind === 'practice' ? view.pausedAt : performance.now()
  const tenths = Math.floor(elapsed(game, now) / 100)
  const seconds = Math.floor(tenths / 10)
  clock.textContent = number(Math.floor(seconds / 60)) + ':' + number(seconds % 60) + '.' + (tenths % 10)
}

function updateAttempts() {
  element('failures').textContent = String(failures(game))
  element('attempts').textContent = view.kind === 'practice'
    ? 'Practice attempts ' + view.attempts
    : game.kind === 'checking' ? 'Attempts ' + game.attempts[game.stage] : 'Checks passed ' + stages.length
}

sidebarPractice.addEventListener('click', openDrawer)
drawer.addEventListener('click', (event) => {
  if (event.target === drawer) drawer.close()
  const button = event.target instanceof Element ? event.target.closest('button[data-stage]') : null
  if (!(button instanceof HTMLButtonElement) || !certificate) return
  const stage = Number(button.dataset.stage)
  if (!stages[stage]) return
  drawer.close()
  beginPractice(stage)
})

function openDrawer() {
  if (certificate && drawer instanceof HTMLDialogElement && !drawer.open) drawer.showModal()
}

function beginPractice(stage: number) {
  const pausedAt = view.kind === 'practice' ? view.pausedAt : performance.now()
  view = { kind: 'practice', stage, pausedAt, attempts: 0, status: 'playing' }
  render(true)
}

function exitPractice() {
  if (view.kind !== 'practice') return
  if (game.kind === 'checking') game = { ...game, startedAt: game.startedAt + performance.now() - view.pausedAt }
  view = { kind: 'session' }
  render(true)
}

function bindAction(selector: string, action: () => void, signal: AbortSignal) {
  challenge.querySelector(selector)?.addEventListener('click', action, { signal })
}

function renderCertificate(result: Certificate, signal: AbortSignal) {
  title.textContent = 'Verification Certificate'
  instruction.textContent = 'All twelve checks passed.'
  challenge.innerHTML = `
    <div class="certificate">
      <div class="certificate-heading"><span class="success-mark">${shield}</span><strong>Verified Human</strong></div>
      <dl class="certificate-stats">
        <div><dt>Total Time</dt><dd>${timeLabel(result)}</dd></div>
        <div><dt>Total Fails</dt><dd>${totalFails(result)}</dd></div>
        <div class="certificate-rank"><dt>Humanity Rank</dt><dd>${rank(result)}</dd></div>
      </dl>
      <ol class="retry-grid" aria-label="Stage results">${result.attempts.map((count, index) => `
        <li class="${retryTier(count)}" title="${stages[index].name}: ${count} ${count === 1 ? 'attempt' : 'attempts'}">
          <span aria-hidden="true">${retrySymbols[retryTier(count)]}</span>
          <span class="sr-only">${stages[index].name}: ${count} ${count === 1 ? 'attempt' : 'attempts'}</span>
        </li>`).join('')}</ol>
      <div class="retry-legend"><span>● First try</span><span>◐ 1 to 2 retries</span><span>○ 3+ retries</span></div>
    </div>
    <div class="result-actions">
      <button class="primary copy-result" type="button">${copy} Copy Result</button>
      <button class="secondary open-practice" type="button">Stage Select / Practice</button>
      <button class="secondary new-session" type="button">Start a new session</button>
    </div>
    <div class="copy-status" role="status"></div>`

  bindAction('.copy-result', async () => {
    const text = shareResult(result, new URL('/', location.origin).href)
    const status = challenge.querySelector('.copy-status')
    try {
      await navigator.clipboard.writeText(text)
      if (status) status.textContent = 'Result copied.'
    } catch {
      if (!status || signal.aborted) return
      status.textContent = 'Select and copy the result below.'
      const field = document.createElement('textarea')
      field.className = 'share-text'
      field.readOnly = true
      field.setAttribute('aria-label', 'Shareable result')
      field.value = text
      status.after(field)
      field.focus()
      field.select()
      challenge.querySelector('.copy-result')?.setAttribute('disabled', '')
    }
  }, signal)
  bindAction('.open-practice', openDrawer, signal)
  bindAction('.new-session', () => {
    game = start(performance.now())
    render(true)
  }, signal)
}

function playStage(index: number, signal: AbortSignal) {
  const stage = stages[index]
  title.textContent = stage.title
  instruction.textContent = stage.instruction
  const report = (outcome: Outcome) => {
    if (signal.aborted) return
    void audio.play(outcome.kind === 'pass' ? 'pass' : 'error')
    if (outcome.kind === 'fail') {
      if (stage.kind === 'terms' || stage.kind === 'still') vibrate(22)
      if (!reduceMotion.matches) {
        for (const animation of card.getAnimations()) animation.cancel()
        card.animate([0, -4, 4, -2, 2, 0].map((x) => ({ transform: 'translateX(' + x + 'px)' })), 220)
      }
    }
    if (view.kind === 'practice') {
      view.attempts++
      if (outcome.kind === 'pass') {
        view.status = 'passed'
        render(true)
      } else {
        feedback.textContent = outcome.feedback
        updateAttempts()
      }
      return
    }
    game = settle(game, outcome, performance.now())
    if (game.kind === 'verified') {
      certificate = { milliseconds: elapsed(game, performance.now()), attempts: game.attempts }
      saveCertificate(certificate)
    }
    if (outcome.kind === 'pass') render(true)
    else {
      feedback.textContent = outcome.feedback
      updateAttempts()
    }
  }
  challenges[stage.kind]({
    root: challenge,
    signal,
    sound: (sound) => void audio.play(sound),
    pass: () => report({ kind: 'pass' }),
    fail: (message) => report({ kind: 'fail', feedback: message }),
    clear: () => { feedback.textContent = '' },
  })
}

function render(moveFocus = false) {
  scope.abort()
  for (const animation of card.getAnimations()) animation.cancel()
  for (const animation of cardBody.getAnimations()) animation.cancel()
  scope = new AbortController()
  const signal = scope.signal
  const practice = view.kind === 'practice' ? view : null
  const verified = game.kind === 'verified'
  const active = game.kind === 'checking' ? game.stage : stages.length
  element('completed').textContent = number(active) + ' / ' + stages.length
  element('segments').innerHTML = stages.map((_, index) => `<i class="${index < active ? 'done' : index === active ? 'current' : ''}"></i>`).join('')
  element('stage-list').innerHTML = stages.map((stage, index) => `
    <li class="${index < active ? 'done' : index === active ? 'current' : ''}" ${index === active ? 'aria-current="step"' : ''}>
      <span class="step-number">${index < active ? check : number(index + 1)}</span><span>${stage.name}</span>
    </li>`).join('')
  element('check-number').textContent = practice ? 'PRACTICE ' + number(practice.stage + 1) + ' / ' + stages.length :
    verified ? 'SESSION COMPLETE' : 'CHECKPOINT ' + number(active + 1) + ' / ' + stages.length
  element('session-label').innerHTML = lock + (practice ? ' Practice session' : ' Verification session')
  sidebarPractice.hidden = !certificate || verified || Boolean(practice)
  feedback.textContent = ''
  updateAttempts()
  updateTime()

  if (practice) {
    if (practice.status === 'playing') {
      playStage(practice.stage, signal)
      challenge.insertAdjacentHTML('beforeend', '<div class="practice-actions"><button class="secondary exit-practice" type="button">Exit practice</button><button class="secondary open-practice" type="button">Choose a stage</button></div>')
    } else {
      title.textContent = 'Practice check passed'
      instruction.textContent = stages[practice.stage].name + ' complete.'
      challenge.innerHTML = '<div class="practice-actions"><button class="primary retry-practice" type="button">Practice again</button><button class="secondary open-practice" type="button">Choose a stage</button><button class="secondary exit-practice" type="button">Exit practice</button></div>'
      bindAction('.retry-practice', () => beginPractice(practice.stage), signal)
    }
    bindAction('.exit-practice', exitPractice, signal)
    bindAction('.open-practice', openDrawer, signal)
  } else if (verified && certificate) {
    renderCertificate(certificate, signal)
  } else {
    playStage(active, signal)
  }

  if (moveFocus) {
    title.focus({ preventScroll: true })
    if (!reduceMotion.matches) {
      cardBody.animate([{ opacity: .65, translate: '0 3px' }, { opacity: 1, translate: '0 0' }],
        { duration: 150, easing: 'ease-out' })
    }
  }
}

render()
window.setInterval(updateTime, 100)
