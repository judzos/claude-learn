import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'

const root = import.meta.dirname
const output = resolve(root, '../../docs/app')
await mkdir(output, { recursive: true })
const read = (file) => readFile(resolve(root, file), 'utf8')
const write = (name, text) => writeFile(resolve(output, name), text)
for (const size of [180, 192, 512])
  execFileSync('rsvg-convert', [
    '-w',
    String(size),
    '-h',
    String(size),
    '-o',
    resolve(output, size + '.png'),
    resolve(root, '../linux/learn.svg'),
  ])
await write(
  'manifest.webmanifest',
  JSON.stringify(
    {
      name: 'Learn',
      short_name: 'Learn',
      id: './',
      start_url: './',
      scope: './',
      display: 'standalone',
      theme_color: '#101112',
      background_color: '#101112',
      description: 'Private lessons, reading and recall on your device.',
      icons: [192, 512].flatMap((n) =>
        ['any', 'maskable'].map((purpose) => ({
          src: n + '.png',
          sizes: n + 'x' + n,
          type: 'image/png',
          purpose,
        })),
      ),
    },
    null,
    2,
  ) + '\n',
)
await build({
  stdin: { contents: "import './mobile.mjs'; import '../ui/app.js'", resolveDir: root },
  tsconfigRaw: { compilerOptions: {} },
  format: 'esm',
  bundle: true,
  platform: 'browser',
  target: ['safari16', 'chrome110'],
  minify: true,
  outfile: resolve(output, 'app.js'),
})
const html = (await read('../ui/index.html'))
  .replace(
    /<meta name="learn"[^>]*>/,
    '<meta name="theme-color" content="#101112"><link rel="manifest" href="./manifest.webmanifest"><link rel="apple-touch-icon" href="./180.png"><link rel="icon" href="./192.png">',
  )
  .replaceAll('"/app.', '"./app.')
  .replace('</body>', (await read('download.html')) + '</body>')
await write('index.html', html)
await copyFile(resolve(root, '../ui/app.css'), resolve(output, 'app.css'))
const hash = createHash('sha256')
for (const file of [
  'index.html',
  'app.css',
  'app.js',
  'manifest.webmanifest',
  '192.png',
  '512.png',
  '180.png',
])
  hash.update(await readFile(resolve(output, file)))
const worker = await read('sw.js')
await write('sw.js', worker.replace('__REV__', hash.update(worker).digest('hex').slice(0, 16)))
