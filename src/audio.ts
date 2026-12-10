const sounds = {
  checkbox: [{ hz: 920, at: 0, duration: .022, gain: .038, type: 'triangle' }],
  detent: [
    { hz: 1300, at: 0, duration: .018, gain: .03, type: 'triangle' },
    { hz: 550, at: .015, duration: .028, gain: .022, type: 'sine' },
  ],
  error: [
    { hz: 165, at: 0, duration: .075, gain: .035, type: 'triangle' },
    { hz: 130, at: .055, duration: .079, gain: .025, type: 'sine' },
  ],
  pass: [
    { hz: 587.33, at: 0, duration: .13, gain: .037, type: 'sine' },
    { hz: 880, at: .067, duration: .2, gain: .029, type: 'sine' },
  ],
} satisfies Record<string, { hz: number; at: number; duration: number; gain: number; type: OscillatorType }[]>

export type Sound = keyof typeof sounds

export function createAudio() {
  let context: AudioContext | undefined
  let enabled = false
  let activation = 0

  async function play(sound: Sound) {
    if (!enabled || !window.AudioContext) return
    const currentActivation = activation
    try {
      const audio = context ??= new AudioContext()
      if (audio.state !== 'running') await audio.resume()
      if (!enabled || activation !== currentActivation || audio.state !== 'running') return
      const now = audio.currentTime
      for (const note of sounds[sound]) {
        const oscillator = audio.createOscillator()
        const envelope = audio.createGain()
        const onset = now + note.at
        const end = onset + note.duration
        oscillator.type = note.type
        oscillator.frequency.value = note.hz
        envelope.gain.setValueAtTime(.0001, onset)
        envelope.gain.exponentialRampToValueAtTime(note.gain, onset + .005)
        envelope.gain.exponentialRampToValueAtTime(.0001, end)
        oscillator.connect(envelope).connect(audio.destination)
        oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect() }
        oscillator.start(onset)
        oscillator.stop(end)
      }
    } catch {
      // Audio is optional when the browser or device cannot start it.
    }
  }

  return {
    setEnabled(value: boolean) {
      enabled = value
      activation++
      if (enabled) void play('checkbox')
      else if (context?.state === 'running') void context.suspend().catch(() => {})
    },
    play,
  }
}

export function vibrate(milliseconds: number) {
  if (navigator.maxTouchPoints > 0) navigator.vibrate?.(milliseconds)
}
