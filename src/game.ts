export const stages = [
  { kind: 'standard', name: 'Standard Check', title: 'Confirm your identity', instruction: 'Select the checkbox to proceed.' },
  { kind: 'shy', name: 'The Shy Checkbox', title: 'Locate the checkbox', instruction: 'The checkbox may change position.' },
  { kind: 'grid', name: 'Shapeshifting Grid', title: 'Select all tiles containing traffic lights', instruction: 'Submit when all matching tiles are selected.' },
  { kind: 'hold', name: 'Blind 3.00s Hold', title: 'Hold for 3.00 seconds', instruction: 'Release when you believe three seconds have passed.' },
  { kind: 'slider', name: 'Seesaw Gravity Slider', title: 'Set volume to 50%', instruction: 'Let the track settle before releasing the knob.' },
  { kind: 'pixel', name: 'Dead Pixel Hunt', title: 'Find the defective pixel', instruction: 'Select the flickering point in the display.' },
  { kind: 'trace', name: 'Steady Hand Path', title: 'Trace the path from A to B', instruction: 'Start at A and move steadily within the lines.' },
  { kind: 'memory', name: 'Reverse Sequence Memory', title: 'Recall the sequence in reverse', instruction: 'Select the four symbols from last to first.' },
  { kind: 'dial', name: 'The Combination Dial', title: 'Find the dial detent', instruction: 'Turn the dial until the indicator engages.' },
  { kind: 'terms', name: 'The Fine Print Trap', title: 'Review the terms', instruction: 'Read all fourteen clauses before proceeding.' },
  { kind: 'pulse', name: 'Pulse Check', title: 'Repeat the three-beat pattern', instruction: 'Match the spacing between the three pulses.' },
  { kind: 'still', name: 'Prove Restraint', title: 'Prove restraint', instruction: 'Start the timer, then keep your pointer and keyboard still.' },
]

type Run = { startedAt: number; attempts: number[] }
export type Game = Run & (
  | { kind: 'checking'; stage: number; feedback: string }
  | { kind: 'verified'; finishedAt: number }
)

export type Outcome = { kind: 'pass' } | { kind: 'fail'; feedback: string }

export function start(now: number): Game {
  return { kind: 'checking', startedAt: now, stage: 0, feedback: '', attempts: stages.map(() => 0) }
}

export function settle(game: Game, outcome: Outcome, now: number): Game {
  if (game.kind === 'verified') return game
  const attempts = game.attempts.map((value, index) => value + Number(index === game.stage))
  if (outcome.kind === 'fail') return { ...game, attempts, feedback: outcome.feedback }
  if (game.stage + 1 === stages.length) {
    return { kind: 'verified', startedAt: game.startedAt, attempts, finishedAt: now }
  }
  return { ...game, attempts, stage: game.stage + 1, feedback: '' }
}

export function failures(game: Game) {
  const passed = game.kind === 'verified' ? stages.length : game.stage
  return game.attempts.reduce((sum, count) => sum + count, 0) - passed
}

export function elapsed(game: Game, now: number) {
  return (game.kind === 'verified' ? game.finishedAt : now) - game.startedAt
}

export const holdPasses = (milliseconds: number) => milliseconds >= 2700 && milliseconds <= 3300
export const beatGaps = [640, 240]
export const pulsePasses = (taps: number[]) =>
  taps.length === 3 && beatGaps.every((gap, index) => Math.abs(taps[index + 1] - taps[index] - gap) <= 135)
export const restraintDuration = 3500
