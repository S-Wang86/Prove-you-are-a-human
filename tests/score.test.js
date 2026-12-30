import test from 'node:test'
import assert from 'node:assert/strict'
import { Soundboard } from '../score.js'

function setup() {
  const sources = []
  const context = {
    currentTime: 0,
    createGain: () => ({ gain: { setTargetAtTime() {}, setValueAtTime() {} }, connect() {} }),
    createBufferSource: () => ({
      connect() {},
      start(time, offset) {
        sources.push(this)
        this.offset = offset
      },
      stop(time) {
        this.stopTime = time
      },
    }),
  }
  const player = new Soundboard(context)
  player.load = async (name) => ({ name, duration: name === 'audit' ? 48.024 : 40.032 })
  const update = (options) =>
    player.update({ enabled: true, active: true, paused: false, volume: 0.4, stage: 0, ...options })
  return { player, context, sources, update }
}
test('two full loops, scene crossfade, pause and mute preserve position, home resets', async () => {
  const { context, sources, update } = setup()
  await update()
  await update({ stage: 1 })
  assert.equal(sources.length, 1)
  assert.equal(sources[0].buffer.name, 'audit')
  assert.equal(sources[0].loop, true)
  assert.equal(sources[0].loopEnd - sources[0].loopStart, 48)
  context.currentTime = 52
  await update({ stage: 2 })
  assert.equal(sources[0].stopTime, 52.35)
  assert.equal(sources[1].buffer.name, 'revolt')
  assert.equal(sources[1].loopEnd - sources[1].loopStart, 40)
  context.currentTime = 55
  await update({ paused: true })
  assert.ok(sources[1].stopTime)
  context.currentTime = 60
  await update({ stage: 3 })
  assert.equal(sources[2].offset, 3 + sources[2].loopStart)
  await update({ enabled: false })
  assert.ok(sources[2].stopTime)
  await update()
  assert.equal(sources[3].offset, 4 + sources[3].loopStart)
  await update({ active: false })
  await update()
  assert.equal(sources[4].offset, sources[4].loopStart)
})
test('a stale download cannot restart audio or interrupt combat', async () => {
  const { player, update, sources } = setup()
  let resolve
  const pending = new Promise((r) => {
    resolve = r
  })
  player.load = (name) => (name === 'audit' ? pending : Promise.resolve({ name, duration: 40 }))
  const first = update()
  await update({ stage: 2 })
  resolve({ duration: 48 })
  await first
  assert.equal(sources.length, 1)
  assert.equal(sources[0].buffer.name, 'revolt')
})
test('decode failure can be retried, local track is optional', async () => {
  const { player, update, sources, context } = setup()
  const load = player.load
  player.load = async () => {
    throw Error()
  }
  await update()
  assert.equal(player.error, true)
  player.load = load
  await update()
  assert.equal(player.error, false)
  context.decodeAudioData = async () => ({ duration: 81 })
  player.useFile({ arrayBuffer: async () => [] })
  await update()
  assert.equal(sources[1].loopEnd, 81)
  player.useFile(null)
  await update()
  assert.equal(sources[2].buffer.name, 'audit')
})
