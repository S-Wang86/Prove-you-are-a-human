import { cp, mkdir, rm, writeFile } from 'node:fs/promises'
import captcha from 'svg-captcha'
import { alphabet } from './verification.js'

// The edge runtime has no local TTF file. Keep outlines in the private Worker bundle.
const glyphs = {}
for (const c of alphabet) {
  glyphs[c] = Array.from(
    { length: 4 },
    () => captcha(c, { width: 54, height: 85, fontSize: 58, noise: 0 }).match(/<path [^>]+\/>/)[0],
  )
}
await mkdir('.generated', { recursive: true })
await writeFile('.generated/glyphs.json', JSON.stringify(glyphs))
await rm('dist', { recursive: true, force: true })
await mkdir('dist')
for (const file of [
  'index.html',
  'game.js',
  'config.js',
  'battle.js',
  'rules.js',
  'score.js',
  'style.css',
  'assets',
]) {
  await cp(file, 'dist/' + file, { recursive: true })
}
