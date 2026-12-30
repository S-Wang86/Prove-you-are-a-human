import test from 'node:test'
import assert from 'node:assert/strict'
import { Soundboard } from '../score.js'

test('action rhythm uses a single clock and stops when hidden, muted or home', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  let notes = 0
  const param = {
    setTargetAtTime() {},
    linearRampToValueAtTime() {},
    setValueAtTime() {},
    exponentialRampToValueAtTime() {},
  }
  const ctx = {
    currentTime: 0,
    createGain: () => ({
      gain: param,
      connect() {
        return this
      },
    }),
    createOscillator: () => ({
      frequency: param,
      connect(next) {
        return next
      },
      start() {
        notes++
      },
      stop() {},
    }),
  }
  const player = new Soundboard(ctx)
  const state = { enabled: true, active: true, paused: false, stage: 0, volume: 0.42 }
  player.remember(520)
  player.update(state)
  const timer = player.timer
  player.update(state)
  assert.equal(player.timer, timer)
  t.mock.timers.tick(75)
  assert.equal(notes, 1)
  player.update({ ...state, paused: true })
  assert.equal(player.timer, null)
  ctx.currentTime = 5
  player.update({ ...state, stage: 3 })
  t.mock.timers.tick(75)
  ctx.currentTime += 0.1
  t.mock.timers.tick(40)
  assert.ok(notes > 2)
  player.update({ ...state, enabled: false })
  assert.equal(player.timer, null)
  player.update({ ...state, active: false })
  assert.deepEqual(player.notes, [])
})
