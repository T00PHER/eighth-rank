/** Our own sounds, made on the spot with Web Audio. Nothing is recorded or downloaded. */
type Name = 'move' | 'capture' | 'right' | 'wrong' | 'promote'

let audio: AudioContext | null = null
let on = true

export const setSound = (value: boolean) => {
  on = value
}

function knock(ctx: AudioContext, at: number, pitch: number, loud: number) {
  const length = 0.07
  const noise = ctx.createBufferSource()
  const buffer = ctx.createBuffer(1, ctx.sampleRate * length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 6
  noise.buffer = buffer
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = pitch
  filter.Q.value = 1.6
  const gain = ctx.createGain()
  gain.gain.value = loud
  noise.connect(filter).connect(gain).connect(ctx.destination)
  noise.start(at)
}

function note(ctx: AudioContext, at: number, pitch: number, length: number, loud: number) {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = 'triangle'
  osc.frequency.value = pitch
  gain.gain.setValueAtTime(0, at)
  gain.gain.linearRampToValueAtTime(loud, at + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
  osc.connect(gain).connect(ctx.destination)
  osc.start(at)
  osc.stop(at + length)
}

export function sound(name: Name) {
  if (!on) return
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
    const t = audio.currentTime
    switch (name) {
      case 'move':
        return knock(audio, t, 900, 0.9)
      case 'capture':
        knock(audio, t, 700, 1)
        return knock(audio, t + 0.045, 1300, 0.7)
      case 'right':
        note(audio, t, 392, 0.22, 0.1)
        return note(audio, t + 0.09, 587, 0.3, 0.1)
      case 'wrong':
        return note(audio, t, 156, 0.28, 0.14)
      case 'promote':
        return [392, 494, 587, 784].forEach((p, i) => note(audio!, t + i * 0.13, p, 0.55, 0.1))
    }
  } catch {
    // No sound is fine. The app never depends on it.
  }
}
