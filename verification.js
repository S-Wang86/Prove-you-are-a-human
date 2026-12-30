import { randomBytes, randomInt } from 'node:crypto'
import { Buffer } from 'node:buffer'
export const alphabet = 'ACDEFGHJKMNPRTUVWXY234679'
const ttl = 180_000
export const lifetime = 30 * 60_000
export const uid = () => randomBytes(20).toString('hex')
export const action = 'human_transfer'

export function settings(env, local = false) {
  const sitekey = env.TURNSTILE_SITE_KEY,
    secret = env.TURNSTILE_SECRET_KEY
  const origin = env.GAME_ORIGIN
  // Official public sandbox keys. This branch is only available on the loopback dev server.
  if (local && env.TURNSTILE_SANDBOX === '1') {
    if (sitekey || secret) throw Error('Do not mix live and sandbox credentials')
    return {
      mode: 'sandbox',
      sitekey: '1x00000000000000000000AA',
      secret: '1x0000000000000000000000000000000AA',
    }
  }
  if (local && !sitekey && !secret) return { mode: 'local' }
  if (!sitekey || !secret || !origin || /[123]x0{10,}/.test(sitekey + secret))
    throw Error(
      'Set production TURNSTILE_SITE_KEY, TURNSTILE_SECRET_KEY and GAME_ORIGIN. Use npm run dev for local puzzles.',
    )
  const url = new URL(origin)
  if (url.origin !== origin || (!local && url.protocol !== 'https:'))
    throw Error('GAME_ORIGIN must be a bare HTTPS origin')
  return { mode: 'live', sitekey, secret, origin, hostname: url.hostname }
}

export async function verify(config, token, request = fetch) {
  if (typeof token !== 'string' || !token.trim() || token.length > 2048) return false
  const res = await request('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret: config.secret, response: token }),
    signal: AbortSignal.timeout(8500),
  })
  if (!res.ok) throw Error('Verification unavailable')
  const data = await res.json()
  if (config.mode === 'sandbox')
    return data.success === true && data.metadata?.result_with_testing_key === true
  return (
    data.success === true &&
    !data.metadata?.result_with_testing_key &&
    data.action === action &&
    data.hostname === config.hostname
  )
}

function image(svg) {
  return 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64')
}
function tile(light) {
  const shape = light
    ? '<rect x="-18" y="-32" width="36" height="64" rx="7" fill="#202329"/>' +
      ['#ff6755', '#ffcd45', '#8bd843']
        .map((c, i) => '<circle r="7" cy="' + (i * 19 - 19) + '" fill="' + c + '"/>')
        .join('')
    : [
        '<path d="M0 -31 L30 21 H-30Z" stroke="#ee6456" stroke-width="6" fill="white"/><path d="M0 -14v18m0 4v5" stroke="#16181a" stroke-width="6"/>',
        '<circle r="27" fill="#3271a1"/><path d="M-15 0h28M0 -13l13 13L0 13" stroke="white" stroke-width="7" fill="none"/>',
        '<rect x="-25" y="-26" width="50" height="52" rx="4" fill="#253e58"/><path d="M-9 17v-32h10a10 10 0 010 20h-10" stroke="white" stroke-width="6" fill="none"/>',
      ][randomInt(3)]
  return image(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="hsl(' +
      randomInt(175, 225) +
      ',22%,78%)"/><path d="M0 90V65h24V50h18v31H70V60h30v40H0" fill="#a1acb3"/><g transform="translate(' +
      randomInt(40, 61) +
      ' 44) rotate(' +
      randomInt(-10, 11) +
      ')"><rect x="-4" y="12" width="8" height="56" fill="#58606b"/>' +
      shape +
      '</g></svg>',
  )
}
export function makePuzzle(step, captcha) {
  if (step === 0) {
    const set = alphabet
    const answer = Array.from({ length: 5 }, () => set[randomInt(set.length)]).join('')
    return {
      answer,
      images: [image(captcha(answer, { width: 270, height: 85, fontSize: 58, noise: 3 }))],
    }
  }
  const selected = new Set(),
    n = randomInt(2, 5)
  while (selected.size < n) selected.add(randomInt(9))
  return {
    answer: [...selected].sort().join(','),
    images: Array.from({ length: 9 }, (_, i) => tile(selected.has(i))),
  }
}

export function advance(s, path, body, t, generate) {
  const json = (data, status = 200) => ({ data, status })
  if (s.receipt) return json({ receipt: s.receipt, step: s.step })
  if (path === '/api/puzzle') {
    const { images, answer } = generate(s.step)
    s.task = { nonce: uid(), answer, until: t + ttl }
    return json({ step: s.step, nonce: s.task.nonce, images })
  }
  if (path !== '/api/answer') return json({}, 404)
  if (!s.task || s.task.until <= t || s.task.nonce !== body.nonce)
    return json({ error: 'refresh' }, 409)
  const { answer } = s.task
  delete s.task
  if (typeof body.answer !== 'string' || body.answer.trim().toUpperCase() !== answer)
    return json({ passed: false, step: s.step })
  if (++s.step === 2) s.receipt = randomBytes(3).toString('hex').toUpperCase()
  return json({ passed: true, step: s.step, receipt: s.receipt })
}
