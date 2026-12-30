import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { Miniflare, Response, convertV4MiniflareOptions } from 'miniflare'
import { readFile } from 'node:fs/promises'

test('Worker validates provider, consumes a nonce only once and requires a second verification', async (t) => {
  const config = JSON.parse(await readFile(new URL('../wrangler.jsonc', import.meta.url)))
  const origin = 'https://game.example'
  const bundle = await build({
    stdin: {
      contents: `
      import {Exam} from './edge.js'
      export { default } from './edge.js'
      export class TestExam extends Exam {
        async fixtureAnswer() {return (await this.ctx.storage.get('exam')).task.answer}
      }
    `,
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm',
    external: ['cloudflare:workers'],
  })
  let checkpoint
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: bundle.outputFiles[0].text,
      compatibilityDate: config.compatibility_date,
      compatibilityFlags: config.compatibility_flags,
      bindings: {
        TURNSTILE_SITE_KEY: 'public',
        TURNSTILE_SECRET_KEY: 'fixture',
        GAME_ORIGIN: origin,
      },
      ratelimits: { CHECK_LIMIT: config.ratelimits[0] },
      durableObjects: { EXAMS: { className: 'TestExam', useSQLite: true } },
      outboundService: async (req) => {
        assert.equal(req.url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify')
        const data = new URLSearchParams(await req.text())
        assert.equal(data.get('secret'), 'fixture')
        return Response.json({
          success: data.get('response') === 'ok',
          hostname: 'game.example',
          action: checkpoint ? 'human_recheck' : 'human_transfer',
          cdata: checkpoint,
        })
      },
    }),
  )
  t.after(() => mf.dispose())
  async function post(path, data, expected = 200) {
    const res = await mf.dispatchFetch(origin + '/api/' + path, {
      method: 'POST',
      headers: { origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
    const info = await res.json()
    assert.equal(res.status, expected, path + ' returned ' + JSON.stringify(info).slice(0, 60))
    return info
  }
  await post('start', { token: 'bad' }, 403)
  const { id } = await post('start', { token: 'ok' })
  const state = await mf.getDurableObjectNamespace('EXAMS')
  const storage = state.get(state.idFromString(id))
  const task = await post('puzzle', { id })
  assert.ok(task.images[0].startsWith('data:image/svg+xml;base64,'))
  assert.equal(task.answer, undefined)
  const answer = await storage.fixtureAnswer()
  assert.equal(answer.length, 5)
  const attempt = () =>
    mf.dispatchFetch(origin + '/api/answer', {
      method: 'POST',
      headers: { origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, answer, nonce: task.nonce }),
    })
  const pair = await Promise.all([attempt(), attempt()])
  assert.deepEqual(pair.map((r) => r.status).sort(), [200, 409])
  const grid = await post('puzzle', { id })
  assert.equal(grid.images.length, 9)
  const pass = async (t) =>
    post('answer', { id, nonce: t.nonce, answer: await storage.fixtureAnswer() })
  assert.equal((await pass(grid)).step, 2)
  const rotate = await post('puzzle', { id })
  assert.equal(rotate.images.length, 1)
  assert.match(await storage.fixtureAnswer(), /^[1-7]$/)
  assert.equal((await pass(rotate)).step, 3)
  const sequence = await post('puzzle', { id })
  assert.equal(sequence.images.length, 12)
  assert.equal(new Set((await storage.fixtureAnswer()).split(',')).size, 3)
  const result = await post('answer', {
    id,
    nonce: sequence.nonce,
    answer: await storage.fixtureAnswer(),
  })
  assert.equal(result.step, 4)
  const gate = await post('puzzle', { id })
  assert.ok(gate.checkpoint)
  await post('puzzle', { id, token: 'ok' }, 403)
  checkpoint = gate.checkpoint
  const slide = await post('puzzle', { id, token: 'ok' })
  assert.equal(slide.step, 4)
  const failed = await post('answer', { id, nonce: slide.nonce, answer: '-1' })
  const duel = { id, nonce: failed.duel.nonce, appeal: true, answer: failed.duel.pattern }
  assert.equal((await post('answer', duel)).lives, 3)
  await post('answer', duel, 409)
  for (let i = 5; i < 8; i++) {
    const question = await post('puzzle', { id })
    assert.equal(question.step, i)
    await pass(question)
  }
  assert.equal((await post('puzzle', { id })).cleared, true)
})
