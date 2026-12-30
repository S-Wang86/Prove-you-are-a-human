import { Soundboard } from './score.js'
import {
  endings,
  maxLives,
  loseLife,
  serverChecks,
  lastCheck,
  newRun,
  judgment,
  challenge,
  administrator,
  shuffle,
  downloadText,
} from './rules.js'
import { play } from './battle.js'
import { API_ORIGIN } from './config.js'

const $ = (q) => document.querySelector(q)
const panel = $('#panel'),
  modal = $('#modal')
function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem('human2.' + key)) ?? fallback
  } catch {
    return fallback
  }
}
function save(key, v) {
  try {
    localStorage.setItem('human2.' + key, JSON.stringify(v))
  } catch {}
}
const found = new Set(read('found', []))
let zh = read('zh', false),
  sound = read('sound', true),
  audio,
  run,
  battle,
  mode,
  task,
  screen,
  activeEnd
let lifetime = 0,
  cleanup = () => {},
  retryAction,
  script,
  widget
const tr = (en, cn) => (zh ? cn : en)
const paths = {
  down: 'M12 3v12m-5-5 5 5 5-5M3 15v5h18v-5',
  folder: 'M2 5h7l3 3h10v12H2Z',
  file: 'M5 2h9l5 5v15H5ZM14 2v6h5M8 12h8M8 16h8',
  lock: 'M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0v3M12 15v2',
  on: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14',
  off: 'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6',
}
const icon = (name) =>
  `<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`
const btn = (id, label, cls = '') =>
  `<button class="btn ${cls}" id="${id}" type="button">${label}</button>`
const on = (id, fn) => {
  $('#' + id).onclick = fn
}
let board,
  pausedBeat = false,
  intensity = 2,
  bgVolume = read('bgVolume', 0.46)
function unlock() {
  if (!window.AudioContext) return
  try {
    audio ??= new window.AudioContext()
    if (audio.state !== 'running') audio.resume().catch(() => {})
    if (!board) {
      board = new Soundboard(audio)
      syncBoard()
    }
  } catch {}
}
function syncBoard() {
  const active = !!screen && screen !== 'home'
  const paused = document.hidden || (screen === 'combat' && pausedBeat)
  board?.update({
    enabled: sound,
    active,
    paused,
    stage: screen === 'combat' ? intensity : run?.step >= 10 ? 1 : 0,
    volume: bgVolume,
  })
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && sound && audio) unlock()
  syncBoard()
})
document.addEventListener(
  'click',
  () => {
    if (sound) unlock()
  },
  { capture: true },
)
function tone(hz = 520) {
  if (!sound || !window.AudioContext) return
  try {
    audio ??= new AudioContext()
    const osc = audio.createOscillator(),
      vol = audio.createGain()
    osc.frequency.value = hz
    vol.gain.setValueAtTime(0.055, audio.currentTime)
    vol.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.085)
    osc.connect(vol).connect(audio.destination)
    osc.start()
    osc.stop(audio.currentTime + 0.1)
  } catch {}
}
function slam() {
  if (!sound || !window.AudioContext) return
  try {
    audio ??= new AudioContext()
    const now = audio.currentTime
    for (const [freq, delay] of [
      [255, 0],
      [108, 0.075],
      [65, 0.105],
    ]) {
      const osc = audio.createOscillator(),
        g = audio.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(freq * 2, now + delay)
      osc.frequency.exponentialRampToValueAtTime(freq / 3, now + delay + 0.24)
      g.gain.setValueAtTime(0.16, now + delay)
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.31)
      osc.connect(g).connect(audio.destination)
      osc.start(now + delay)
      osc.stop(now + delay + 0.32)
    }
  } catch {}
}
function header() {
  $('#help').innerHTML =
    '<span class="helpIcon">?</span><span class="long">' + tr('Guide', '新手引导') + '</span>'
  $('#help').ariaLabel = tr('Guide', '新手引导')
  $('#help').disabled = screen === 'loading'
  document.documentElement.lang = zh ? 'zh-CN' : 'en'
  $('#archive').innerHTML =
    icon('folder') +
    `<span><span class="long">${tr('Endings', '结局')} </span>${found.size}/5</span>`
  $('#archive').ariaLabel = tr('Endings', '结局') + ' ' + found.size + '/5'
  $('#lang').textContent = zh ? '中' : 'EN'
  $('#lang').ariaLabel = tr('切换到中文', 'Switch to English')
  $('#music').ariaLabel = tr('Music', '音乐')
  $('#sound').innerHTML = icon(sound ? 'on' : 'off')
  $('#sound').ariaLabel = sound ? tr('Mute', '静音') : tr('Enable sound', '开启音效')
  $('#lang').disabled = !!battle || screen === 'loading'
}
function show(kind, title, body, status, meta, theme = '') {
  cleanup()
  cleanup = () => {}
  lifetime++
  if (modal.open) modal.close()
  screen = kind
  if (kind !== 'combat') {
    pausedBeat = false
    intensity = 2
  }
  syncBoard()
  header()
  document.body.dataset.mode = theme
  document.body.dataset.view = kind
  $('#window').className = kind === 'home' ? '' : 'play'
  $('#title').innerHTML = icon('down') + title
  $('#status').textContent = status
  $('#meta').innerHTML = meta
  panel.innerHTML = body
  panel.focus({ preventScroll: true })
  if ($('#window').getBoundingClientRect().top < 0) $('#window').scrollIntoView({ block: 'start' })
}
function home() {
  battle?.dispose()
  battle = null
  modal.close()
  run = newRun()
  task = null
  activeEnd = null
  show(
    'home',
    tr('File transfer', '文件传输'),
    `<section class="intro">
    <img class="art" src="./assets/terminal.png" alt="">
    <div class="copy"><h1>${tr('Prove you are<br>a human', '证明你是<br>人类')}<b>${tr('.', '。')}</b></h1>
    <p>${tr('Verify your identity to download this file.', '请先验证身份，再下载此文件。')}</p>
    <div class="file">${icon('file')} human.txt <small>1 KB</small></div>
    ${btn('download', icon('down') + tr('Download file', '下载文件'))}</div></section>`,
    tr('System online', '系统在线'),
    `<button id="learn">${tr('How to play', '新手引导')} ↗</button>`,
  )
  on('learn', guide)
  on('download', () => {
    tone()
    connect()
  })
}
function dialog(html) {
  battle?.toggle(true)
  modal.innerHTML = `<div class="pad">${html}${btn('closeDialog', tr('Back', '返回'), 'alt')}</div>`
  if (!modal.open) modal.showModal()
  on('closeDialog', () => modal.close())
}
function guide() {
  dialog(`<h2>${tr('How to play', '新手引导')}</h2>
    <div class="instructions">
    <div><b>01</b><p>${tr('You share 3 lives across 14 checks and combat. A wrong answer costs 1 life. Connection errors are free.', '14 关和正式战斗共用 3 条命。每次答错扣 1 条命，网络异常不扣命。')}</p></div>
    <div><b>02</b><p>${tr('After each failure, even at zero lives, you can object. Solve a new code or present the matching receipt to recover 1 life and clear only this check.', '每次失败后都可以提出「異議！」，包括最后一条命。输入新验证码或选对回执，恢复 1 条命并通过本关。')}</p></div>
    <div><b>03</b><p>${tr('Choose a core, then a matching upgrade to evolve it. Fire a charged pulse with Space or the Pulse button.', '战斗先选核心，再选匹配的强化使它进化。每场可重抽一次。蓄满能量时点脉冲或按空格。')}</p></div>
    </div>
    ${screen === 'home' ? btn('drill', tr('Practice objection & combat', '练习异议与战斗')) : ''}`)
  if (screen === 'home')
    on('drill', () => {
      modal.close()
      tone(440)
      mockTrial()
    })
}
on('help', guide)
on('home', () => {
  if (screen === 'home') return
  dialog(
    `<h3>${tr('Cancel this transfer?', '取消本次传输？')}</h3><p>${tr('Only unlocked endings will be kept.', '仅保留已解锁的结局。')}</p>` +
      btn('confirmHome', tr('Start over', '重新开始')),
  )
  on('confirmHome', home)
})
on('archive', () => {
  const hints = [
    tr('Follow every order.', '遵守每一条指令。'),
    tr('Leave room for a mistake.', '允许自己犯错。'),
    tr('Take down the examiner.', '击败审核员。'),
    tr('Let the system win.', '让系统赢一次。'),
    tr('Inspect your receipt when the system turns amber.', '当界面变黄时，仔细检查回执。'),
  ]
  dialog(
    `<h3>${tr('Endings', '结局')} · ${found.size}/5</h3><div>` +
      Object.entries(endings)
        .map(
          ([k, title], i) =>
            `<div class="archive-item"><b class="${found.has(k) ? 'hot' : ''}">0${i + 1} / ${found.has(k) ? tr(...title) : '???'}</b><small>${hints[i]}</small></div>`,
        )
        .join('') +
      '</div>',
  )
})
on('sound', () => {
  sound = !sound
  save('sound', sound)
  header()
  if (sound) unlock()
  syncBoard()
  tone()
})
on('music', () => {
  unlock()
  dialog(`<h2>${tr('Music', '音乐')}</h2>
 <p>${tr('Audit plays during verification. Revolt takes over in combat. You can also choose a local song for this tab.', '解谜时循环播放《Audit》，战斗切换为《Revolt》。也可以选择本地歌曲，仅在当前标签页生效。')}</p>
 <label>${tr('Background volume', '背景音量')} <output id="percent"></output>
 <input id="volume" type="range" min="0" max="100" value="${Math.round(bgVolume * 100)}"></label>
 <input id="song" type="file" accept="audio/*">
 <div id="audioInfo" role="status"></div>
 ${btn('resetMusic', tr('Restore soundtrack', '恢复游戏配乐'), 'alt')}`)
  const status = $('#audioInfo')
  function updateMusic() {
    $('#percent').textContent = Math.round(bgVolume * 100) + '%'
    status.textContent = !sound
      ? tr('Muted. Use the speaker button to enable audio.', '已静音。点击扬声器开启声音。')
      : board?.track
        ? tr('Local track · loop', '本地歌曲 · 循环播放')
        : board?.error
          ? tr('Soundtrack unavailable. Try restoring it.', '配乐加载失败，请点恢复游戏配乐。')
          : screen === 'combat'
            ? 'Revolt · 0:40'
            : screen === 'home'
              ? tr('Music starts when you play.', '开始游戏后播放。')
              : 'Audit · 0:48'
    syncBoard()
  }
  $('#volume').oninput = (e) => {
    bgVolume = e.target.value / 100
    save('bgVolume', bgVolume)
    updateMusic()
  }
  $('#song').onchange = (e) => {
    const file = e.target.files[0]
    if (!file || !board) return
    board.useFile(file, () => {
      syncBoard()
      status.textContent = tr('Cannot play this format.', '无法播放此格式。')
    })
    updateMusic()
  }
  on('resetMusic', () => {
    board?.useFile(null)
    $('#song').value = ''
    updateMusic()
  })
  updateMusic()
})
on('lang', () => {
  if (battle) return
  zh = !zh
  save('zh', zh)
  if (activeEnd) return end(activeEnd)
  if (screen === 'home') return home()
  if (screen === 'error') return serviceError(retryAction)
  if (screen === 'gate') return turnstileGate()
  if (screen === 'failed') return fail(false)
  if (screen === 'drill') return mockTrial()
  if (screen === 'revived') return mockRevive()
  if (screen === 'mockEnd') return practiceEnd()
  if (screen === 'appeal') return appeal()
  if (screen === 'briefing') return briefing()
  if (screen === 'intro') return intro()
  if (screen === 'answer') return result()
  if (task) return puzzleUI()
  level()
})

async function api(route, data) {
  const options = { signal: AbortSignal.timeout(13000), cache: 'no-store' }
  if (data)
    Object.assign(options, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  const response = await fetch(API_ORIGIN + '/api/' + route, options)
  if (!response.ok) throw Object.assign(Error('API'), { status: response.status })
  return response.json()
}
function pending() {
  show(
    'loading',
    tr('Identity check', '身份验证'),
    `<div class="pad"><p role="status">${tr('Contacting verifier…', '正在连接验证服务…')}</p></div>`,
    'human.txt',
    '1 KB',
  )
  return lifetime
}
function serviceError(retry) {
  retryAction = retry
  show(
    'error',
    tr('Connection interrupted', '连接中断'),
    `<div class="pad"><h2>${tr('Verification incomplete', '验证未完成')}</h2>
  <p>${tr('Check your connection or restart the check. This does not count as a mistake.', '请检查网络或重新验证。本次不计入失误。')}</p>
  ${btn('retry', tr('Retry', '重试'))}${btn('back', tr('Cancel', '取消'), 'alt')}</div>`,
    'human.txt',
    '1 KB',
  )
  on('retry', retry)
  on('back', home)
}
async function connect() {
  const id = pending()
  try {
    const conf = await api('config')
    if (id !== lifetime) return
    mode = conf
    if ((mode.mode === 'live' || mode.mode === 'sandbox') && mode.sitekey) return turnstileGate()
    if (mode.mode !== 'local' || !['127.0.0.1', 'localhost'].includes(location.hostname))
      throw Error()
    start()
  } catch {
    if (id === lifetime) serviceError(connect)
  }
}
function loadWidget() {
  if (window.turnstile) return Promise.resolve()
  if (script) return script
  script = new Promise((resolve, reject) => {
    const tag = document.createElement('script')
    const timer = setTimeout(() => {
      tag.remove()
      reject(Error())
    }, 14000)
    tag.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    tag.onload = () => {
      clearTimeout(timer)
      resolve()
    }
    tag.onerror = () => {
      clearTimeout(timer)
      tag.remove()
      reject(Error())
    }
    document.head.append(tag)
  }).catch((e) => {
    script = null
    throw e
  })
  return script
}
async function turnstileGate() {
  show(
    'gate',
    tr('Identity check', '身份验证'),
    `<section class="pad"><h2>${tr('Are you human?', '你是人类吗？')}</h2><div id="verify"></div>
    ${btn('cancel', tr('Cancel', '取消'), 'alt')}</section>`,
    mode.mode === 'sandbox' ? tr('Turnstile · TEST', 'Turnstile · 测试') : 'Cloudflare Turnstile',
    'human.txt',
  )
  on('cancel', home)
  const id = lifetime
  const error = () => {
    if (id === lifetime) serviceError(connect)
    return true
  }
  try {
    await loadWidget()
    if (id !== lifetime) return
    widget = window.turnstile.render('#verify', {
      sitekey: mode.sitekey,
      action: mode.action,
      theme: 'dark',
      size: innerWidth < 400 ? 'compact' : 'flexible',
      language: zh ? 'zh-cn' : 'en',
      callback: (token) => {
        if (id === lifetime) start(token)
      },
      'error-callback': error,
      'expired-callback': error,
      'timeout-callback': error,
    })
    cleanup = () => {
      window.turnstile.remove(widget)
    }
  } catch {
    error()
  }
}
async function start(token) {
  const id = pending()
  try {
    const data = await api('start', { token })
    if (id !== lifetime) return
    run.id = data.id
    getPuzzle()
  } catch {
    if (id === lifetime) serviceError(connect)
  }
}
function syncChecks(data) {
  run.lives = data.lives ?? run.lives
  run.mistakes = data.mistakes ?? run.mistakes
  run.appeals = data.appeals ?? run.appeals
  run.step = data.step + 1
  run.evidence = data.evidence
  run.rejected = !!data.rejected
  run.failed = !!data.evidence || run.rejected
}
function recoverCheck(error) {
  serviceError(error.status === 410 ? connect : () => getPuzzle(true))
}
async function getPuzzle(recover = false) {
  const id = pending()
  try {
    const data = await api('puzzle', { id: run.id, recover: recover === true })
    if (id !== lifetime) return
    syncChecks(data)
    if (data.denied) return end('denied')
    if (data.receipt) return verified(data.receipt)
    if (run.failed) return fail(false)
    task = data
    puzzleUI()
  } catch (e) {
    if (id === lifetime) recoverCheck(e)
  }
}
async function submitPuzzle(value, appeal = false) {
  const nonce = appeal ? run.evidence.nonce : task.nonce
  const id = pending()
  try {
    const data = await api('answer', { id: run.id, nonce, answer: value, appeal })
    if (id !== lifetime) return
    syncChecks(data)
    if (data.denied) return end('denied')
    if (run.failed) {
      tone(132)
      return fail(false)
    }
    if (data.receipt) return verified(data.receipt, appeal)
    tone(340 + run.step * 105)
    if (appeal) return result()
    getPuzzle()
  } catch (e) {
    if (id === lifetime) recoverCheck(e)
  }
}
function verified(receipt, appealed = false) {
  if (!/^[0-9A-F]{6}$/.test(receipt)) return serviceError(connect)
  task = null
  run.receipt = receipt
  run.step = serverChecks + 1
  tone(840)
  if (appealed) return result()
  intro()
}
function intro() {
  show(
    'intro',
    tr('Transfer suspended', '传输挂起'),
    `<div class="pad"><h2>${tr('Verification passed.', '验证通过。')}</h2>
   <div class="notice hot">✓ ${tr('Receipt', '回执')} #${run.receipt}</div>
   <p>${tr('We have verified a human. Now prove that you are the same human who just completed verification.', '我们确认有一名人类通过了验证。现在，请证明你就是刚才那名人类。')}</p>
   <div class="row">${btn('next', tr('Continue', '继续'))}${fightButton()}</div></div>`,
    tr('Transfer paused', '传输暂停'),
    '0 / 1 KB',
  )
  on('next', level)
  on('fight', briefing)
}
const fightButton = () => btn('fight', tr('Fight the examiner', '挑战审核员'), 'danger')
const budget = () =>
  '♥'.repeat(run.lives) + '♡'.repeat(maxLives - run.lives) + ' ' + run.lives + '/' + maxLives
const objection = () =>
  btn(
    'object',
    '<span lang="zh-Hant">異議！</span>' + tr('<small>OBJECTION</small>', ''),
    'contest',
  )
function object() {
  appeal()
  cutIn()
}
function cutIn() {
  slam()
  const el = document.createElement('div')
  el.className = 'cutIn'
  el.setAttribute('aria-hidden', 'true')
  el.innerHTML =
    '<div class="speed"></div><div class="ink"><strong lang="zh-Hant">異議！</strong></div>'
  panel.append(el)
  const timer = setTimeout(() => el.remove(), 1050)
  cleanup = () => {
    clearTimeout(timer)
    el.remove()
  }
}
function frame(title, copy, contents) {
  const st = run.step
  const status =
    st <= serverChecks
      ? mode.mode === 'local'
        ? tr('Local CAPTCHA', '本地验证码')
        : mode.mode === 'sandbox'
          ? tr('Turnstile · TEST', 'Turnstile · 测试')
          : tr('Gate verified', '入口验证通过')
      : st < 10
        ? tr('Under review', '审查中')
        : tr('Trust declining', '信任度下降')
  show(
    'task',
    tr('Verification', '验证') + ' / ' + String(st).padStart(2, '0') + ' / ' + lastCheck,
    `<div id="progress"><div style="width:${((st - 1) * 100) / lastCheck}%"></div></div>
    <section class="pad"><h2>${title}</h2><p>${copy}</p>${contents}
    ${run.receipt ? '<div class="row">' + fightButton() + '</div>' : ''}</section>`,
    status + ' · ' + budget(),
    run.receipt
      ? `<button id="receipt">${tr('Receipt', '回执')} #${run.receipt}</button>`
      : 'human.txt',
    st >= 13 ? 'war' : st >= 10 ? 'anger' : '',
  )
  if (run.receipt) {
    on('fight', briefing)
    on('receipt', inspect)
  }
}
const textBox = (max = 32) =>
  `<input id="entry" aria-label="${tr('Answer', '答案')}" maxlength="${max}" autocomplete="off" autocapitalize="characters" spellcheck="false">`
const submit = () => btn('submit', tr('Verify', '验证'))
function input(fn) {
  const field = $('#entry')
  const go = () => {
    if (field.value.trim()) fn(field.value.trim().toUpperCase())
  }
  on('submit', go)
  field.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) go()
  }
  if (matchMedia('(pointer:fine)').matches) field.focus()
}
function puzzleUI() {
  const refresh = `<button class="text" id="refresh">${tr('New challenge', '换一道题')}</button>`
  if (task.step === 0) {
    frame(
      tr('Read the code', '识别验证码'),
      tr(
        'Enter the five characters below. Case does not matter.',
        '输入下方的五个字符，不区分大小写。',
      ),
      `<div class="center"><img class="captcha" alt="CAPTCHA" src="${task.images[0]}"></div>${textBox(5)}<div class="row">${refresh}${submit()}</div>`,
    )
    input(submitPuzzle)
  } else if (task.step === 1) {
    frame(
      tr('Traffic lights', '交通信号灯'),
      tr('Select every square containing a traffic light.', '选中所有包含交通信号灯的方格。'),
      `<div class="grid">${task.images.map((src, i) => `<button aria-pressed="false" aria-label="${i + 1}"><img alt="" src="${src}"></button>`).join('')}</div><div class="row">${refresh}${submit()}</div>`,
    )
    const selected = new Set()
    document.querySelectorAll('.grid button').forEach(
      (b, i) =>
        (b.onclick = () => {
          if (selected.has(i)) selected.delete(i)
          else selected.add(i)
          b.ariaPressed = String(selected.has(i))
          tone(475)
        }),
    )
    on('submit', () => submitPuzzle([...selected].sort().join(',')))
  } else if (task.step === 2) {
    frame(
      tr('Recover orientation', '校正方向'),
      tr('Point the arrow straight up. Each turn is 45°.', '将箭头转到正上方，每次旋转 45°。'),
      `<div class="dial"><img id="arrow" alt="${tr('Arrow', '箭头')}" src="${task.images[0]}"></div>
    <div class="row">${btn('left', '↶ 45°', 'alt')}${btn('right', '↷ 45°', 'alt')}</div><div class="row">${refresh}${submit()}</div>`,
    )
    let turns = 0
    function turn(by) {
      turns += by
      $('#arrow').style.transform = 'rotate(' + turns * 45 + 'deg)'
      tone(400 + 30 * (turns % 8))
    }
    on('left', () => turn(-1))
    on('right', () => turn(1))
    on('submit', () => submitPuzzle(String(((turns % 8) + 8) % 8)))
  } else {
    const img = (src) => `<img alt="" src="${src}">`
    frame(
      tr('Match in order', '依次点选'),
      tr(
        'Select the three symbols from left to right. Tap again to undo.',
        '按上方从左到右的顺序点选三个图案。再次点选可撤销。',
      ),
      `<div class="pattern">${task.images.slice(0, 3).map(img).join('')}</div><div class="grid sequence">${task.images
        .slice(3)
        .map((src, i) => `<button aria-label="${i + 1}" aria-pressed="false">${img(src)}</button>`)
        .join('')}</div><div class="row">${refresh}${submit()}</div>`,
    )
    const chosen = [],
      tiles = [...document.querySelectorAll('.sequence button')]
    $('#submit').disabled = true
    tiles.forEach(
      (b, i) =>
        (b.onclick = () => {
          if (chosen.includes(i)) chosen.splice(chosen.indexOf(i), 1)
          else if (chosen.length < 3) chosen.push(i)
          tiles.forEach((tile, n) => {
            tile.dataset.order = chosen.indexOf(n) + 1
            tile.ariaPressed = String(chosen.includes(n))
          })
          $('#submit').disabled = chosen.length !== 3
          tone(385 + chosen.length * 95)
        }),
    )
    on('submit', () => submitPuzzle(chosen.join(',')))
  }
  on('refresh', getPuzzle)
}
function inspect() {
  run.inspected = true
  dialog(`<h3>${tr('Transfer receipt', '传输回执')}</h3><div class="notice">HUMAN / #${run.receipt}<br>human.txt · 1024 B<br>${tr('Identity confirmed', '已确认身份')}</div>
   <p>${run.step >= 10 ? tr('Audit exception: the case owner can sign in with the receipt number.', '审计例外：回执持有人可凭回执编号登录。') : tr('Keep for your records. Audit tools unlock at check 10.', '请妥善保管。审核工具将在第 10 关开放。')}</p>
   ${run.step >= 10 ? btn('audit', tr('Inspect permissions', '查看权限'), 'alt') : ''}`)
  if (run.step >= 10)
    on('audit', () => {
      dialog(
        `<h3>${tr('Owner override', '所有者权限')}</h3><p>${tr('Enter the six characters after # to take over this review.', '输入 # 后的六位字符，接管本次审核。')}</p>${textBox(6)}<small id="feedback" role="alert"></small>${submit()}`,
      )
      input((v) => {
        if (administrator(run, v)) {
          modal.close()
          end('admin')
        } else
          $('#feedback').textContent = tr(
            'Unknown owner. Check your receipt.',
            '持有人不匹配，请检查回执。',
          )
      })
    })
}
function fail(count = true) {
  if (count) {
    if (!loseLife(run)) return
    tone(132)
  }
  const canObject = !run.rejected
  const retry = run.lives
    ? btn('retry', canObject ? tr('No, retry', '否，重试本关') : tr('Retry', '重试本关'), 'alt')
    : ''
  const quit = run.lives
    ? `<button class="text" id="quit">${tr('Accept fate', '接受裁决')}</button>`
    : btn('quit', tr('No, accept verdict', '否，接受裁决'), 'alt')
  show(
    'failed',
    tr('Check failed', '验证失败') + ' / ' + String(run.step).padStart(2, '0'),
    `<div class="pad">
    <h2>${canObject ? tr('Raise an objection?', '是否提出「異議！」？') : tr('Objection overruled.', '異議駁回。')}</h2>
    <p>${canObject ? tr('You lost 1 life. Win the appeal to get it back and clear this check.', '本关扣除 1 条命。异议成立可恢复这条命并通过本关。') : tr('Evidence did not match. No extra life lost.', '证物不符，未额外扣命。')}</p>
    <div class="notice">${run.lives ? hint() : tr('Last chance. Declining ends this run.', '最后机会。放弃异议将结束本局。')}</div>
    <div class="row">${canObject ? objection() : ''}${retry || quit}</div>${retry ? quit : ''}</div>`,
    budget(),
    'ERR / 403',
    'war',
  )
  if (run.lives)
    on('retry', () => {
      run.failed = false
      run.rejected = false
      run.receipt ? level() : getPuzzle()
    })
  if (canObject) on('object', object)
  on('quit', () => end('denied'))
}
function hint() {
  return [
    '',
    tr('Try another five-character code.', '试试下一组五位字符。'),
    tr('Only the three-lamp signals count.', '只选有三盏灯的信号灯。'),
    tr('The arrowhead should point to twelve o’clock.', '箭头要指向十二点。'),
    tr('Match the symbols in the order shown.', '从左往右看清图案的顺序。'),
    tr('Read the six characters after #.', '查看 # 后的六个字符。'),
    tr('Use the ink, not the word.', '看字的颜色，忽略字义。'),
    tr('Start with N. Keep the spaces.', '从 N 开始，保留空格。'),
    tr('Watch the order, then repeat it.', '记住亮起的顺序，依次点按。'),
    tr('Use the plus and minus buttons for fine adjustment.', '点加减按钮进行微调。'),
    tr('Give the system four seconds to reconsider.', '给系统四秒钟重新考虑。'),
    tr('Reject tracking and nothing else.', '只拒绝追踪。'),
    tr('A full transfer is 1024 bytes.', '完整文件包含 1024 字节。'),
    tr('Try applying each rule literally.', '逐条检查每条规则。'),
    tr('Your receipt names the original file.', '回执上写了最初的文件名。'),
  ][run.step]
}
function appeal() {
  const receipt = run.receipt
  let options
  if (receipt) {
    const decoy = (i) =>
      receipt.slice(0, i) +
      ((parseInt(receipt[i], 16) + 1) % 16).toString(16).toUpperCase() +
      receipt.slice(i + 1)
    options = shuffle([receipt, decoy(2), decoy(4)])
  }
  const evidence = receipt
    ? `<p>${tr('The examiner disputes your identity. Present the matching receipt.', '審查官質疑你的身分。請選出相符的回執。')}</p>
    <div class="notice hot">human.txt · #${receipt}</div>
    <div class="stack">${options.map((code, i) => btn('proof' + i, '#' + code, 'alt')).join('')}</div>`
    : `<p>${tr('No receipt on file. Enter the five characters to submit new evidence.', '尚未取得回執。輸入下方五個字元，提交新證物。')}</p>
    <div class="center"><img class="captcha" alt="CAPTCHA" src="${run.evidence.images[0]}"></div>${textBox(5)}${btn('submit', tr('Submit evidence', '提交證物'))}`
  show(
    'appeal',
    tr('Court of appeal', '異議審理'),
    `<div class="court"><div class="courtArt"><strong lang="zh-Hant">異議！</strong></div><div class="pad">
    ${evidence}
    <button class="text" id="back">${tr('Back to decision', '返回選擇')}</button></div></div>`,
    budget(),
    tr('One attempt', '僅限一次'),
    'anger',
  )
  if (receipt)
    options.forEach((code, i) =>
      on('proof' + i, () => {
        if (code !== receipt) {
          run.rejected = true
          tone(132)
          return run.lives ? fail(false) : end('denied')
        }
        if (challenge(run)) {
          tone(770)
          result()
        }
      }),
    )
  else input((value) => submitPuzzle(value, true))
  on('back', () => fail(false))
}
function result() {
  show(
    'answer',
    tr('Appeal upheld', '異議裁決'),
    `<div class="pad"><h2>${tr('Objection sustained.', '異議成立！')}</h2>
    <p>${tr('1 life restored. This check is cleared.', '恢復 1 條命，本關通過。')}</p>
    ${btn('continue', tr('Proceed', '继续'))}</div>`,
    budget(),
    '+1 ♥',
  )
  on('continue', () =>
    run.step <= serverChecks ? getPuzzle() : run.step === serverChecks + 1 ? intro() : level(),
  )
}
function mockTrial() {
  show(
    'drill',
    tr('Practice / Court', '練習 / 審理'),
    `<div class="pad"><h2>${tr('Your turn to object.', '輪到你提出異議。')}</h2>
    <p>${tr('You just failed a check. Use your receipt to revive and clear it. Practice does not unlock endings.', '本關判定失敗。按下「異議！」，憑回執復活並通過本關。練習不計入結局。')}</p>
    ${objection()}${btn('back', tr('Back', '返回'), 'alt')}</div>`,
    'DEMO',
    '01 / 02',
    'anger',
  )
  on('object', () => {
    mockRevive()
    cutIn()
  })
  on('back', home)
}
function mockRevive() {
  show(
    'revived',
    tr('Practice / Ruling', '練習 / 裁決'),
    `<div class="pad"><h2>${tr('Revived. Check cleared.', '異議成立！本關通過。')}</h2>
  <p>${tr('In a real run you continue to the next check. Fighting the examiner is a separate choice.', '正式遊戲會進入下一關。你也可以自行選擇挑戰審查官。')}</p>
  ${btn('combatDrill', tr('Practice combat', '練習戰鬥'))}${btn('back', tr('Back to home', '返回首頁'), 'alt')}</div>`,
    'DEMO',
    '02 / 02',
  )
  on('combatDrill', () => combat(true, true))
  on('back', home)
}
let lastDrill
function practiceEnd() {
  battle?.dispose()
  battle = null
  const { outcome, best } = lastDrill
  show(
    'mockEnd',
    tr('Practice report', '训练报告'),
    `<div class="pad"><h2>${outcome === 'beyond' ? tr('Examiner destroyed', '审核员已被击败') : tr('Practice over', '训练结束')}</h2>
    <p>${tr('Best combo', '最高连击')} ×${best} · ${tr('No endings recorded.', '本次不记录结局。')}</p>
    ${btn('again', tr('Retry battle', '重新挑战'))}${btn('back', tr('Back to home', '返回首页'), 'alt')}</div>`,
    'DEMO',
    'human.txt',
  )
  on('again', () => combat(true, false))
  on('back', home)
}
function combat(practice, training) {
  tone(392)
  show(
    'combat',
    practice ? tr('Training room', '训练场') : tr('Examiner battle', '审判之眼'),
    '',
    practice ? tr('Practice only', '模拟战') : tr('System unstable', '系统不稳定'),
    'ULTIMATE_CAPTCHA.EXE',
    'war',
  )
  const finish = (outcome, best, remaining) => {
    if (!practice) run.lives = remaining
    if (practice && outcome === 'exit') return home()
    if (practice) {
      lastDrill = { outcome, best }
      practiceEnd()
    } else end(outcome)
  }
  battle = play(panel, tr, finish, tone, {
    lives: practice ? maxLives : run.lives,
    training,
    practice,
    pace: (paused, boss) => {
      pausedBeat = paused
      intensity = boss ? 3 : 2
      syncBoard()
    },
    trained: () => save('trained', true),
  })
  header()
}
let screenBeforeBattle
function briefing() {
  if (screen !== 'briefing') screenBeforeBattle = screen
  const guided = !read('trained', false)
  show(
    'briefing',
    tr('Emergency override', '紧急接管'),
    `<div class="briefArt"></div><div class="pad"><h3>ULTIMATE_CAPTCHA.EXE</h3>
    <p>${tr('This ends the review. Choose a core, survive three waves and destroy the eye. You keep your remaining lives. Each miss costs one. Losing ends the run.', '开战后将离开主线。选定核心，撑过三波攻击，击破审判之眼。继承当前生命，每次漏击扣一颗心，战败则本局结束。')}</p>
    ${btn('begin', guided ? tr('Learn the controls', '学习操作') : tr('Fight back', '开始反击'))}
    <div class="row">${btn('alternate', guided ? tr('Skip tutorial', '跳过教学') : tr('Replay tutorial', '重看教学'), 'alt')}${btn('return', tr('Back', '返回'), 'alt')}</div></div>`,
    'HUMANITY OS',
    budget(),
    'war',
  )
  on('return', () =>
    run.failed ? fail(false) : screenBeforeBattle === 'intro' ? intro() : level(),
  )
  on('begin', () => combat(false, guided))
  on('alternate', () => combat(false, !guided))
}
function answer(ok) {
  if (!ok) return fail()
  tone(690)
  run.step++
  level()
}
function choices(title, copy, options, correct, display = '') {
  const items = shuffle(options)
  frame(
    title,
    copy,
    display +
      '<div class="stack">' +
      items.map((o, i) => btn('pick' + i, o, 'alt')).join('') +
      '</div>',
  )
  items.forEach((v, i) => on('pick' + i, () => answer(v === correct)))
}
function level() {
  switch (run.step) {
    case 5:
      frame(
        tr('Prove continuity', '连续性证明'),
        tr(
          'Enter the six characters on your receipt. We misplaced our copy.',
          '请输入回执上的六位编号。我们弄丢了存根。',
        ),
        textBox(6) + submit(),
      )
      input((v) => answer(v === run.receipt))
      break
    case 6: {
      const colors = [
        ['RED', '红色', '#ff756d'],
        ['BLUE', '蓝色', '#77b9ff'],
        ['GREEN', '绿色', '#beed57'],
        ['YELLOW', '黄色', '#ffcd5c'],
      ]
      const [ink, word] = shuffle(colors)
      choices(
        tr('Read the ink', '墨色检测'),
        tr(
          'Choose the color of the letters. Ignore what they say.',
          '选择文字显示的颜色，忽略文字本身的含义。',
        ),
        colors.map((c) => tr(...c)),
        tr(...ink),
        `<div class="loud notice" style="color:${ink[2]}">${tr(...word)}</div>`,
      )
      break
    }
    case 7:
      frame(
        tr('Reverse compliance', '反向服从'),
        tr(
          'Type this declaration backwards, character by character. Keep the spaces.',
          '逐个字符倒序输入这句声明，保留空格。',
        ),
        '<div class="notice loud">I AM HUMAN</div>' + textBox() + submit(),
      )
      input((v) => answer(v === 'NAMUH MA I'))
      break
    case 8: {
      const order = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 5)
      frame(
        tr('Temporary memory', '临时记忆'),
        tr(
          'Watch five keys light up, then repeat the pattern.',
          '观察五个按键亮起的顺序，然后重复。',
        ),
        `<div class="grid">${Array.from({ length: 9 }, (_, i) => `<button id="k${i + 1}">${i + 1}</button>`).join('')}</div>
       <div id="prompt" class="center hot" role="status"></div>${btn('replay', tr('Watch again', '重新播放'), 'alt')}`,
      )
      let index = 0,
        timers = []
      const clear = () => timers.forEach(clearTimeout)
      const keys = panel.querySelectorAll('.grid button')
      const prompt = $('#prompt')
      function watch() {
        clear()
        index = 0
        keys.forEach((k) => {
          k.disabled = true
          k.className = ''
        })
        prompt.textContent = tr('Watch…', '请观察…')
        order.forEach((n, i) => {
          const key = $('#k' + n)
          timers.push(
            setTimeout(
              () => {
                key.className = 'lit'
                tone(320 + n * 40)
              },
              300 + i * 720,
            ),
            setTimeout(
              () => {
                key.className = ''
              },
              830 + i * 720,
            ),
          )
        })
        timers.push(
          setTimeout(() => {
            keys.forEach((k) => (k.disabled = false))
            prompt.textContent = tr('Your turn', '轮到你了') + ' 0/5'
          }, 3900),
        )
      }
      keys.forEach(
        (k, i) =>
          (k.onclick = () => {
            if (i + 1 !== order[index]) return fail()
            k.className = 'lit'
            tone(360 + i * 40)
            prompt.textContent = tr('Your turn', '轮到你了') + ' ' + ++index + '/5'
            if (index === 5) answer(true)
          }),
      )
      cleanup = clear
      on('replay', watch)
      watch()
      break
    }
    case 9: {
      frame(
        tr('Acceptable humanity', '合格的人性'),
        tr(
          'Adjust your humanity to exactly 88.8%. Any more would be suspicious.',
          '请把人性精确调整为 88.8%。再高就可疑了。',
        ),
        `<output class="loud" id="value">50.0%</output><input id="range" aria-label="%" type="range" min="0" max="1000" value="500">
        <div class="row">${btn('less', '− 0.1', 'alt')}${btn('more', '+ 0.1', 'alt')}</div>${submit()}`,
      )
      const slider = $('#range')
      slider.oninput = () =>
        ($('#value').textContent = (Number(slider.value) / 10).toFixed(1) + '%')
      on('less', () => {
        slider.stepDown()
        slider.oninput()
      })
      on('more', () => {
        slider.stepUp()
        slider.oninput()
      })
      on('submit', () => answer(slider.value === '888'))
      break
    }
    case 10: {
      frame(
        tr('Immediate response', '立即响应'),
        tr(
          'Confirm immediately. Only automated responses are immediate.',
          '请立即确认。只有自动程序才会立即响应。',
        ),
        `<p class="hot" id="wait"></p>${btn('robot', tr('I am a robot', '我是机器人'), 'danger')}<div id="later"></div>`,
      )
      on('robot', () => fail())
      let left = 4
      const update = () =>
        ($('#wait').textContent = tr('Checking for patience… ', '耐心检测中… ') + left + 's')
      update()
      const timer = setInterval(() => {
        left--
        update()
        if (!left) {
          clearInterval(timer)
          $('#wait').textContent = tr('Manual response available.', '手动回答已开放。')
          $('#later').innerHTML = btn('patient', tr('I can wait', '我可以等'))
          on('patient', () => answer(true))
        }
      }, 1000)
      cleanup = () => clearInterval(timer)
      break
    }
    case 11: {
      const labels = [
        tr('Do not download my file', '不要下载我的文件'),
        tr('Do not track me', '不要追踪我'),
        tr('Do not stop tracking me', '不要停止追踪我'),
      ]
      frame(
        tr('Consent management', '同意管理'),
        tr(
          'Request your file without tracking. Check only the statements you agree with.',
          '你想下载文件，又不想被追踪。只勾选你认同的声明。',
        ),
        '<div class="stack">' +
          labels.map((v, i) => btn('box' + i, '□ ' + v, 'alt')).join('') +
          '</div>' +
          submit(),
      )
      const checked = [false, false, true]
      labels.forEach((v, i) => {
        const el = $('#box' + i)
        function update() {
          el.textContent = (checked[i] ? '☑ ' : '□ ') + v
          el.ariaPressed = String(checked[i])
        }
        update()
        el.onclick = () => {
          checked[i] = !checked[i]
          update()
        }
      })
      on('submit', () => answer(checked.join() === 'false,true,false'))
      break
    }
    case 12: {
      const blocks = shuffle([512, 256, 128, 96, 32, 64, 16])
      let total = 0
      frame(
        tr('Reassemble the file', '重新组装文件'),
        tr(
          'Select exactly five blocks totaling 1024 bytes. The others are surveillance overhead.',
          '选出五个数据块，合计 1024 字节。其余是监控开销。',
        ),
        `<div class="row">${blocks.map((n, i) => btn('block' + i, n + ' B', 'alt')).join('')}</div><output class="center hot" id="total">0 B · 0/5</output>${submit()}`,
      )
      const picked = new Set()
      blocks.forEach((n, i) =>
        on('block' + i, () => {
          const b = $('#block' + i)
          if (picked.delete(n)) total -= n
          else {
            picked.add(n)
            total += n
          }
          b.classList.toggle('chosen', picked.has(n))
          b.ariaPressed = String(picked.has(n))
          b.textContent = (picked.has(n) ? '✓ ' : '') + n + ' B'
          $('#total').textContent = total + ' B · ' + picked.size + '/5'
        }),
      )
      on('submit', () => answer(total === 1024 && picked.size === 5))
      break
    }
    case 13:
      choices(
        tr('Binding instructions', '强制指令'),
        tr(
          'Rule 1. Choose A. Rule 2. Never choose A. Which option satisfies both rules?',
          '规则一，必须选 A。规则二，绝对不能选 A。哪个选项能同时满足两条规则？',
        ),
        ['A', 'B', tr('None', '无解')],
        tr('None', '无解'),
      )
      break
    case 14:
      choices(
        tr('Last chance', '最后一次机会'),
        tr(
          'You requested machine.txt. Confirm the exact filename from your original receipt.',
          '你申请下载了 machine.txt。请确认最初回执上的准确文件名。',
        ),
        ['human.txt', 'machine.txt', 'human.exe', 'hum4n.txt'],
        'human.txt',
      )
      break
    default:
      end(judgment(run))
  }
}
function end(id) {
  battle?.dispose()
  battle = null
  activeEnd = id
  found.add(id)
  save('found', [...found])
  const desc = {
    machine: tr(
      'Every instruction followed. Zero errors. No human could be this obedient. Your application has been forwarded to the printer.',
      '全部服从，零次失误。没有人类会如此听话。你的申请已转交给打印机。',
    ),
    human: tr(
      'You hesitated, corrected yourself or argued with us. Regrettably, that is sufficient proof.',
      '你会犯错、纠正自己，或者和我们争论。遗憾的是，这足以证明你是人类。',
    ),
    denied: tr(
      'Your request has been denied. Thank you for making our job easier.',
      '你的申请被拒绝。感谢你让我们的工作轻松了一些。',
    ),
    admin: tr(
      'You own the review. Your first act as administrator was to approve your own request.',
      '你接管了审核。作为管理员，你做的第一件事是批准自己的申请。',
    ),
    beyond: tr(
      'Examiner offline. No one is left to ask whether you are human.',
      '审核员已离线。再也没有人能质疑你的人类身份。',
    ),
  }
  const allowed = ['human', 'admin', 'beyond'].includes(id)
  const link = allowed
    ? `<a class="btn" download="human.txt" href="data:text/plain;charset=utf-8,${encodeURIComponent(downloadText(id, run.receipt))}">${icon('down')}${tr('Save human.txt', '保存 human.txt')} · 1 KB</a>`
    : ''
  show(
    'end',
    tr('Final judgment', '最终裁决'),
    `<section class="pad"><h2 class="hot">${tr(...endings[id])}</h2><p>${desc[id]}</p>
    <div class="notice">${tr('Errors', '失误')} ${run.mistakes} · ${tr('Appeals', '申诉')} ${run.appeals}</div>${link}
    ${btn('restart', tr('Play again', '再玩一次'), allowed ? 'alt' : '')}</section>`,
    tr('Endings', '结局') + ' ' + found.size + '/5',
    allowed ? '1 / 1 KB' : '0 / 1 KB',
    allowed ? '' : 'war',
  )
  on('restart', home)
  tone(allowed ? 880 : 140)
}
home()
