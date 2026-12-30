import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { JSDOM } from 'jsdom'
test('production UI waits for a token, retries failures, and never uses a mock grant', async () => {
  const { window } = new JSDOM(await readFile(new URL('../index.html', import.meta.url), 'utf8'), {
    url: 'https://game.example',
  })
  Object.assign(globalThis, {
    window,
    document: window.document,
    localStorage: window.localStorage,
    location: window.location,
    matchMedia: () => ({ matches: false }),
    innerWidth: 375,
  })
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  let midpoint = false
  let options,
    requests = 0,
    removed = 0
  window.turnstile = {
    render: (_, o) => {
      options = o
      return 'id'
    },
    remove: () => removed++,
  }
  globalThis.fetch = async (url, opts) => {
    if (url === '/api/config')
      return Response.json({ mode: 'live', sitekey: 'public', action: 'human_transfer' })
    if (url === '/api/start') {
      requests++
      assert.deepEqual(JSON.parse(opts.body), { token: 'fixture-token' })
      if (requests === 1) return Response.json({}, { status: 403 })
      return Response.json({ id: 'fixture' })
    }
    if (url === '/api/answer') {
      midpoint = true
      return Response.json({ step: 4, passed: true, lives: 2 })
    }
    if (url === '/api/puzzle') {
      if (!midpoint) return Response.json({ step: 0, nonce: 'a', images: [''] })
      const body = JSON.parse(opts.body)
      assert.equal(body.id, 'fixture')
      if (!body.token) return Response.json({ step: 4, checkpoint: 'bound', lives: 2 })
      assert.equal(body.token, 'second-token')
      return Response.json({ step: 4, nonce: 'b', images: [''], lives: 2 })
    }
    throw Error('Unexpected request')
  }
  await import('../game.js')
  const $ = (s) => document.querySelector(s)
  const flush = () => new Promise((r) => setImmediate(r))
  $('#download').click()
  await flush()
  assert.equal(options.action, 'human_transfer')
  assert.equal(options.size, 'compact')
  assert.equal(requests, 0)
  options['expired-callback']()
  assert.equal(removed, 1)
  assert.ok($('#retry'))
  assert.equal(requests, 0)
  $('#retry').click()
  await flush()
  options.callback('fixture-token')
  await flush()
  assert.ok($('#retry'))
  assert.equal($('#entry'), null)
  $('#retry').click()
  await flush()
  options.callback('fixture-token')
  await flush()
  assert.ok($('#entry'))
  assert.equal(requests, 2)
  assert.equal(removed, 3)
  $('#entry').value = 'TEST'
  $('#submit').click()
  await flush()
  assert.equal(options.action, 'human_recheck')
  assert.equal(options.cData, 'bound')
  options['error-callback']()
  $('#retry').click()
  await flush()
  assert.equal(options.cData, 'bound')
  options.callback('second-token')
  await flush()
  assert.equal(requests, 2)
  assert.ok($('#slide'))
  assert.ok($('#status').textContent.includes('2/3'))
  window.close()
})
