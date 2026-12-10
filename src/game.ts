export const stages = [
  { kind: 'standard', name: 'Standard Check', title: 'Confirm your identity', instruction: 'Select the checkbox below to begin verification.' },
  { kind: 'shy', name: 'The Shy Checkbox', title: 'Locate the checkbox', instruction: 'Select the checkbox to continue. Its position may change.' },
  { kind: 'grid', name: 'Shapeshifting Grid', title: 'Select all tiles containing traffic lights', instruction: 'Inspect each tile before submitting your selection.' },
  { kind: 'hold', name: 'Blind 3.00s Hold', title: 'Hold to prove human patience', instruction: 'Press and hold for 3.00 seconds. Release when you believe the time has elapsed.' },
  { kind: 'slider', name: 'Seesaw Gravity Slider', title: 'Set volume to 50%', instruction: 'Drag the knob and release near the midpoint. A slow approach helps the track settle.' },
  { kind: 'pixel', name: 'Dead Pixel Hunt', title: 'Click the defective pixel', instruction: 'One pixel cluster in the display is flickering. Select it to continue.' },
  { kind: 'trace', name: 'Steady Hand Path', title: 'Trace the path from A to B', instruction: 'Press at A and follow the center of the corridor. Stay within the walls and move steadily.' },
  { kind: 'memory', name: 'Reverse Sequence Memory', title: 'Recall the sequence in reverse', instruction: 'Watch the four symbols. Select them from last to first after they disappear.' },
  { kind: 'dial', name: 'The Combination Dial', title: 'Rotate the security dial until it clicks', instruction: 'Drag around the dial. The indicator turns blue when the combination engages.' },
  { kind: 'terms', name: 'The Fine Print Trap', title: 'Review the terms', instruction: 'Read all terms before proceeding.' },
  { kind: 'pulse', name: 'Pulse Check', title: 'Repeat the three-beat pattern', instruction: 'Watch the indicator, then tap three times with the same spacing.' },
  { kind: 'still', name: 'Prove Restraint', title: 'Prove restraint', instruction: 'Start the check, then keep your pointer and keyboard completely still until the timer reaches zero.' },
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
