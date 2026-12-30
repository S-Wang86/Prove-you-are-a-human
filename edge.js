import { DurableObject } from 'cloudflare:workers'
import { randomInt } from 'node:crypto'
import { action, advance, lifetime, makePuzzle, settings, verify } from './verification.js'
import glyphs from './.generated/glyphs.json'

function captcha(text) {
  const letters = [...text].map(
    (ch, i) =>
      `<g transform="translate(${54 * i + randomInt(-3, 4)} ${randomInt(-4, 5)}) rotate(${randomInt(-10, 11)} 27 42)">${glyphs[ch][randomInt(glyphs[ch].length)]}</g>`,
  )
  const lines = Array.from(
    { length: 3 },
    () =>
      `<path d="M0 ${randomInt(85)} Q135 ${randomInt(85)},270 ${randomInt(85)}" stroke="#666" fill="none"/>`,
  )
  return `<svg xmlns="http://www.w3.org/2000/svg" width="270" height="85" viewBox="0 0 270 85">${letters.join('')}${lines.join('')}</svg>`
}

function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  })
}

export class Exam extends DurableObject {
  async begin() {
    const until = Date.now() + lifetime
    await this.ctx.storage.setAlarm(until)
    await this.ctx.storage.put('exam', { step: 0, until })
  }
  async submit(path, body) {
    return this.ctx.blockConcurrencyWhile(async () => {
      const s = await this.ctx.storage.get('exam')
      const now = Date.now()
      if (!s || s.until <= now) return { data: { error: 'expired' }, status: 410 }
      const result = await advance(
        s,
        path,
        body,
        now,
        (step) => makePuzzle(step, captcha),
        settings(this.env),
      )
      if (result.status === 200) await this.ctx.storage.put('exam', s)
      return result
    })
  }
  async alarm() {
    await this.ctx.storage.deleteAll()
  }
}

export default {
  async fetch(request, env) {
    try {
      const { pathname: path, origin } = new URL(request.url)
      if (!['/api/config', '/api/start', '/api/puzzle', '/api/answer'].includes(path))
        return json({}, 404)
      const config = settings(env)
      if (origin !== config.origin) return json({}, 403)
      if (path === '/api/config' && request.method === 'GET')
        return json({ mode: config.mode, sitekey: config.sitekey, action })
      if (request.headers.get('Origin') !== origin) return json({}, 403)
      if (request.method !== 'POST' || request.headers.get('Content-Type') !== 'application/json')
        return json({}, 400)
      const length = Number(request.headers.get('Content-Length'))
      if (!length || length > 4096) return json({}, 413)
      const budget = await env.CHECK_LIMIT.limit({
        key: request.headers.get('CF-Connecting-IP') || 'unknown',
      })
      if (!budget.success) return json({ error: 'busy' }, 429)
      const body = await request.json().catch(() => null)
      if (!body || typeof body !== 'object') return json({}, 400)
      if (path === '/api/start') {
        if (!(await verify(config, body.token))) return json({ error: 'retry' }, 403)
        const id = env.EXAMS.newUniqueId()
        await env.EXAMS.get(id).begin()
        return json({ id: id.toString() })
      }
      let id
      try {
        id = env.EXAMS.idFromString(body.id)
      } catch {
        return json({ error: 'expired' }, 410)
      }
      const { data, status } = await env.EXAMS.get(id).submit(path, body)
      return json(data, status)
    } catch {
      return json({ error: 'unavailable' }, 503)
    }
  },
}
