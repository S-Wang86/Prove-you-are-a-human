import test from 'node:test'
import assert from 'node:assert/strict'
import { app, verify, puzzle, settings } from '../server.js'
const conf = {
  mode: 'live',
  origin: 'https://game.example',
  hostname: 'game.example',
  sitekey: 'pub',
  secret: 'private',
}
test('production requires live keys and origin, local fallback only on explicit dev', () => {
  assert.throws(() => settings({}))
  assert.throws(() =>
    settings({
      TURNSTILE_SITE_KEY: '3x00000000000000000000FF',
      TURNSTILE_SECRET_KEY: 'fake',
      GAME_ORIGIN: conf.origin,
    }),
  )
  assert.throws(() => settings({ TURNSTILE_SITE_KEY: 'pub' }, true))
  assert.equal(settings({}, true).mode, 'local')
  assert.deepEqual(
    settings({
      TURNSTILE_SITE_KEY: 'pub',
      TURNSTILE_SECRET_KEY: 'private',
      GAME_ORIGIN: conf.origin,
    }),
    conf,
  )
})
test('Siteverify request and rejection of mismatched responses', async () => {
  const send = (data) => async (url, options) => {
    assert.equal(url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify')
    assert.equal(options.body.get('secret'), 'private')
    assert.equal(options.body.get('response'), 'sample')
    return Response.json(data)
  }
  const ok = { success: true, hostname: conf.hostname, action: 'human_transfer' }
  assert.equal(await verify(conf, 'sample', send(ok)), true)
  for (const bad of [{ success: false }, { action: 'login' }, { hostname: 'other.example' }])
    assert.equal(await verify(conf, 'sample', send({ ...ok, ...bad })), false)
  for (const bad of ['', 'x'.repeat(2049), null])
    assert.equal(await verify(conf, bad, send(ok)), false)
  await assert.rejects(verify(conf, 'sample', async () => new Response(null, { status: 503 })))
})
test('real generator outputs paths and legal target counts', () => {
  for (let i = 0; i < 12; i++) {
    const text = puzzle(0),
      grid = puzzle(1)
    assert.match(text.answer, /^[A-Z0-9]{5}$/)
    const svg = Buffer.from(text.images[0].split(',')[1], 'base64').toString()
    assert.match(svg, /<path/)
    assert.ok(!svg.includes('<text'))
    assert.equal(grid.images.length, 9)
    const expected = grid.answer.split(',')
    assert.ok(expected.length >= 2 && expected.length <= 4)
    assert.equal(new Set(expected).size, expected.length)
  }
})
async function fixture(t, config = conf) {
  let time = 0
  const server = app(config, {
    check: async (_, token) => token === 'test',
    now: () => time,
    generate: (i) => ({ images: [], answer: i === 4 ? '65' : i ? '0,2' : 'ABCDE' }),
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port
  async function post(path, data = {}, expected = 200, origin = conf.origin) {
    const res = await fetch(url + '/api/' + path, {
      method: 'POST',
      body: JSON.stringify(data),
      headers: { 'Content-Type': 'application/json', Origin: origin },
    })
    assert.equal(res.status, expected)
    return res.json()
  }
  return { url, post, advance: (ms) => (time += ms) }
}
test('origin, private paths, session gate and one-use questions', async (t) => {
  const { post, url, advance } = await fixture(t)
  for (const p of ['/server.js', '/.env', '/.git/config', '/package.json'])
    assert.equal((await fetch(url + p)).status, 404)
  assert.deepEqual(await post('config'), { mode: 'live', sitekey: 'pub', action: 'human_transfer' })
  await post('start', {}, 403)
  await post('start', { token: 'test' }, 403, 'https://unrelated.example')
  const { id } = await post('start', { token: 'test' })
  await post('puzzle', { id: 'bad' }, 410)
  const first = await post('puzzle', { id })
  assert.equal(first.answer, undefined)
  const check = (task, answer, code) => post('answer', { id, answer, nonce: task.nonce }, code)
  assert.equal((await check(first, 'bad')).passed, false)
  await check(first, 'ABCDE', 409)
  const stale = await post('puzzle', { id })
  advance(180000)
  await check(stale, 'ABCDE', 409)
  const fresh = await post('puzzle', { id })
  assert.equal((await check(fresh, ' abcde ')).step, 1)
  const grid = await post('puzzle', { id })
  assert.equal(grid.step, 1)
  assert.equal((await check(grid, '0,2')).step, 2)
  assert.equal((await check(await post('puzzle', { id }), '0,2')).step, 3)
  const result = await check(await post('puzzle', { id }), '0,2')
  assert.equal(result.step, 4)
  const gate = await post('puzzle', { id })
  assert.ok(gate.checkpoint)
  assert.equal(gate.images, undefined)
  await post('puzzle', { id, token: 'bad' }, 403)
  await post('answer', { id, answer: '65' }, 409)
  const slide = await post('puzzle', { id, token: 'test' })
  assert.equal((await check(slide, '63')).step, 5)
  for (let i = 5; i < 8; i++)
    assert.equal((await check(await post('puzzle', { id }), '0,2')).step, i + 1)
  assert.equal((await post('puzzle', { id })).cleared, true)
  advance(1800000)
  await post('puzzle', { id }, 410)
})
test('Cloudflare sandbox is loopback only and testing responses cannot start live sessions', async () => {
  const sandbox = settings({ TURNSTILE_SANDBOX: '1' }, true)
  assert.equal(sandbox.mode, 'sandbox')
  assert.throws(() => settings({ TURNSTILE_SANDBOX: '1' }))
  assert.throws(() => settings({ TURNSTILE_SANDBOX: '1', TURNSTILE_SECRET_KEY: 'something' }, true))
  const mock = async () =>
    Response.json({
      success: true,
      metadata: { result_with_testing_key: true },
      action: 'human_transfer',
      hostname: conf.hostname,
    })
  assert.equal(await verify(sandbox, 'dummy', mock), true)
  assert.equal(await verify(conf, 'dummy', mock), false)
})

test('last life still offers an objection, failed duel cannot be reused', async (t) => {
  const { post } = await fixture(t)
  const { id } = await post('start', { token: 'test' })
  let failed
  for (let i = 0; i < 3; i++) {
    const task = await post('puzzle', { id })
    assert.equal(task.lives, 3 - i)
    failed = await post('answer', { id, nonce: task.nonce, answer: 'wrong' })
    assert.equal(failed.lives, 2 - i)
    assert.ok(failed.duel.nonce)
    assert.equal(failed.duel.answer, undefined)
    assert.deepEqual(await post('puzzle', { id, recover: true }), failed)
  }
  assert.deepEqual(await post('puzzle', { id }), failed)
  const input = { id, nonce: failed.duel.nonce, answer: 'wrong', appeal: true }
  const rejected = await post('answer', input)
  assert.equal(rejected.denied, true)
  assert.equal(rejected.mistakes, 3)
  await post('answer', input, 409)
  assert.equal((await post('puzzle', { id })).denied, true)
})
test('successive appeals restore just one life and advance exactly one check', async (t) => {
  const { post } = await fixture(t)
  const { id } = await post('start', { token: 'test' })
  for (let i = 0; i < 2; i++) {
    const { nonce } = await post('puzzle', { id })
    await post('answer', { id, nonce, answer: 'wrong' })
  }
  for (let step = 0; step < 4; step++) {
    const { nonce } = await post('puzzle', { id })
    const failed = await post('answer', { id, nonce, answer: 'bad' })
    assert.equal(failed.lives, 0)
    const duel = (await post('puzzle', { id, recover: true })).duel
    assert.equal(duel.nonce, failed.duel.nonce)
    const proof = { id, nonce: duel.nonce, answer: duel.pattern }
    await post('answer', proof, 409)
    const result = await post('answer', { ...proof, appeal: true })
    assert.equal(result.step, step + 1)
    assert.equal(result.appeals, step + 1)
    assert.equal(result.lives, 1)
    await post('answer', { ...proof, appeal: true }, 409)
  }
})
test('retry forfeits a pending objection and lost duel does not cost another life', async (t) => {
  const { post } = await fixture(t)
  const { id } = await post('start', { token: 'test' })
  async function fail() {
    const { nonce } = await post('puzzle', { id })
    return (await post('answer', { id, nonce, answer: 'wrong' })).duel.nonce
  }
  const first = await fail(),
    second = await fail()
  await post('answer', { id, nonce: first, appeal: true, answer: 'ABCDE' }, 409)
  const rejected = await post('answer', { id, nonce: second, appeal: true, answer: 'wrong' })
  assert.equal(rejected.rejected, true)
  assert.equal(rejected.lives, 1)
  assert.equal((await post('puzzle', { id })).lives, 1)
})

test('midpoint verification checks hostname, dedicated action and session challenge', async () => {
  const check = (details) =>
    verify(
      conf,
      'token',
      async () =>
        Response.json({
          success: true,
          hostname: conf.hostname,
          action: 'human_recheck',
          cdata: 'this-session',
          ...details,
        }),
      'this-session',
    )
  assert.ok(await check({}))
  for (const bad of [
    { hostname: 'other.example' },
    { action: 'human_transfer' },
    { cdata: 'another-session' },
  ])
    assert.equal(await check(bad), false)
})
test('new server visual challenges have legal answers and image counts', () => {
  for (let i = 0; i < 25; i++) {
    const slide = puzzle(4),
      pair = puzzle(5),
      sum = puzzle(6),
      ink = puzzle(7)
    assert.ok(+slide.answer >= 38 && +slide.answer < 94)
    assert.equal(pair.images.length, 9)
    assert.equal(new Set(pair.answer.split(',')).size, 2)
    assert.ok(+sum.answer >= 1 && +sum.answer <= 26)
    assert.match(ink.answer, /^[0-3]$/)
    assert.equal(ink.images.length, 2)
  }
})
