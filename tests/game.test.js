import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { JSDOM } from 'jsdom'
import { Battle } from '../battle.js'
import { challenge, newRun, downloadText } from '../rules.js'

test('one appeal cannot skip the entire campaign', () => {
  const state = newRun()
  assert.equal(challenge(state), false)
  Object.assign(state, { step: 5, failed: true, receipt: '123ABC' })
  assert.equal(challenge(state), true)
  assert.equal(challenge(state), false)
  assert.equal(state.step, 6)
  assert.equal(state.failed, false)
})
test('combat resolves shields, quick finish, timeout and frozen results', () => {
  const g = new Battle()
  g.targets.set('A', { type: 'shield', hp: 3 })
  g.hit('A')
  g.hit('A')
  g.hit('A')
  assert.equal(g.points, 0)
  g.hit('A')
  assert.equal(g.points, 1)
  g.targets.set('D', { type: 'elite' })
  g.hit('D')
  assert.equal(g.targets.get('D').type, 'quick')
  g.hit('D')
  assert.equal(g.points, 3)
  for (let i = 0; i < 20; i++) g.tick(5000)
  assert.equal(g.result, 'denied')
  assert.equal(g.misses, 3)
  g.hit('A')
  assert.equal(g.points, 3)
})
test('boss requires ten separate weak points', () => {
  const g = new Battle()
  g.wave = 2
  g.points = 19
  g.targets.set('X', { type: 'normal' })
  g.hit('X')
  assert.ok(g.offer.length === 3)
  g.choose(g.offer.find((c) => !['power', 'pierce', 'chain'].includes(c)) || g.offer[0])
  g.perks.clear()
  for (let i = 0; i < 10; i++) {
    g.tick(1000)
    const [k] = g.targets.keys()
    assert.equal(g.result, null)
    g.hit(k)
    g.hit(k)
  }
  assert.equal(g.result, 'beyond')
  assert.equal(g.health, 0)
})
test('download is 1024 bytes and available only for successful outcomes', () => {
  for (const key of ['human', 'admin', 'beyond'])
    assert.equal(Buffer.byteLength(downloadText(key, '123ABC')), 1024)
  for (const key of ['machine', 'denied']) assert.throws(() => downloadText(key, '123ABC'))
})

// Test only the local UI with deterministic fixtures. No third-party verification is run.
test('playable UI branches and replay, with synthetic API fixtures', async (t) => {
  const { window } = new JSDOM(await readFile(new URL('../index.html', import.meta.url), 'utf8'), {
    url: 'http://127.0.0.1:4173',
  })
  Object.assign(globalThis, {
    window,
    document: window.document,
    localStorage: window.localStorage,
    location: window.location,
    matchMedia: () => ({ matches: false }),
  })
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  window.HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  let step = 0,
    lives = 3,
    mistakes = 0,
    appeals = 0,
    offline = false
  globalThis.fetch = async (url, opts) => {
    if (offline) throw Error()
    if (url === '/api/config') return Response.json({ mode: 'local' })
    if (url === '/api/start') {
      step = 0
      lives = 3
      mistakes = 0
      appeals = 0
      return Response.json({ id: 'fixture' })
    }
    if (url === '/api/puzzle')
      return Response.json({
        step,
        lives,
        mistakes,
        appeals,
        images: Array([1, 9, 1, 12][step]).fill(''),
        nonce: 'fixture',
      })
    assert.equal(url, '/api/answer')
    const { answer, appeal, nonce } = JSON.parse(opts.body)
    if (appeal) {
      assert.equal(nonce, 'proof')
      appeals++
      lives++
    } else if (answer === 'WRONG') {
      mistakes++
      lives--
      return Response.json({
        step,
        passed: false,
        lives,
        mistakes,
        appeals,
        evidence: { nonce: 'proof', images: [''] },
      })
    }
    step++
    return Response.json({
      step,
      passed: true,
      lives,
      mistakes,
      appeals,
      receipt: step === 4 ? '123ABC' : undefined,
    })
  }
  let raf,
    clock = performance.now()
  globalThis.requestAnimationFrame = (f) => {
    raf = f
    return 1
  }
  globalThis.cancelAnimationFrame = () => {
    raf = null
  }
  await import('../game.js')
  const $ = (s) => document.querySelector(s)
  const click = (s) => {
    assert.ok($(s), s + ' missing at ' + $('#panel').textContent)
    $(s).click()
  }
  const flush = () => new Promise((r) => setImmediate(r))
  const enter = (v) => {
    $('#entry').value = v
    click('#submit')
  }
  const pick = (label) => {
    const b = [...document.querySelectorAll('.stack button')].find((el) => el.textContent === label)
    assert.ok(b, 'missing option ' + label)
    b.click()
  }
  const start = async () => {
    click('#download')
    await flush()
    enter('TEST')
    await flush()
    click('.grid button')
    click('#submit')
    await flush()
    click('#right')
    click('#submit')
    await flush()
    assert.equal($('#submit').disabled, true)
    for (const tile of [...document.querySelectorAll('.grid button')].slice(0, 3)) tile.click()
    click('#submit')
    await flush()
    click('#next')
    enter('123ABC')
    const ink = $('.loud').style.color
    pick(
      {
        'rgb(255, 117, 109)': 'RED',
        'rgb(119, 185, 255)': 'BLUE',
        'rgb(190, 237, 87)': 'GREEN',
        'rgb(255, 205, 92)': 'YELLOW',
      }[ink],
    )
    enter('NAMUH MA I')
    const order = []
    for (let i = 1; i <= 5; i++) {
      t.mock.timers.tick(400 + (i === 1 ? 0 : 320))
      order.push($('.lit').id)
    }
    t.mock.timers.tick(900)
    for (const k of order) click('#' + k)
    $('#range').value = '887'
    click('#more')
    click('#submit')
    assert.ok($('#robot'))
  }
  function complete() {
    t.mock.timers.tick(4100)
    click('#patient')
    click('#box2')
    click('#box1')
    click('#submit')
    for (const n of [512, 256, 128, 96, 32]) {
      const b = [...document.querySelectorAll('[id^=block]')].find(
        (b) => b.textContent === n + ' B',
      )
      b.click()
    }
    click('#submit')
    pick('None')
    pick('human.txt')
  }
  const ending = (title) => {
    assert.equal($('h2').textContent, title)
    click('#restart')
  }
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
  offline = true
  click('#download')
  await flush()
  assert.ok($('#retry'))
  offline = false
  click('#retry')
  await flush()
  enter('WRONG')
  await flush()
  assert.match($('#status').textContent, /2\/3/)
  click('#object')
  click('#back')
  click('#lang')
  assert.match($('#status').textContent, /2\/3/)
  click('#lang')
  click('#object')
  enter('TEST')
  await flush()
  click('#continue')
  await flush()
  assert.ok($('.grid'))
  assert.match($('#status').textContent, /3\/3/)
  click('#home')
  click('#confirmHome')
  await start()
  complete()
  ending('Perfect Machine')
  await start()
  click('#robot')
  click('#retry')
  complete()
  ending('Certified Human')
  await start()
  click('#receipt')
  click('#audit')
  enter('123ABC')
  ending('Administrator')
  await start()
  for (let i = 0; i < 2; i++) {
    click('#robot')
    click('#retry')
  }
  click('#robot')
  assert.equal($('#retry'), null)
  click('#object')
  click('#back')
  assert.equal($('#retry'), null)
  click('#object')
  pick('#123ABC')
  click('#continue')
  assert.ok($('#box2'))
  assert.match($('#status').textContent, /1\/3/)
  click('#submit')
  click('#object')
  pick('#123ABC')
  click('#continue')
  assert.ok($('#block0'))
  click('#submit')
  click('#quit')
  ending('Access Denied')
  await start()
  click('#fight')
  click('#begin')
  for (let i = 0; i < 650 && raf; i++) {
    $('.live')?.click()
    $('[data-card]')?.click()
    raf((clock += 100))
    for (const b of document.querySelectorAll('.target')) b.click()
  }
  assert.equal(raf, null)
  ending('Beyond Human')
  assert.ok($('#archive').textContent.includes('5/5'))
  click('#lang')
  assert.equal($('#download').textContent, '下载文件')
  window.close()
})
test('untimed tutorial, unique drafts, no timer under upgrade overlay', () => {
  const g = new Battle(true)
  for (const k of 'ASD') {
    g.tick(60000)
    while (g.targets.has(k)) g.hit(k)
  }
  assert.equal(g.lesson, 4)
  assert.equal(g.misses, 0)
  assert.equal(g.points, 0)
  g.lesson = 0
  for (let n = 0; n < 3; n++) {
    for (let i = 0; i < 20 && !g.offer.length; i++) {
      g.spawn('D', 'normal', 20)
      g.hit('D')
    }
    assert.equal(new Set(g.offer).size, 3)
    g.tick(8000)
    assert.equal(g.targets.size, 0)
    assert.ok(g.offer.every((k) => !g.perks.has(k)))
    assert.equal(g.choose('nonexistent'), false)
    assert.equal(g.choose(g.offer[0]), true)
    assert.equal(g.choose(g.offer[0]), false)
  }
  assert.ok(g.boss)
  assert.equal(g.perks.size, 3)
})
test('charge, pulse, shield piercing and a single safety net', () => {
  const g = new Battle()
  g.perks = new Set(['charge', 'second', 'pierce'])
  for (let n = 0; n < 4; n++) {
    g.spawn('Q', 'shield', 2000)
    g.hit('Q')
  }
  assert.equal(g.energy, 100)
  g.spawn('A', 'normal', 2000)
  assert.equal(g.pulse(), true)
  assert.equal(g.energy, 0)
  assert.equal(g.offer.length, 3)
  assert.equal(g.pulse(), false)
  g.choose(g.offer[0])
  g.misses = g.max - 1
  g.miss()
  assert.equal(g.lives, 1)
  assert.equal(g.energy, 100)
  g.miss()
  assert.equal(g.result, 'denied')
})

test('core drafts, exclusive evolutions, one reroll and timed freezes', () => {
  for (const core of ['ice', 'arc', 'blood']) {
    const g = new Battle()
    g.startDraft()
    assert.equal(g.offer.length, 3)
    assert.ok(g.choose(core))
    assert.equal(g.wave, 0)
    assert.equal(g.lives, core === 'blood' ? 2 : 3)
    g.draft()
    const previous = g.offer.slice()
    assert.ok(g.reroll())
    assert.equal(g.reroll(), false)
    assert.ok(g.offer.every((id) => !previous.includes(id)))
    assert.ok(g.choose(g.offer.find((id) => g.links(id))))
    assert.ok(g.evolved)
    g.combo = core === 'ice' ? 3 : core === 'blood' ? 2 : 1
    g.spawn('A', 'normal', 1000)
    g.spawn('S', 'normal', 1000)
    g.hit('A')
    assert.equal(g.effect, core)
    if (core === 'ice') {
      g.tick(1500)
      assert.equal(g.targets.get('S').left, 1000)
      assert.equal(g.freeze, 500)
    } else if (core === 'arc') assert.equal(g.targets.size, 0)
    else assert.equal(g.lives, 3)
  }
})

test('combat inherits health and cannot trade its last life or heal beyond three', () => {
  const g = new Battle(false, 1)
  g.startDraft()
  assert.ok(g.choose('blood'))
  assert.equal(g.lives, 1)
  g.offer = ['armor']
  g.choose('armor')
  assert.equal(g.lives, 3)
  const injured = new Battle(true, 2)
  injured.tick(120000)
  assert.equal(injured.lives, 2)
})
