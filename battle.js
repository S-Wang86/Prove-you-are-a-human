import { maxLives, shuffle, arenaKeys as keys } from './rules.js'
const thresholds = [5, 12, 20]
const cores = ['arc', 'ice', 'blood']
const catalysts = { arc: ['charge', 'chain'], ice: ['clock', 'focus'], blood: ['power', 'pierce'] }
const colors = { arc: '#52e7ff', ice: '#c7a2ff', blood: '#ff806a' }
const cards = {
  arc: [
    'ϟ',
    'Arc relay',
    '电弧中继',
    'Every third hit adds 1 point, chains if possible or deals +5 to the boss.',
    '每三连击加 1 分并弹射，或追加 5 点首领伤害。',
  ],
  ice: [
    '❄',
    'Time lock',
    '时停回路',
    'Every fourth hit freezes enemies for 1.2 s. Deal +5 while frozen.',
    '每四连击冻结全场 1.2 秒。冻结中攻击首领伤害 +5。',
  ],
  blood: [
    '◈',
    'Blood pact',
    '血色契约',
    'Pay 1 heart if you have a spare. Boss damage +7. Heal every 5 hits.',
    '保留最后一颗心，最多献祭一颗。首领伤害 +7，每五连击回血。',
  ],
  echo: [
    '⟲',
    'Aftershock',
    '余震',
    'Pulse refunds 40 energy and deals 10 more boss damage.',
    '脉冲返还 40 能量，首领伤害额外 +10。',
  ],
  riposte: [
    '✧',
    'Reversal',
    '逆转',
    'A miss grants 55 energy. Below half health, deal +5 boss damage.',
    '漏击充能 55。生命低于一半时首领伤害 +5。',
  ],
  prism: [
    '◇',
    'Prism',
    '棱镜',
    'Elites fall in a single strike. Deal +4 to an enraged boss.',
    '一击击倒精英。对狂暴首领伤害 +4。',
  ],

  clock: ['◷', 'Time warp', '时间扭曲', 'Targets last 40% longer.', '目标停留时间增加 40%。'],
  power: [
    '✹',
    'Overclock',
    '超频',
    'Deal 6 extra damage per boss hit.',
    '每次命中首领额外造成 6 点伤害。',
  ],
  armor: ['✚', 'Restore', '紧急修复', 'Recover two hearts, up to three.', '恢复两颗心，上限三颗。'],
  pierce: [
    '⚡',
    'Piercing shot',
    '穿甲弹',
    'One strike destroys blue shields. Boss hits +2.',
    '一击消灭蓝盾，首领伤害加 2。',
  ],
  charge: [
    '✦',
    'Capacitor',
    '储能器',
    'Charge twice as fast. Start with a full pulse.',
    '充能速度翻倍，立即充满脉冲。',
  ],
  chain: [
    '◆',
    'Chain reaction',
    '连锁反应',
    'Every third combo kill adds 1 point or 8 boss damage.',
    '每三连击额外得 1 分或对首领追加 8 点伤害。',
  ],
  focus: [
    '◎',
    'Last stand',
    '绝地反击',
    'At 2 lives or less, slow time by 45%.',
    '剩余生命不超过 2 时，时间减速 45%。',
  ],
  second: [
    '✧',
    'Safety net',
    '保险丝',
    'Survive one lethal miss and refill pulse.',
    '抵挡一次致命漏击并充满脉冲。',
  ],
}
export class Battle {
  wave = 0
  points = 0
  misses = 0
  max = maxLives
  health = 100
  combo = 0
  best = 0
  energy = 0
  wait = 0
  targets = new Map()
  result = null
  offer = []
  perks = new Set()
  saved = false
  core = null
  rerolls = 1
  freeze = 0
  effect = ''
  linkedKey = ''
  shots = 0
  get evolved() {
    return !!this.core && catalysts[this.core].some((id) => this.perks.has(id))
  }
  links(id) {
    return this.core && !this.evolved && catalysts[this.core].includes(id)
  }
  startDraft() {
    if (this.lesson || this.core || this.stopped || this.points) return
    this.offer = shuffle(cores)
  }
  draft(exclude = []) {
    const pool = shuffle(
      Object.keys(cards).filter(
        (k) => !cores.includes(k) && !this.perks.has(k) && !exclude.includes(k),
      ),
    )
    const link = pool.find((k) => this.links(k))
    this.offer = link ? [link, ...pool.filter((k) => !this.links(k)).slice(0, 2)] : pool.slice(0, 3)
  }
  reroll() {
    if (!this.rerolls || !this.offer.length || this.offer.some((k) => cores.includes(k)))
      return false
    this.rerolls--
    this.draft(this.offer)
    return true
  }
  constructor(training = false, lives = maxLives) {
    this.misses = maxLives - lives
    this.lesson = training ? 1 : 0
  }
  get boss() {
    return this.wave === 3
  }
  get lives() {
    return this.max - this.misses
  }
  get stopped() {
    return this.result || this.offer.length || this.lesson === 4
  }
  spawn(key, type, life) {
    this.targets.set(key, { key, type, left: life, life, hp: type === 'shield' ? 3 : 1 })
  }
  miss() {
    this.combo = 0
    this.misses++
    if (this.perks.has('riposte')) this.energy = Math.min(100, this.energy + 55)
    if (this.lives === 0) {
      if (this.perks.has('second') && !this.saved) {
        this.saved = true
        this.misses--
        this.energy = 100
      } else this.result = 'denied'
    }
  }
  tick(ms) {
    if (this.stopped) return
    if (this.lesson) {
      if (!this.targets.size)
        this.spawn('ASD'[this.lesson - 1], ['normal', 'shield', 'elite'][this.lesson - 1], 1)
      return
    }
    if (this.freeze > 0) {
      this.freeze = Math.max(0, this.freeze - ms)
      return
    }
    if (this.perks.has('focus') && this.lives <= 2) ms *= 0.55
    for (const [key, t] of this.targets) {
      t.left -= ms
      if (t.left <= 0) {
        this.targets.delete(key)
        this.miss()
        if (this.result) return
      }
    }
    this.wait -= ms
    if (this.wait > 0 || this.targets.size >= [2, 3, 4, 4][this.wave]) return
    const key = shuffle([...keys]).find((k) => !this.targets.has(k))
    const roll = Math.random()
    const kind = this.boss
      ? 'weak'
      : this.wave === 2 && roll < 0.32
        ? 'elite'
        : this.wave && roll < 0.6
          ? 'shield'
          : 'normal'
    const life = { weak: 1650, elite: 2450, shield: 2850, normal: 2200 }[kind]
    const speed = this.boss && this.health <= 50 ? 0.8 : 1
    this.spawn(key, kind, life * (this.perks.has('clock') ? 1.4 : 1) * speed)
    if (this.boss && this.core && ++this.shots % 3 === 0 && this.targets.size < 4) {
      const other = shuffle([...keys]).find((k) => !this.targets.has(k))
      this.spawn(other, 'weak', life * speed * 1.35)
    }
    this.wait = ([860, 830, 665, 680][this.wave] + Math.random() * 160) * speed
  }
  choose(id) {
    if (!this.offer.includes(id)) return false
    if (cores.includes(id)) {
      this.core = id
      if (id === 'blood') this.misses = Math.min(this.max - 1, this.misses + 1)
      this.offer = []
      this.wait = 220
      return true
    }
    this.perks.add(id)
    if (id === 'armor') {
      this.misses = Math.max(this.misses - 2, 0)
    }
    if (id === 'charge') this.energy = 100
    this.offer = []
    this.wave++
    this.wait = 350
    return true
  }
  progress() {
    if (this.boss) {
      this.health = Math.max(0, this.health)
      if (!this.health) this.result = 'beyond'
    } else if (this.points >= thresholds[this.wave]) {
      this.points = thresholds[this.wave]
      this.draft()
      this.targets.clear()
    }
  }
  pulse() {
    if (this.lesson || this.stopped || this.energy < 100 || (!this.targets.size && !this.boss))
      return false
    this.energy = this.perks.has('echo') ? 40 : 0
    if (this.boss) this.health -= this.perks.has('echo') ? 30 : 20
    else this.points += this.targets.size
    this.targets.clear()
    this.wait = 380
    this.progress()
    return true
  }
  hit(key, kbd = false) {
    const t = this.targets.get(key)
    if (!t || this.stopped) return
    this.effect = ''
    this.linkedKey = ''
    if (t.type === 'shield' && !this.perks.has('pierce')) {
      t.hp = kbd ? 0 : t.hp - 1
      if (!t.hp) t.type = 'normal'
      return 'break'
    }
    if (t.type === 'elite' && !this.perks.has('prism')) {
      t.type = 'quick'
      t.life = t.left = this.perks.has('clock') ? 1400 : 1050
      return 'finish'
    }
    this.targets.delete(key)
    if (this.lesson) {
      this.lesson++
      return 'clear'
    }
    this.combo++
    this.best = Math.max(this.best, this.combo)
    this.energy = Math.min(100, this.energy + (this.perks.has('charge') ? 30 : 15))
    const chain = this.perks.has('chain') && this.combo % 3 === 0
    let bonus = 0
    if (this.core === 'arc' && this.combo % (this.evolved ? 2 : 3) === 0) {
      this.effect = 'arc'
      if (this.boss) bonus += 5
      else {
        this.linkedKey = this.targets.keys().next().value
        if (this.linkedKey) this.targets.delete(this.linkedKey)
        else this.energy = Math.min(100, this.energy + 20)
        this.points++
      }
    }
    if (this.core === 'ice') {
      if (this.combo % 4 === 0) {
        this.freeze = this.evolved ? 2000 : 1200
        this.effect = 'ice'
      }
      if (this.freeze) bonus += this.evolved ? 10 : 5
    }
    if (this.core === 'blood') {
      bonus += 7
      if (this.combo % (this.evolved ? 3 : 5) === 0) {
        this.effect = 'blood'
        if (this.misses) this.misses--
        else this.energy = Math.min(100, this.energy + 35)
      }
    }
    if (this.perks.has('riposte') && this.lives < this.max / 2) bonus += 5
    if (this.perks.has('prism') && this.health <= 50) bonus += 4
    if (this.boss) {
      this.health -=
        bonus +
        10 +
        (this.perks.has('power') ? 6 : 0) +
        (this.perks.has('pierce') ? 2 : 0) +
        (chain ? 8 : 0)
    } else this.points += (['quick', 'elite'].includes(t.type) ? 2 : 1) + (chain ? 1 : 0)
    this.progress()
    return chain ? 'chain' : 'clear'
  }
}
// A failed check has already cost one life. A duel puts time, not another life, at stake.
export class Duel extends Battle {
  time = 15000
  hits = ''
  constructor(pattern, lives) {
    super(false, lives)
    this.pattern = pattern
    this.wave = 3
    this.wait = 950
    this.core = 'arc'
  }
  tick(ms) {
    if (this.stopped) return
    if (this.wait > 0) {
      this.wait = Math.max(0, this.wait - ms)
      if (this.wait > 0) return
    }
    if (!this.targets.size) this.spawn(this.pattern[this.hits.length], 'weak', this.time)
    const active = this.targets.values().next().value
    if (this.freeze > 0) {
      this.freeze = Math.max(0, this.freeze - ms)
      return
    }
    this.time = Math.max(0, this.time - ms)
    active.left = this.time
    if (!this.time) this.result = 'denied'
  }
  hit(key) {
    if (this.stopped || !this.targets.has(key)) return
    this.targets.clear()
    this.hits += key
    this.combo++
    this.best = this.combo
    this.energy = Math.min(100, this.energy + 25)
    this.health = Math.ceil(100 * (1 - this.hits.length / this.pattern.length))
    this.effect = this.combo % 3 === 0 ? 'arc' : ''
    this.linkedKey = this.pattern[this.hits.length]
    if (!this.health) this.result = 'beyond'
    else this.tick(0)
    return 'clear'
  }
  pulse() {
    if (this.stopped || this.energy < 100 || this.freeze) return false
    this.energy = 0
    this.freeze = 2500
    return true
  }
}
export function play(
  panel,
  tr,
  finish,
  tone,
  {
    pattern,
    training = false,
    practice = false,
    lives = maxLives,
    pace = () => {},
    trained = () => {},
  } = {},
) {
  const game = pattern ? new Duel(pattern, lives) : new Battle(training, lives)
  if (!training && !pattern) game.startDraft()
  let paused = false,
    last = performance.now(),
    frame,
    disposed = false,
    previous = '',
    overlay = '',
    enraged = false
  panel.innerHTML = `<section class="deck">
    <div class="hud"><div><strong id="phase"></strong><span id="points"></span></div>
    <div id="lives"></div><button id="pause"></button></div>
    <div class="gauge"><i></i></div>
    <div class="arena">
      <div class="backdrop"></div><div class="scan"></div>
      <div class="bannerFX" aria-hidden="true"></div>
      <div class="overlay" hidden></div>
    </div>
    <div class="controlbar"><div class="streak"><b id="combo"></b>COMBO</div>
      <div id="guide"></div><button id="pulse"></button></div>
    <div id="build"></div></section>`
  const find = (id) => panel.querySelector(id)
  const arena = find('.arena'),
    pause = find('#pause'),
    layer = find('.overlay'),
    pulse = find('#pulse')
  function toggle(value) {
    paused = value
    last = performance.now()
    pause.textContent = paused ? tr('Resume', '继续') : tr('Pause', '暂停')
    draw()
  }
  const hide = () => {
    if (document.hidden) toggle(true)
  }
  function announce(text) {
    const fx = find('.bannerFX')
    fx.textContent = text
    fx.classList.remove('playFX')
    void fx.offsetWidth
    fx.classList.add('playFX')
  }
  function burst(k, text, bad = false) {
    const i = keys.indexOf(k),
      el = document.createElement('span')
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    el.className = 'burst' + (bad ? ' hurt' : '')
    el.style.left = (i % 3) * 33.33 + 16.66 + '%'
    el.style.top = Math.floor(i / 3) * 33.33 + 16.66 + '%'
    el.textContent = text
    arena.append(el)
    el.onanimationend = () => el.remove()
    if (arena.querySelectorAll('.burst').length > 8) arena.querySelector('.burst').remove()
    if (bad && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
      arena.animate?.(
        [
          { transform: 'translateX(-5px)' },
          { transform: 'translateX(5px)' },
          { transform: 'none' },
        ],
        150,
      )
  }
  function impact(key) {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const i = keys.indexOf(key)
    const ring = document.createElement('i')
    ring.className = 'shockwave'
    ring.style.left = (((i % 3) + 0.5) * 100) / 3 + '%'
    ring.style.top = ((Math.floor(i / 3) + 0.5) * 100) / 3 + '%'
    arena.append(ring)
    ring.onanimationend = () => ring.remove()
    if (arena.querySelectorAll('.shockwave').length > 6) arena.querySelector('.shockwave').remove()
    find('.backdrop').animate?.(
      [{ transform: 'scale(1.07)', filter: 'brightness(1.65)' }, { transform: 'scale(1)' }],
      170,
    )
  }
  function hit(key, kbd) {
    if (disposed || paused) return
    const hp = game.health,
      score = game.points
    const event = game.hit(key, kbd)
    if (!event) return
    const feedback =
      event === 'break'
        ? tr('CRACK', '破盾')
        : event === 'finish'
          ? 'F !'
          : event === 'chain'
            ? tr('CHAIN', '连锁')
            : game.lesson
              ? '✓'
              : game.boss
                ? '−' + (hp - game.health)
                : '+' + (game.points - score)
    burst(key, feedback)
    if (game.boss) impact(key)
    if (game.effect) {
      const label = {
        arc: tr('ARC', '连锁闪电'),
        ice: tr('FREEZE', '时停'),
        blood: tr('DRAIN', '汲取'),
      }[game.effect]
      burst(game.linkedKey || 'S', label)
      if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        const a = keys.indexOf(key),
          b = keys.indexOf(game.linkedKey || 'S')
        const ray = document.createElement('i')
        ray.className = 'arcRay'
        const point = (i) => [
          (((i % 3) + 0.5) * arena.clientWidth) / 3,
          ((Math.floor(i / 3) + 0.5) * arena.clientHeight) / 3,
        ]
        const [x, y] = point(a),
          [u, v] = point(b)
        ray.style.cssText = `left:${x}px;top:${y}px;width:${Math.hypot(x - u, y - v)}px;transform:rotate(${Math.atan2(v - y, u - x)}rad)`
        arena.append(ray)
        ray.onanimationend = () => ray.remove()
        arena.animate?.(
          [{ boxShadow: 'inset 0 0 92px ' + colors[game.core] }, { boxShadow: 'none' }],
          390,
        )
      }
    }
    tone(event === 'break' ? 180 : event === 'finish' ? 840 : 300 + (game.combo % 9) * 65)
    if (game.boss && game.health <= 50 && !enraged) {
      enraged = true
      announce(tr('OVERCLOCK', '首领狂暴'))
    }
    if (game.lesson) game.tick(0)
    draw()
  }
  function discharge() {
    if (!paused && !disposed && game.pulse()) {
      if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
        find('.scan').animate?.(
          [
            { backgroundColor: '#c7f6ffb0', transform: 'scale(.12)', borderRadius: '50%' },
            { backgroundColor: 'transparent', transform: 'scale(1.5)', borderRadius: '50%' },
          ],
          380,
        )
      announce(pattern ? tr('TIME LOCK', '時間凍結') : tr('PULSE', '脉冲爆发'))
      tone(85)
      draw()
    }
  }
  function keydown(e) {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]'))
      return
    const key = e.key.toUpperCase()
    if (key === 'ESCAPE') {
      toggle(!paused)
      return
    }
    if (paused) return
    if (key === ' ' && !game.stopped && !game.lesson) {
      e.preventDefault()
      discharge()
      return
    }
    if (key === 'F') hit([...game.targets.values()].find((t) => t.type === 'quick')?.key, true)
    else hit(key, true)
  }
  function upgrade(id) {
    const evolves = game.links(id)
    if (!game.choose(id)) return
    tone(755)
    draw()
    announce(
      evolves
        ? tr('EVOLVED', '核心进化')
        : game.boss
          ? tr('BOSS · THE EYE', '首领 · 审判之眼')
          : tr('WAVE ', '第 ') + (game.wave + 1) + tr('', ' 波'),
    )
  }
  function renderLayer() {
    const next = paused ? 'pause' : game.lesson === 4 ? 'done' : game.offer.length ? 'offer' : ''
    const identity = next + '/' + game.offer.join(',')
    if (overlay === identity) return
    overlay = identity
    layer.hidden = !next
    layer.innerHTML = ''
    if (next === 'pause') {
      layer.innerHTML = `<h3>${tr('Paused', '已暂停')}</h3><button class="btn resume">${tr('Resume', '继续')}</button>`
      find('.resume').onclick = () => toggle(false)
      if (practice) {
        layer.insertAdjacentHTML(
          'beforeend',
          '<button class="text leave">' + tr('Exit practice', '退出训练') + '</button>',
        )
        find('.leave').onclick = () => {
          dispose()
          finish('exit', game.best)
        }
      }
    } else if (next === 'done') {
      layer.innerHTML = `<h3>${tr('Drill complete', '训练完成')}</h3>
        <p>${tr('Build a combo. At 100%, use Pulse to clear targets or damage the boss. Choose one upgrade after each wave.', '保持连击。能量满时用脉冲清场或重创首领。每波结束选择一个强化。')}</p>
        <button class="btn live">${practice ? tr('Start practice run', '开始模拟战') : tr('Start battle', '开始战斗')}</button>`
      find('.live').onclick = () => {
        game.lesson = 0
        game.startDraft()
        trained()
        game.wait = 200
        draw()
      }
    } else if (next === 'offer') {
      tone(905)
      const opening = !game.core
      const evoText = {
        arc: tr('Arc every 2 hits', '每两击弹射'),
        ice: tr('2 s freeze · +10 damage', '时停 2 秒 · 伤害 +10'),
        blood: tr('Drain every 3 hits', '每三击汲取'),
      }
      layer.innerHTML = `<div class="draftHead"><h3>${opening ? tr('Choose a core', '选择战斗核心') : tr('Upgrade', '强化') + ' · ' + (game.wave + 1) + '/3'}</h3>${!opening && game.rerolls ? '<button id="reroll">⟳ ' + tr('Reroll', '重抽') + ' ×1</button>' : ''}</div>
      <div class="draft">${game.offer
        .map((id) => {
          const [mark, a, b, c, d] = cards[id]
          return `<button data-card="${id}" style="--hue:${colors[id] || (game.links(id) ? colors[game.core] : '#c6f646')}"><b>${mark}</b><strong>${tr(a, b)}</strong><span>${tr(c, d)}</span>${game.links(id) ? '<em>✦ ' + tr('Evolve', '进化') + ' · ' + evoText[game.core] + '</em>' : ''}</button>`
        })
        .join('')}</div>`
      if (find('#reroll'))
        find('#reroll').onclick = () => {
          if (game.reroll()) {
            tone(540)
            draw()
          }
        }
      layer
        .querySelectorAll('[data-card]')
        .forEach((b) => (b.onclick = () => upgrade(b.dataset.card)))
    }
  }
  function draw() {
    if (disposed) return
    if (game.result) {
      dispose()
      finish(game.result, game.best, game.lives, game.hits)
      return
    }
    const { lesson, boss, wave, combo, health, points, misses, max, energy } = game
    const summary = [
      lesson,
      wave,
      combo,
      health,
      points,
      misses,
      max,
      energy,
      paused,
      game.offer.join(),
      game.core,
      game.freeze > 0,
      game.targets.size,
    ].join('/')
    if (pattern) {
      const clock = find('#lives'),
        remaining = (game.time / 1000).toFixed(1) + 's'
      if (clock.textContent !== remaining) clock.textContent = remaining
      clock.classList.toggle('urgent', game.time < 4000)
    }
    if (summary !== previous) {
      previous = summary
      pace(paused, boss)
      const before = thresholds[wave - 1] || 0
      find('#phase').textContent = lesson
        ? tr('TRAINING', '训练')
        : boss
          ? 'BOSS'
          : tr('WAVE ', '波次 ') + (wave + 1) + '/3'
      find('#points').textContent = lesson
        ? Math.min(lesson, 3) + '/3'
        : boss
          ? health + ' HP'
          : points - before + ' / ' + (thresholds[wave] - before)
      find('.gauge i').style.width =
        (lesson
          ? ((lesson - 1) * 100) / 3
          : boss
            ? health
            : ((points - before) * 100) / (thresholds[wave] - before)) + '%'
      if (!pattern)
        find('#lives').innerHTML =
          '♥'.repeat(game.lives) + '<span>' + '♡'.repeat(misses) + '</span>'
      if (!pattern) find('#lives').ariaLabel = tr('Lives ', '生命 ') + game.lives
      find('#combo').textContent = combo + '×'
      find('#guide').textContent = lesson
        ? [
            '',
            tr('Hit A. Tap it or press the letter. No timer.', '点击 A 或按 A 键。练习不限时。'),
            tr(
              'Blue shield. Tap 3 times or press S to break, then hit again.',
              '蓝盾点三次或按 S 破盾，再攻击一次。',
            ),
            tr('Hit D, then F or tap again to finish.', '击中 D，再按 F 或点一次完成追击。'),
            '',
          ][lesson]
        : boss
          ? tr(
              'Strike red cores. Below half HP, the eye attacks faster.',
              '攻击红色核心。首领半血后加速。',
            )
          : [
              tr(
                'Tap targets or press their letters before the ring expires.',
                '在圆环耗尽前点击目标或按字母键。',
              ),
              tr(
                'Blue shield: three taps or one key. Hit again to finish.',
                '蓝盾点三次或按一次键破盾，再次攻击。',
              ),
              tr(
                'Purple: follow up with F or tap again within a second.',
                '紫色精英需在一秒内按 F 或再次点击。',
              ),
            ][wave]
      if (!lesson && wave === 1 && game.perks.has('pierce'))
        find('#guide').textContent = tr(
          'Piercing shot active. One hit destroys a blue shield.',
          '穿甲弹已生效，蓝盾目标一击即破。',
        )
      if (game.offer.length)
        find('#guide').textContent = tr(
          'Combat is frozen. Pick one upgrade for the rest of this run.',
          '战斗计时已暂停。选择一种强化，持续至本局结束。',
        )
      if (game.offer.length && !game.core)
        find('#guide').textContent = tr(
          'Pick your core. A matching upgrade evolves it.',
          '选择流派。拿到标有「进化」的强化时，核心会升级。',
        )
      if (game.freeze > 0 && !game.offer.length)
        find('#guide').textContent = tr('Time locked · attack now!', '时间冻结 · 趁现在攻击！')
      arena.classList.toggle('frozen', game.freeze > 0)
      arena.style.setProperty('--core', colors[game.core] || 'var(--acid)')
      pulse.textContent =
        tr('Pulse', '脉冲') + ' ' + energy + '%' + (energy === 100 ? tr(' [Space]', ' [空格]') : '')
      pulse.disabled = !!(
        paused ||
        lesson ||
        game.stopped ||
        energy < 100 ||
        (!boss && !game.targets.size)
      )
      find('#build').innerHTML =
        (game.core
          ? `<strong style="color:${colors[game.core]}">${cards[game.core][0]} ${tr(...cards[game.core].slice(1))}${game.evolved ? tr(' ✦ MAX', ' ✦ 已进化') : ''}</strong>`
          : '') +
        [...game.perks]
          .map((id) => {
            const [m, a, b] = cards[id]
            return `<span>${m} ${tr(a, b)}${id === 'second' && game.saved ? ' ×' : ''}</span>`
          })
          .join('')
      if (pattern) {
        find('#phase').textContent = tr('DUEL', '異議戰')
        find('#points').textContent = game.hits.length + '/' + pattern.length
        find('#guide').textContent = game.freeze
          ? tr('Time locked. Keep firing!', '時間凍結，繼續攻擊！')
          : tr('Tap the red core or press its key.', '點擊紅色核心，或按對應字母。')
        pulse.textContent =
          tr('Freeze', '時停') +
          ' ' +
          energy +
          '%' +
          (energy === 100 ? tr(' [Space]', ' [空格]') : '')
        pulse.disabled = paused || energy < 100 || game.freeze > 0
        find('#build').textContent = tr(
          '4 hits charge a 2.5 s freeze. Win to restore 1 life and pass this check.',
          '每 4 擊可時停 2.5 秒。勝利恢復 1 條命並通過本關。',
        )
      }
      arena.classList.toggle('fury', boss && health <= 50)
      arena.classList.toggle('final', boss)
      renderLayer()
    }
    for (const b of arena.querySelectorAll('.target'))
      if (!game.targets.has(b.dataset.key) || paused) b.remove()
    if (paused) return
    for (const [k, t] of game.targets) {
      let b = find('[data-key="' + k + '"]')
      if (!b) {
        b = document.createElement('button')
        b.dataset.key = k
        const pos = keys.indexOf(k)
        b.style.left = (pos % 3) * 33.33 + 16.66 + '%'
        b.style.top = Math.floor(pos / 3) * 33.33 + 16.66 + '%'
        b.onclick = () => hit(k, false)
        arena.append(b)
      }
      const label =
        t.type === 'quick'
          ? 'F !'
          : t.type === 'shield'
            ? k + ' ×' + t.hp
            : t.type === 'elite'
              ? k + ' +'
              : k
      if (b.textContent !== label) {
        b.textContent = label
        b.className = 'target ' + t.type
      }
      b.style.setProperty('--time', (lesson ? 1 : t.left / t.life) + 'turn')
    }
  }
  function loop(now) {
    if (disposed) return
    if (!paused && !game.stopped && !game.lesson) {
      const prev = [...game.targets.keys()]
      game.tick(Math.max(0, Math.min(100, now - last)))
      for (const k of prev)
        if (!game.targets.has(k)) {
          burst(k, '−1 ♥', true)
          tone(110)
        }
      draw()
    }
    last = now
    if (!disposed) frame = requestAnimationFrame(loop)
  }
  function dispose() {
    disposed = true
    cancelAnimationFrame(frame)
    document.removeEventListener('visibilitychange', hide)
    window.removeEventListener('keydown', keydown)
  }
  pause.onclick = () => toggle(!paused)
  pulse.onclick = discharge
  game.tick(0)
  toggle(false)
  document.addEventListener('visibilitychange', hide)
  window.addEventListener('keydown', keydown)
  frame = requestAnimationFrame(loop)
  return { dispose, toggle }
}
