import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { pathToFileURL } from 'node:url'
import captcha from 'svg-captcha'

import { action, advance, lifetime, makePuzzle, settings, uid, verify } from './verification.js'
export { settings, verify }
export const puzzle = (step) => makePuzzle(step, captcha)
const mime = {
  '.js': 'text/javascript',
  '.html': 'text/html',
  '.css': 'text/css',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
}
const publicFiles = [
  '/index.html',
  '/style.css',
  '/game.js',
  '/rules.js',
  '/score.js',
  '/battle.js',
  '/config.js',
]
export function app(config, { now = Date.now, generate = puzzle, check = verify } = {}) {
  const sessions = new Map(),
    limits = new Map()
  async function route(req, res) {
    const path = new URL(req.url, 'http://localhost').pathname
    const json = (data, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(data))
    }
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cache-Control', 'no-store')
    if (!path.startsWith('/api/')) {
      const file = path === '/' ? '/index.html' : path
      if (!publicFiles.includes(file) && !/^\/assets\/[\w.-]+\.(woff2|png|svg|mp3)$/.test(file))
        return json({}, 404)
      const bytes = await readFile(new URL('.' + file, import.meta.url)).catch(() => null)
      if (!bytes) return json({}, 404)
      res.writeHead(200, { 'Content-Type': mime[extname(file)] })
      return res.end(bytes)
    }
    const origin = req.headers.origin
    if (origin && origin !== (config.origin || 'http://' + req.headers.host)) return json({}, 403)
    if (config.origin) res.setHeader('Access-Control-Allow-Origin', config.origin)
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Methods': 'GET, POST',
        'Access-Control-Allow-Headers': 'Content-Type',
      })
      return res.end()
    }
    if (path === '/api/config') return json({ mode: config.mode, sitekey: config.sitekey, action })
    if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json')
      return json({}, 400)
    let raw = ''
    for await (const part of req) {
      raw += part
      if (raw.length > 4096) return json({}, 413)
    }
    let body
    try {
      body = JSON.parse(raw)
    } catch {
      return json({}, 400)
    }
    if (!body || typeof body !== 'object') return json({}, 400)
    const t = now(),
      ip = req.socket.remoteAddress
    for (const [k, v] of limits) if (v.until <= t) limits.delete(k)
    for (const [k, v] of sessions) if (v.until <= t) sessions.delete(k)
    const budget = limits.get(ip) || { count: 0, until: t + 60000 }
    limits.set(ip, budget)
    if (++budget.count > 120) return json({ error: 'busy' }, 429)
    if (path === '/api/start') {
      if (sessions.size >= 2500) return json({ error: 'busy' }, 503)
      if (config.mode !== 'local' && !(await check(config, body.token)))
        return json({ error: 'retry' }, 403)
      const id = uid()
      sessions.set(id, { step: 0, until: now() + lifetime })
      return json({ id })
    }
    const s = sessions.get(body.id)
    if (!s) return json({ error: 'expired' }, 410)
    const result = await advance(s, path, body, t, generate, config, check)
    return json(result.data, result.status)
  }
  return createServer((req, res) =>
    route(req, res).catch(() => {
      res.writeHead(503)
      res.end('{}')
    }),
  )
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const local = process.argv.includes('--local'),
    port = Number(process.env.PORT || (process.argv.includes('--sandbox') ? 4174 : 4173))
  const env = process.argv.includes('--sandbox')
    ? { ...process.env, TURNSTILE_SANDBOX: '1' }
    : process.env
  const config = settings(env, local),
    host = local ? '127.0.0.1' : process.env.HOST || '127.0.0.1'
  app(config).listen(port, host, () =>
    console.log('Humanity OS (' + config.mode + ') http://' + host + ':' + port),
  )
}
