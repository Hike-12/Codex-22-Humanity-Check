import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rank, retryTier, shareResult, timeLabel, totalFails } from '../src/certificate.ts'
import { beatGaps, elapsed, failures, holdPasses, pulsePasses, settle, stages, start } from '../src/game.ts'

test('failures stay on the same stage and passes advance exactly once', () => {
  const initial = start(100)
  let game = settle(initial, { kind: 'fail', feedback: 'Try again' }, 200)
  assert.equal(game.stage, 0)
  assert.equal(game.feedback, 'Try again')
  assert.equal(game.attempts[0], 1)
  assert.equal(initial.attempts[0], 0)
  assert.equal(failures(game), 1)
  game = settle(game, { kind: 'pass' }, 300)
  assert.equal(game.stage, 1)
  assert.equal(game.feedback, '')
  assert.equal(game.attempts[0], 2)
  assert.equal(failures(game), 1)
  assert.equal(elapsed(game, 450), 350)
})

test('the twelfth pass freezes the session clock and attempt counts', () => {
  let game = start(100)
  for (let index = 0; index < stages.length; index++) {
    assert.equal(game.stage, index)
    game = settle(game, { kind: 'pass' }, 200 + index * 100)
  }
  assert.equal(game.kind, 'verified')
  assert.deepEqual(game.attempts, Array(12).fill(1))
  assert.equal(elapsed(game, 10000), 1200)
  assert.equal(failures(game), 0)
  assert.equal(settle(game, { kind: 'fail', feedback: 'Late input' }, 10001), game)
  assert.equal(failures(start(10002)), 0)
})

test('hold accepts only the inclusive 2.70 to 3.30 second window', () => {
  for (const duration of [2700, 3000, 3300]) assert.equal(holdPasses(duration), true)
  for (const duration of [0, 2699, 3301, 6000]) assert.equal(holdPasses(duration), false)
})

test('pulse accepts each interval within 135ms and requires exactly three taps', () => {
  const [long, short] = beatGaps
  assert.equal(pulsePasses([300, 300 + long, 300 + long + short]), true)
  assert.equal(pulsePasses([0, long - 135, long - 135 + short + 135]), true)
  assert.equal(pulsePasses([0, long + 136, long + 136 + short]), false)
  assert.equal(pulsePasses([0, long, long + short - 136]), false)
  assert.equal(pulsePasses([0, long]), false)
  assert.equal(pulsePasses([0, long, long + short, long + short + 100]), false)
})

test('certificate ranks performance and shares twelve monochrome retry marks', () => {
  const certificate = { milliseconds: 42400, attempts: [1, 2, 3, 4, 1, 1, 1, 1, 1, 1, 1, 1] }
  assert.equal(timeLabel(certificate), '42.4s')
  assert.equal(totalFails(certificate), 6)
  assert.deepEqual([1, 2, 3, 4, 5].map(retryTier), ['first', 'retried', 'retried', 'repeated', 'repeated'])
  assert.equal(shareResult(certificate, 'https://example.com/'), [
    'Humanity Check · Verified Human',
    '●◐◐○●●●●●●●●',
    '42.4s · 6 fails',
    'https://example.com/',
  ].join('\n'))
  assert.match(rank({ ...certificate, attempts: Array(12).fill(1) }), /Certified Human$/)
  assert.match(rank({ ...certificate, attempts: Array(12).fill(5) }), /Suspiciously Robotic$/)
})
