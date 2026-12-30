// Turn the player's gestures into a repeating audio trail. No text input or
// challenge answers are retained, only quantized pitches from the UI tones.
export class Soundboard {
  notes = []
  enabled = true
  active = false
  paused = false
  stage = 0
  tick = 0
  volume = 0.46
  constructor(context) {
    this.context = context
    this.master = context.createGain()
    this.master.connect(context.destination)
    this.master.gain.value = 0
  }
  remember(hz) {
    const scale = [196, 220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.26, 784, 880]
    this.notes.push(scale.reduce((a, b) => (Math.abs(b - hz) < Math.abs(a - hz) ? b : a)))
    if (this.notes.length > 8) this.notes.shift()
  }
  update({ enabled, active, paused, stage, volume }) {
    Object.assign(this, { enabled, active, paused, stage, volume })
    const ctx = this.context
    const playing = enabled && active && !paused && volume > 0
    this.master.gain.setTargetAtTime(playing ? volume : 0, ctx.currentTime, 0.025)
    if (!playing || this.track) {
      clearInterval(this.timer)
      this.timer = null
      if (!active) {
        this.notes = []
        this.tick = 0
      }
      if (this.track) {
        this.track.volume = volume
        if (!playing) this.track.pause()
        else if (this.track.paused) this.track.play().catch(() => {})
      }
      return
    }
    if (this.timer) return
    this.next = ctx.currentTime + 0.02
    this.timer = setInterval(() => this.schedule(), 35)
  }
  useFile(file, onError) {
    if (this.track) {
      this.track.pause()
      this.track.onerror = null
      URL.revokeObjectURL(this.track.src)
      this.track = null
    }
    if (!file) return
    this.track = new Audio(URL.createObjectURL(file))
    this.track.loop = true
    this.track.onerror = () => {
      this.useFile(null)
      onError()
    }
  }
  schedule() {
    const now = this.context.currentTime
    if (this.next < now) this.next = now + 0.01
    while (this.next < now + 0.12) {
      const beat = this.tick++ % 16
      const interval = [0.245, 0.195, 0.128, 0.105][this.stage]
      const source = this.notes
      if (source.length) {
        const pitch = source[Math.floor((beat * source.length) / 16)]
        // The last actions define both the bass and the response. Quieter
        // checks leave space between the echoes, and combos fill that space.
        if (beat % 4 === 0) this.ring(pitch / 4, this.next, interval * 3.8, 0.088, 'triangle')
        if (
          beat % 4 === 2 ||
          (this.stage > 0 && beat % 4 === 0) ||
          (this.stage >= 2 && beat % 4 === 3)
        )
          this.ring(pitch / 2, this.next, interval * 2.1, 0.047, 'sine')
        if (this.stage > 1 && beat % 4 === 0) this.ring(98, this.next, 0.13, 0.15, 'sine', true)
        if (this.stage > 1 && beat % 4 === 2)
          this.ring(pitch * 2, this.next, 0.065, 0.024, 'triangle')
      }
      this.next += interval
    }
  }
  ring(hz, at, length, gain, type, drop = false) {
    const osc = this.context.createOscillator(),
      v = this.context.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(hz, at)
    if (drop) osc.frequency.exponentialRampToValueAtTime(42, at + length)
    v.gain.setValueAtTime(0, at)
    v.gain.linearRampToValueAtTime(gain, at + 0.012)
    v.gain.exponentialRampToValueAtTime(0.0001, at + length)
    osc.connect(v).connect(this.master)
    osc.start(at)
    osc.stop(at + length + 0.01)
  }
}
