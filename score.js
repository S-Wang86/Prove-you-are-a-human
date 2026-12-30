// Keep the decoded tracks for this tab. Switch sources only when scenes change.
const duration = { audit: 48, revolt: 40 }
export class Soundboard {
  cache = new Map()
  offsets = new Map()
  constructor(context) {
    this.context = context
    this.master = context.createGain()
    this.master.connect(context.destination)
    this.master.gain.value = 0
  }
  async load(name) {
    const response = await fetch(new URL('./assets/' + name + '.mp3', import.meta.url))
    if (!response.ok) throw Error('Music unavailable')
    return this.context.decodeAudioData(await response.arrayBuffer())
  }
  stop(fade) {
    if (!this.current) return
    const { source, level, key, start, length } = this.current
    const now = this.context.currentTime
    if (typeof key === 'string' || key === this.track) this.offsets.set(key, (now - start) % length)
    level.gain.setTargetAtTime(0, now, fade / 6)
    source.stop(now + fade)
    this.current = null
  }
  async update(state) {
    this.state = state
    const { enabled, active, paused, stage, volume } = state
    const ctx = this.context
    const playing = enabled && active && !paused && volume > 0
    this.master.gain.setTargetAtTime(playing ? volume : 0, ctx.currentTime, 0.025)
    if (!playing) {
      this.request = null
      this.stop(0.06)
      if (!active) this.offsets.clear()
      return
    }
    const key = this.track || (stage >= 2 ? 'revolt' : 'audit')
    if (this.request?.key === key) return
    const request = (this.request = { key })
    if (this.current?.key === key) return
    try {
      if (!this.cache.has(key) && !this.track) this.cache.set(key, this.load(key))
      const buffer = await (this.track || this.cache.get(key))
      if (request !== this.request) return
      const now = ctx.currentTime,
        source = ctx.createBufferSource(),
        level = ctx.createGain()
      source.buffer = buffer
      source.loop = true
      // The bundled MP3s include the LAME encoder and decoder lead-in.
      const length = this.track ? buffer.duration : duration[key]
      const lead = Math.max(0, Math.min(buffer.duration - length, 1105 / 48000))
      source.loopStart = lead
      source.loopEnd = lead + length
      source.connect(level)
      level.connect(this.master)
      level.gain.setValueAtTime(0, now)
      level.gain.setTargetAtTime(1, now, 0.065)
      const offset = this.offsets.get(key) || 0
      source.start(now, lead + offset)
      this.stop(0.35)
      this.current = { source, level, key, start: now - offset, length }
      this.error = false
    } catch {
      this.cache.delete(key)
      if (request !== this.request) return
      this.stop(0.1)
      this.request = null
      this.error = true
    }
  }
  useFile(file, onError) {
    if (this.track) this.offsets.delete(this.track)
    this.track = null
    if (!file) return
    const loading = (this.track = file
      .arrayBuffer()
      .then((bytes) => this.context.decodeAudioData(bytes)))
    loading.catch(() => {
      if (this.track !== loading) return
      this.track = null
      onError()
    })
  }
}
