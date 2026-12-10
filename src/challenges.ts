import { vibrate, type Sound } from './audio.ts'
import { beatGaps, holdPasses, pulsePasses, restraintDuration, stages } from './game.ts'

type Challenge = {
  root: HTMLElement
  sound: (sound: Sound) => void
  signal: AbortSignal
  pass: () => void
  fail: (message: string) => void
  clear: () => void
}

function mount<T extends Element>(root: HTMLElement, html: string, selector: string, type: { new (): T }): T {
  root.innerHTML = html
  const target = root.querySelector(selector)
  if (!(target instanceof type)) throw new Error('Missing challenge control: ' + selector)
  return target
}

function drag(control: Element, signal: AbortSignal, handlers: {
  start: (event: PointerEvent) => boolean | void
  move?: (event: PointerEvent) => void
  end: (event: PointerEvent, cancelled: boolean) => void
}) {
  let pointer: number | null = null
  const options = { signal }
  control.addEventListener('pointerdown', (event) => {
    if (!(event instanceof PointerEvent) || pointer !== null || event.button !== 0) return
    if (handlers.start(event) === false || signal.aborted) return
    pointer = event.pointerId
    control.setPointerCapture(pointer)
  }, options)
  control.addEventListener('pointermove', (event) => {
    if (event instanceof PointerEvent && event.pointerId === pointer) handlers.move?.(event)
  }, options)
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    control.addEventListener(name, (event) => {
      if (!(event instanceof PointerEvent) || event.pointerId !== pointer) return
      pointer = null
      handlers.end(event, name !== 'pointerup')
    }, options)
  }
}

function animation(signal: AbortSignal, update: (now: number) => boolean) {
  let frame = requestAnimationFrame(tick)
  function tick(now: number) {
    if (!signal.aborted && update(now) && !signal.aborted) frame = requestAnimationFrame(tick)
  }
  signal.addEventListener('abort', () => cancelAnimationFrame(frame), { once: true })
}

const checkbox = '<button class="check-control" type="button"><span class="checkbox" aria-hidden="true"></span>I am not a robot</button>'
const tileCheck = '<svg class="tile-check" viewBox="0 0 20 20" aria-hidden="true"><path d="m5 10 3 3 7-7" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'

const traffic = (x: number, y: number) => `<g transform="translate(${x} ${y})"><path d="M8 16v49" stroke="#344244" stroke-width="2.5"/><rect width="15" height="31" rx="3" fill="#283433"/><circle cx="7.5" cy="6" r="3" fill="#ee775a"/><circle cx="7.5" cy="15.5" r="3" fill="#f4c270"/><circle cx="7.5" cy="25" r="3" fill="#83ab83"/></g>`
const pigeon = '<path d="M30 67 13 76l22 1c15 5 33 0 35-12l2-10 8-4-8-4c-5-10-16-8-21 0l-4 8z" fill="#637585"/><path d="M31 69c8-13 17-14 29-10-7 10-18 14-29 10" fill="#a4b1b8"/><circle cx="68" cy="48" r="1.4" fill="#172223"/>'
const gridObjects = [
  traffic(55, 20),
  '<path d="M18 79V49h31v30M15 49l18-15 19 15" fill="#af826a"/><path d="M26 55v10m13-10v10" stroke="#e9ded0" stroke-width="5"/>',
  '<path d="M61 80V48h19v32" fill="#a3a18e"/><path d="M67 56h8m-8 8h8" stroke="#e9e3ce" stroke-width="3"/>',
  '<path d="M36 75V43m0 6 22-13" stroke="#555d59" stroke-width="3"/><path d="M55 36h12" stroke="#555d59" stroke-width="4"/>',
  traffic(33, 16),
  '<path d="M49 81V44m-6 20 6 5 9-12" stroke="#756956" stroke-width="4"/><circle cx="51" cy="40" r="19" fill="#7d9476"/>',
  '<path d="m19 69 9-12h28l12 12v8H19z" fill="#8d675c"/><path d="M31 59h23l8 9H25z" fill="#c7d1cc"/><circle cx="30" cy="77" r="5" fill="#343c3c"/><circle cx="58" cy="77" r="5" fill="#343c3c"/>',
  traffic(65, 25),
  '<path d="M28 80V52h37v28" fill="#aa9277"/><path d="M24 52h45l-7-12H32z" fill="#6e827e"/><path d="M44 63h10v17H44z" fill="#e8dbc4"/>',
]

function tileArt(index: number) {
  const x = 12 + (index * 17) % 48
  return `<svg viewBox="0 0 100 100" aria-hidden="true">
    <rect width="100" height="100" fill="${['#d8e3de', '#e0e6dd', '#dae3e6'][index % 3]}"/>
    <path d="M0 58h11V33h15v24h9V43h12v12h23V38h23v17h7v45H0z" fill="#b3c2bd"/>
    <path d="M0 72q27 -11 100 2v26H0" fill="#a6ad9d"/>
    <path d="M0 88 100 76v24H0z" fill="#818b88"/>
    <path d="M${x} 91l20-3" stroke="#d8d2ab" stroke-width="2"/>
    ${index === 8 ? `<g class="decoy-old">${gridObjects[index]}</g><g class="decoy-new">${pigeon}</g>` : gridObjects[index]}
  </svg>`
}

const tracePath = 'M22 112 C73 112 53 48 104 48 S151 119 201 119 S254 47 298 47'
const symbols = ['Circle', 'Square', 'Triangle', 'Diamond']
const shapes = ['<circle cx="16" cy="16" r="9"/>', '<rect x="8" y="8" width="16" height="16" rx="1"/>', '<path d="m16 6 10 19H6z"/>', '<path d="m16 5 11 11-11 11L5 16z"/>']
const symbol = (index: number) => '<svg viewBox="0 0 32 32" aria-hidden="true">' + shapes[index] + '</svg>'
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

export const challenges: Record<(typeof stages)[number]['kind'], (challenge: Challenge) => void> = {
  standard({ root, signal, pass, sound }) {
    const button = mount(root, '<div class="module checkbox-module">' + checkbox + '</div>', 'button', HTMLButtonElement)
    button.addEventListener('click', () => { sound('checkbox'); pass() }, { signal })
  },

  shy({ root, signal, pass, fail, sound }) {
    const button = mount(root, '<div class="module shy-module">' + checkbox + '</div>', 'button', HTMLButtonElement)
    const field = root.querySelector('.shy-module')
    if (!(field instanceof HTMLElement)) return
    let dodges = 0
    let skippedClick = false
    let lastDodge = -Infinity
    const dodge = () => {
      if (dodges >= 4 || performance.now() - lastDodge < 260) return false
      lastDodge = performance.now()
      const start = button.getBoundingClientRect()

      const right = dodges % 2 === 0
      const bottom = dodges >= 2
      button.style.left = right ? 'calc(100% - 12px)' : '12px'
      button.style.top = bottom ? 'calc(100% - 12px)' : '12px'
      button.style.transform = `translate(${right ? '-100%' : '0'}, ${bottom ? '-100%' : '0'})`
      const end = button.getBoundingClientRect()
      const bounds = field.getBoundingClientRect()
      const dx = start.left - end.left
      const dy = start.top - end.top
      const frames = [0, .2, .4, .6, .8, 1].map((offset) => {
        const spring = offset === 1 ? 0 : Math.exp(-6 * offset) * Math.cos(11 * offset)
        const x = clamp(dx * spring, bounds.left - end.left + 1, bounds.right - end.right - 1)
        const y = clamp(dy * spring, bounds.top - end.top + 1, bounds.bottom - end.bottom - 1)
        return { translate: `${x}px ${y}px`, offset }
      })
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) button.animate(frames, { duration: 250 })
      dodges++
      return true
    }
    button.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse') dodge()
    }, { signal })
    button.addEventListener('pointerdown', (event) => {
      skippedClick = event.pointerType !== 'mouse' && dodges < 4
      if (skippedClick) dodge()
    }, { signal })
    button.addEventListener('click', (event) => {
      if (event.detail === 0 && dodges < 4) { dodge(); return }
      if (!skippedClick && dodges === 4 && performance.now() - lastDodge >= 250) {
        sound('checkbox')
        pass()
      }
      skippedClick = false
    }, { signal })
    field.addEventListener('click', (event) => {
      if (event.target === field && dodges === 4 && performance.now() - lastDodge >= 250) fail('Select the checkbox.')
    }, { signal })
  },

  grid({ root, signal, pass, fail, clear }) {
    root.innerHTML = '<div class="tiles">' + gridObjects.map((_, index) =>
      `<button class="tile" type="button" aria-label="Tile ${index + 1}" aria-pressed="false">${tileArt(index)}${tileCheck}</button>`).join('') +
      '</div><button class="primary" type="button">Submit selection</button>'
    const tiles = [...root.querySelectorAll('button.tile')]
    const submit = root.querySelector('button.primary')
    const selected = new Set<number>()
    for (const [index, tile] of tiles.entries()) {
      tile.addEventListener('click', () => {
        if (selected.has(index)) selected.delete(index)
        else selected.add(index)
        tile.setAttribute('aria-pressed', String(selected.has(index)))
        clear()
      }, { signal })
    }
    submit?.addEventListener('click', () => {
      if (selected.size === 3 && [0, 4, 7].every((index) => selected.has(index))) pass()
      else fail('Selection rejected. Check each tile.')
    }, { signal })
  },

  hold({ root, signal, pass, fail, clear }) {
    const button = mount(root, '<div class="module hold-module"><button class="primary hold-button" type="button">Press and hold</button><div class="hold-track"><i></i></div></div>', 'button', HTMLButtonElement)
    const track = root.querySelector('.hold-track')
    const bar = root.querySelector('i')
    let heldAt: number | null = null
    function begin() {
      if (heldAt !== null) return false
      clear()
      const started = performance.now()
      heldAt = started
      button.textContent = 'Holding'
      track?.classList.remove('hidden')
      animation(signal, (now) => {
        if (heldAt !== started) return false
        track?.classList.toggle('hidden', now - started >= 1100)
        if (bar instanceof HTMLElement) bar.style.width = clamp((now - started) / 30, 0, 100) + '%'
        return true
      })
    }
    function finish(cancelled: boolean) {
      if (heldAt === null) return
      const duration = performance.now() - heldAt
      heldAt = null
      button.textContent = 'Press and hold'
      track?.classList.remove('hidden')
      if (bar instanceof HTMLElement) bar.style.width = '0%'
      if (!cancelled && holdPasses(duration)) pass()
      else fail(cancelled ? 'Hold interrupted.' : `Released at ${(duration / 1000).toFixed(2)}s. Humans can count to three.`)
    }
    drag(button, signal, { start: begin, end: (_, cancelled) => finish(cancelled) })
    button.addEventListener('keydown', (event) => {
      if (event.key !== ' ' && event.key !== 'Enter') return
      event.preventDefault()
      if (!event.repeat) begin()
    }, { signal })
    button.addEventListener('keyup', (event) => {
      if (event.key === ' ' || event.key === 'Enter') finish(false)
    }, { signal })
    button.addEventListener('blur', () => finish(true), { signal })
  },

  slider({ root, signal, pass, fail, clear }) {
    const knob = mount(root, `<div class="module slider-module"><output>24%</output><div class="slider-bed">
      <div class="slider-track"><i></i><i></i><i></i><button class="slider-knob" type="button" role="slider" aria-label="Volume" aria-valuemin="0" aria-valuemax="100"></button></div>
    </div><div class="slider-labels"><span>0%</span><span>50%</span><span>100%</span></div></div>`, 'button', HTMLButtonElement)
    const bed = root.querySelector('.slider-bed')
    const track = root.querySelector('.slider-track')
    const output = root.querySelector('output')
    if (!(bed instanceof HTMLElement) || !(track instanceof HTMLElement) || !output) return
    let value = 24
    let tilt = 0
    let desired = value
    let dragging = false
    let grab = 0
    let lastFrame = performance.now()
    const paint = () => {
      knob.style.left = value + '%'
      track.style.transform = `rotate(${tilt}deg)`
      const rounded = Math.round(value)
      output.textContent = rounded + '%'
      knob.setAttribute('aria-valuenow', String(rounded))
    }
    function release() {
      if (Math.abs(value - 50) <= 3 && Math.abs(tilt) <= 3) pass()
      else fail('Volume did not settle at 50%.')
    }
    paint()
    drag(knob, signal, {
      start(event) {
        clear()
        grab = event.clientX - knob.getBoundingClientRect().x - knob.getBoundingClientRect().width / 2
        desired = value
        dragging = true
        lastFrame = performance.now()
        animation(signal, (now) => {
          const dt = clamp((now - lastFrame) / 16.67, 0, 3)
          lastFrame = now
          const targetTilt = clamp((value - 50) * .38, -15, 15)
          tilt += (targetTilt - tilt) * Math.min(.17 * dt, 1)
          if (dragging) value = clamp(value + ((desired - value) * .24 + tilt * .075) * dt, 0, 100)
          paint()
          return dragging || Math.abs(tilt - targetTilt) > .05
        })
      },
      move(event) {
        const bounds = bed.getBoundingClientRect()
        desired = clamp((event.clientX - grab - bounds.left) / bounds.width * 100, 0, 100)
      },
      end(_, cancelled) {
        dragging = false
        if (cancelled) fail('Adjustment interrupted.')
        else release()
      },
    })
    knob.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault()
        value = clamp(value + (event.key === 'ArrowRight' ? 1 : -1), 0, 100)
        tilt = (value - 50) * .38
        paint()
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        release()
      }
    }, { signal })
  },

  pixel({ root, signal, pass, fail }) {
    const pixel = mount(root, '<div class="pixel-field"><button class="pixel-hit" aria-label="Defective pixel" type="button"><i></i></button></div>', 'button', HTMLButtonElement)
    pixel.style.left = (25 + Math.random() * 50) + '%'
    pixel.style.top = (25 + Math.random() * 50) + '%'
    pixel.addEventListener('click', pass, { signal })
    pixel.parentElement?.addEventListener('click', (event) => {
      if (!pixel.contains(event.target instanceof Node ? event.target : null)) fail('No defect detected there.')
    }, { signal })
  },

  trace({ root, signal, pass, fail, clear }) {
    const svg = mount(root, `<svg class="trace-field" viewBox="0 0 320 160" aria-label="Tracing corridor from A to B">
      <path d="${tracePath}" class="trace-wall"/><path d="${tracePath}" class="trace-corridor"/><path d="${tracePath}" class="trace-guide"/>
      <polyline class="trace-ink" points=""/><circle class="trace-point" cx="22" cy="112" r="11"/><circle class="trace-point" cx="298" cy="47" r="11"/>
      <text x="22" y="112">A</text><text x="298" y="47">B</text>
    </svg>`, 'svg', SVGSVGElement)
    const path = svg.querySelector('.trace-guide')
    const ink = svg.querySelector('.trace-ink')
    if (!(path instanceof SVGPathElement) || !ink) return
    const length = path.getTotalLength()
    const points = Array.from({ length: 121 }, (_, index) => path.getPointAtLength(length * index / 120))
    let progress = 0
    let trail: DOMPoint[] = []
    let lastTime = 0
    let active = false
    function position(event: PointerEvent) {
      const matrix = svg.getScreenCTM()
      const point = new DOMPoint(event.clientX, event.clientY)
      return matrix ? point.matrixTransform(matrix.inverse()) : point
    }
    function reject(message: string) {
      active = false
      ink?.setAttribute('points', '')
      fail(message)
    }
    function sample(event: PointerEvent) {
      if (!active) return
      const point = position(event)
      const previous = trail.at(-1)
      const distance = previous ? Math.hypot(previous.x - point.x, previous.y - point.y) : 0
      if (distance > Math.max(12, 1.4 * (event.timeStamp - lastTime))) {
        reject('Movement too abrupt. Start at A.')
        return
      }
      const nearest = points.reduce((best, candidate, index) => {
        const distance = Math.hypot(candidate.x - point.x, candidate.y - point.y)
        return distance < best.distance ? { index, distance } : best
      }, { index: 0, distance: Infinity })
      if (nearest.distance > 11 || nearest.index - progress > 14) {
        reject('Outside the corridor. Start at A.')
        return
      }
      progress = Math.max(progress, nearest.index)
      lastTime = event.timeStamp
      trail.push(point)
      if (progress >= 118 && nearest.index >= 118) pass()
    }
    drag(svg, signal, {
      start(event) {
        const point = position(event)
        if (Math.hypot(point.x - 22, point.y - 112) > 12) {
          fail('Start at point A.')
          return false
        }
        clear()
        active = true
        progress = 0
        trail = [point]
        lastTime = event.timeStamp
        animation(signal, () => {
          if (active) ink?.setAttribute('points', trail.map(({ x, y }) => x + ',' + y).join(' '))
          return active
        })
      },
      move(event) {
        const samples = event.getCoalescedEvents?.() ?? []
        for (const entry of samples.length ? samples : [event]) {
          if (signal.aborted) break
          sample(entry)
        }
      },
      end(event, cancelled) {
        if (!cancelled) sample(event)
        if (!signal.aborted && active) reject('Trace interrupted. Start at A.')
      },
    })
  },

  memory({ root, signal, pass, fail, clear }) {
    root.innerHTML = `<div class="module memory-module"><div class="sequence" aria-label="Sequence"></div>
      <div class="symbol-controls">${symbols.map((name, index) => `<button class="secondary shape-button" aria-label="${name}" type="button" disabled>${symbol(index)}</button>`).join('')}</div>
      <button class="primary" type="button">Show sequence</button></div>`
    const display = root.querySelector('.sequence')
    const begin = root.querySelector('button.primary')
    const keys = [...root.querySelectorAll('button.shape-button')]
    if (!(begin instanceof HTMLButtonElement) || !display) return
    let sequence: number[] = []
    let entered = 0
    begin.addEventListener('click', () => {
      clear()
      entered = 0
      sequence = [0, 1, 2, 3]
      for (let index = sequence.length - 1; index > 0; index--) {
        const swap = Math.floor(Math.random() * (index + 1))
        ;[sequence[index], sequence[swap]] = [sequence[swap], sequence[index]]
      }
      display.innerHTML = sequence.map(symbol).join('')
      begin.disabled = true
      const started = performance.now()
      animation(signal, (now) => {
        if (now - started < 1200) return true
        display.textContent = 'Enter the sequence in reverse'
        for (const key of keys) key.removeAttribute('disabled')
        return false
      })
    }, { signal })
    keys.forEach((key, index) => key.addEventListener('click', () => {
      if (index !== sequence[3 - entered]) {
        fail('Incorrect sequence. Review the next one.')
        for (const item of keys) item.setAttribute('disabled', '')
        begin.disabled = false
        display.textContent = ''
        begin.focus()
      } else if (++entered === 4) pass()
      else display.textContent = entered + ' / 4 symbols entered'
    }, { signal }))
  },

  dial({ root, signal, pass, fail, clear, sound }) {
    const dial = mount(root, '<div class="module dial-module"><button type="button" class="dial" aria-label="Security dial"><i></i></button><output>SEARCHING</output></div>', 'button', HTMLButtonElement)
    const output = root.querySelector('output')
    const target = Math.round((82 + Math.random() * 210) / 5) * 5
    let angle = 0
    let previous = 0
    let found = false
    const wrap = (value: number) => ((value + 180) % 360 + 360) % 360 - 180
    function pointerAngle(event: PointerEvent) {
      const bounds = dial.getBoundingClientRect()
      return Math.atan2(event.clientY - bounds.top - bounds.height / 2, event.clientX - bounds.left - bounds.width / 2) * 180 / Math.PI
    }
    function rotate(delta: number) {
      if (found) return
      const distance = wrap(target - angle)
      const crossed = Math.sign(distance) === Math.sign(delta) && Math.abs(distance) <= Math.abs(delta)
      angle += delta
      if (crossed || Math.abs(wrap(target - angle)) <= 7) {
        angle += wrap(target - angle)
        found = true
        dial.classList.add('engaged')
        if (output) output.textContent = 'COMBINATION ENGAGED'
        sound('detent')
        vibrate(15)
        const started = performance.now()
        animation(signal, (now) => {
          if (now - started < 400) return true
          pass()
          return false
        })
      }
      dial.style.setProperty('--angle', angle + 'deg')
    }
    drag(dial, signal, {
      start(event) { clear(); previous = pointerAngle(event) },
      move(event) {
        const current = pointerAngle(event)
        rotate(wrap(current - previous))
        previous = current
      },
      end(_, cancelled) {
        if (!found) fail(cancelled ? 'Rotation interrupted.' : 'Detent not reached. Keep turning.')
      },
    })
    dial.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      clear()
      rotate(event.key === 'ArrowRight' ? 5 : -5)
    }, { signal })
  },

  terms({ root, signal, pass, fail }) {
    const clauses = [
      'This session records progress through twelve verification checks.',
      'Each check is evaluated when the requested action is complete.',
      'Keep this page open until the verification process ends.',
      'Attempts are tracked for the duration of this session.',
      'A failed attempt may be repeated.',
      'Read the instructions supplied with each check.',
      'Verify the position of controls before interacting.',
      'Some controls may change position during use.',
      'Timing is measured by the current browser.',
      'Allow each indicator to finish before responding.',
      'Do not advance on behalf of another applicant.',
      'A completed check is marked in the progress list.',
      'The button below acknowledges receipt of these terms.',
      "Click the word 'Human' in the title above to proceed.",
    ]
    root.innerHTML = `<section class="module terms-module"><h3>Terms of <button class="terms-human" type="button">Human</button>ity</h3>
      <ol tabindex="0" aria-label="Terms of Humanity clauses">${clauses.map((clause) => '<li>' + clause + '</li>').join('')}</ol>
      <button class="primary terms-accept" type="button">Accept &amp; Continue</button>
    </section>`
    const human = root.querySelector('.terms-human')
    const clausesList = root.querySelector('ol')
    clausesList?.addEventListener('scroll', () => {
      const remaining = clausesList.scrollHeight - clausesList.scrollTop - clausesList.clientHeight
      if (remaining <= 4) human?.classList.add('revealed')
    }, { signal, passive: true })
    human?.addEventListener('click', pass, { signal })
    root.querySelector('.terms-accept')?.addEventListener('click', () => fail("You didn't read line 14"), { signal })
  },

  pulse({ root, signal, pass, fail, clear }) {
    root.innerHTML = '<div class="module pulse-module"><div class="pulse-lamp" aria-hidden="true"></div><output>READY</output><button class="primary" type="button">Play pattern</button></div>'
    const lamp = root.querySelector('.pulse-lamp')
    const output = root.querySelector('output')
    const button = root.querySelector('button')
    if (!button || !output) return
    let phase: { kind: 'ready' } | { kind: 'playing'; started: number } | { kind: 'tapping'; taps: number[] } = { kind: 'ready' }
    const reset = (message: string) => {
      phase = { kind: 'ready' }
      button.textContent = 'Play pattern'
      output!.textContent = 'READY'
      lamp?.classList.remove('lit')
      fail(message)
    }
    button.addEventListener('click', () => {
      const now = performance.now()
      if (phase.kind === 'ready') {
        clear()
        phase = { kind: 'playing', started: now }
        button.disabled = true
        output.textContent = 'WATCH'
        animation(signal, (time) => {
          if (phase.kind !== 'playing') return false
          const t = time - phase.started
          const beats = [160, 160 + beatGaps[0], 160 + beatGaps[0] + beatGaps[1]]
          lamp?.classList.toggle('lit', beats.some((beat) => t >= beat && t < beat + 110))
          if (t < beats[2] + 320) return true
          phase = { kind: 'tapping', taps: [] }
          button.disabled = false
          button.textContent = 'Tap'
          output.textContent = 'YOUR TURN'
          return false
        })
      } else if (phase.kind === 'tapping') {
        phase.taps.push(now)
        if (phase.taps.length === 3) {
          if (pulsePasses(phase.taps)) pass()
          else reset('Timing rejected. Watch the pattern again.')
        } else {
          output.textContent = phase.taps.length + ' / 3 TAPS'
          if (phase.taps.length === 1) {
            animation(signal, (time) => {
              if (phase.kind !== 'tapping') return false
              if (time - phase.taps[0] < 1700) return true
              reset('Pattern interrupted.')
              return false
            })
          }
        }
      }
    }, { signal })
  },

  still({ root, signal, pass, fail, clear }) {
    root.innerHTML = `<div class="module still-module"><output>3.5s</output>
      <p class="urgent" hidden>SESSION EXPIRING. CLICK NOW.</p>
      <button class="primary start-still" type="button">Start countdown</button>
      <button class="secondary skip" type="button" hidden>Skip</button></div>`
    const start = root.querySelector('.start-still')
    const skip = root.querySelector('.skip')
    const urgent = root.querySelector('.urgent')
    const output = root.querySelector('output')
    if (!(start instanceof HTMLButtonElement) || !(skip instanceof HTMLButtonElement) || !(urgent instanceof HTMLElement) || !output) return

    let pressedStart = false
    start.addEventListener('pointerdown', () => { pressedStart = true }, { signal })
    start.addEventListener('pointercancel', () => { pressedStart = false }, { signal })
    start.addEventListener('click', (event) => {
      if (event.detail > 0 && !pressedStart) return
      pressedStart = false
      clear()
      start.hidden = true
      skip.hidden = false
      urgent.hidden = false
      const started = performance.now()
      const round = new AbortController()
      signal.addEventListener('abort', () => round.abort(), { once: true, signal: round.signal })
      function interrupt(event: Event) {
        if (event instanceof PointerEvent && event.type === 'pointermove' && event.pointerType === 'touch' && event.buttons === 0) return
        if (performance.now() - started >= restraintDuration) {
          pass()
          return
        }
        round.abort()
        start!.removeAttribute('hidden')
        skip!.setAttribute('hidden', '')
        urgent!.setAttribute('hidden', '')
        output!.textContent = '3.5s'
        fail('Input detected. Start again and remain still.')
      }
      for (const name of ['pointermove', 'pointerdown', 'click', 'wheel', 'keydown']) {
        window.addEventListener(name, interrupt, { signal: round.signal, capture: true })
      }
      animation(round.signal, (now) => {
        const remaining = Math.max(0, restraintDuration - (now - started))
        output.textContent = (Math.ceil(remaining / 100) / 10).toFixed(1) + 's'
        if (remaining > 0) return true
        pass()
        return false
      })
    }, { signal })
  },
}
