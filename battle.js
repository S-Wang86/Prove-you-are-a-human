import { shuffle } from './rules.js'
const keys = 'QWEASDZXC'
const thresholds = [5, 12, 20]
const cards = {
  clock: ['◷', 'Time warp', '时间扭曲', 'Targets last 40% longer.', '目标停留时间增加 40%。'],
  power: [
    '✹',
    'Overclock',
    '超频',
    'Deal 6 extra damage per boss hit.',
    '每次命中首领额外造成 6 点伤害。',
  ],
  armor: [
    '✚',
    'Restore',
    '紧急修复',
    'Gain 2 lives and repair 1 damage.',
    '生命上限增加 2，立即恢复 1 点损失。',
  ],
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
  max = 5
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
  constructor(training = false) {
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
    this.wait = ([1060, 830, 665, 680][this.wave] + Math.random() * 160) * speed
  }
  choose(id) {
    if (!this.offer.includes(id)) return false
    this.perks.add(id)
    if (id === 'armor') {
      this.max += 2
      this.misses = Math.max(this.misses - 1, 0)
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
      this.offer = shuffle(Object.keys(cards).filter((k) => !this.perks.has(k))).slice(0, 3)
      this.targets.clear()
    }
  }
  pulse() {
    if (this.lesson || this.stopped || this.energy < 100 || (!this.targets.size && !this.boss))
      return false
    this.energy = 0
    if (this.boss) this.health -= 20
    else this.points += this.targets.size
    this.targets.clear()
    this.wait = 380
    this.progress()
    return true
  }
  hit(key, kbd = false) {
    const t = this.targets.get(key)
    if (!t || this.stopped) return
    if (t.type === 'shield' && !this.perks.has('pierce')) {
      t.hp = kbd ? 0 : t.hp - 1
      if (!t.hp) t.type = 'normal'
      return 'break'
    }
    if (t.type === 'elite') {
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
    if (this.boss) {
      this.health -=
        10 +
        (this.perks.has('power') ? 6 : 0) +
        (this.perks.has('pierce') ? 2 : 0) +
        (chain ? 8 : 0)
    } else this.points += (t.type === 'quick' ? 2 : 1) + (chain ? 1 : 0)
    this.progress()
    return chain ? 'chain' : 'clear'
  }
}
export function play(
  panel,
  tr,
  finish,
  tone,
  { training = false, practice = false, trained = () => {} } = {},
) {
  const game = new Battle(training)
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
      announce(tr('PULSE', '脉冲爆发'))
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
    if (!game.choose(id)) return
    tone(755)
    draw()
    announce(
      game.boss
        ? tr('BOSS · THE EYE', '首领 · 审判之眼')
        : tr('WAVE ', '第 ') + (game.wave + 1) + tr('', ' 波'),
    )
  }
  function renderLayer() {
    const next = paused ? 'pause' : game.lesson === 4 ? 'done' : game.offer.length ? 'offer' : ''
    if (overlay === next) return
    overlay = next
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
        trained()
        game.wait = 200
        draw()
        announce(tr('WAVE 1', '第 1 波'))
      }
    } else if (next === 'offer') {
      tone(905)
      layer.innerHTML = `<h3>${tr('Choose an upgrade', '选择强化')} · ${game.wave + 1}/3</h3>
      <div class="draft">${game.offer
        .map((id) => {
          const [mark, a, b, c, d] = cards[id]
          return `<button data-card="${id}"><b>${mark}</b><strong>${tr(a, b)}</strong><span>${tr(c, d)}</span></button>`
        })
        .join('')}</div>`
      layer.querySelectorAll('button').forEach((b) => (b.onclick = () => upgrade(b.dataset.card)))
    }
  }
  function draw() {
    if (disposed) return
    if (game.result) {
      dispose()
      finish(game.result, game.best)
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
      game.offer.length,
      game.targets.size,
    ].join('/')
    if (summary !== previous) {
      previous = summary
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
      find('#lives').innerHTML = '♥'.repeat(game.lives) + '<span>' + '♡'.repeat(misses) + '</span>'
      find('#lives').ariaLabel = tr('Lives ', '生命 ') + game.lives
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
      pulse.textContent =
        tr('Pulse', '脉冲') + ' ' + energy + '%' + (energy === 100 ? tr(' [Space]', ' [空格]') : '')
      pulse.disabled = !!(
        paused ||
        lesson ||
        game.stopped ||
        energy < 100 ||
        (!boss && !game.targets.size)
      )
      find('#build').innerHTML = [...game.perks]
        .map((id) => {
          const [m, a, b] = cards[id]
          return `<span>${m} ${tr(a, b)}${id === 'second' && game.saved ? ' ×' : ''}</span>`
        })
        .join('')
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
