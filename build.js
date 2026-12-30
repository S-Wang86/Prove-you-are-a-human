import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { readFile, cp, mkdir, rm, writeFile } from 'node:fs/promises'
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
await cp('assets', 'dist/assets', { recursive: true })
// One self-contained module per release. Old HTML can still load the unversioned entry.
const bundle = await build({
  entryPoints: ['game.js'],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  write: false,
})
const script = bundle.outputFiles[0].contents
const css = await readFile('style.css')
let html = await readFile('index.html', 'utf8')
for (const [name, data] of [
  ['game.js', script],
  ['style.css', css],
]) {
  const hash = createHash('sha256').update(data).digest('hex').slice(0, 14)
  const versioned = hash + '-' + name
  await writeFile('dist/' + versioned, data)
  await writeFile('dist/' + name, data)
  html = html.replace('./' + name, './' + versioned)
}
await writeFile('dist/index.html', html)
await writeFile(
  'dist/_headers',
  ['/', '/index.html', '/game.js', '/style.css']
    .map((path) => path + '\n  Cache-Control: no-store')
    .join('\n') + '\n',
)
