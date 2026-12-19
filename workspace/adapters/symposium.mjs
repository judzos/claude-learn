import { readFile, readdir, lstat } from 'node:fs/promises'
import { join } from 'node:path'
import { parse } from 'yaml'

const types = new Set(['concepts', 'entities', 'topics', 'synthesis', 'sources', 'comparisons', 'queries'])
const slug = (value) =>
  value.split(/[|#]/)[0].split('/').at(-1).replace(/\.md$/i, '').trim().replaceAll(' ', '-').toLowerCase()
const summary = ({ key, title, field, type }) => ({ key, title, field, type })

async function entries(dir) {
  return (await readdir(dir, { withFileTypes: true })).filter((e) => /^[a-z0-9][a-z0-9_.-]*$/i.test(e.name))
}

function work(meta) {
  const authors = [meta.author].flat()
  if (!authors.length || !authors.every((a) => typeof a === 'string' && a.trim())) return
  if (
    typeof meta.source_url !== 'string' ||
    !/^https?:\/\//i.test(meta.source_url) ||
    !URL.canParse(meta.source_url)
  )
    return
  return { author: authors.join(', '), title: meta.title, url: meta.source_url }
}

// Only traverse the public section layout. No raw documents, tooling or symlinks.
export async function symposium(vault) {
  const root = join(vault, 'sections')
  if (!(await lstat(root)).isDirectory()) throw new Error('Expected Symposium content/sections')
  const pages = new Map(),
    names = new Map()
  let skipped = 0
  for (const field of await entries(root)) {
    if (!field.isDirectory()) continue
    for (const type of await entries(join(root, field.name))) {
      if (!type.isDirectory() || !types.has(type.name)) continue
      const dir = join(root, field.name, type.name)
      for (const file of await entries(dir)) {
        if (!file.isFile() || !file.name.endsWith('.md')) continue
        const raw = await readFile(join(dir, file.name), 'utf8')
        const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/)
        let meta
        try {
          if (match) meta = parse(match[1], { maxAliasCount: 0, logLevel: 'silent' })
        } catch {}
        if (meta && typeof meta === 'object') meta.title ??= raw.match(/^# (.+)$/m)?.[1]
        if (!meta || typeof meta.title !== 'string' || !meta.title.trim()) {
          skipped++
          continue
        }
        const key = ['sections', field.name, type.name, file.name.slice(0, -3)].join('/')
        const body = raw.slice(match[0].length).trim()
        const name = slug(file.name)
        names.set(name, names.has(name) ? null : key)
        pages.set(key, {
          key,
          field: field.name,
          type: type.name,
          title: meta.title,
          body,
          work: type.name === 'sources' && (meta.type === 'source' || !meta.type) ? work(meta) : undefined,
          refs: Array.isArray(meta.sources) ? meta.sources : [],
          links: [],
          backlinks: [],
        })
      }
    }
  }
  for (const page of pages.values()) {
    if (page.type === 'sources') page.works = page.work ? [page.work] : []
    else
      page.works = page.refs
        .map((ref) => typeof ref === 'string' && pages.get(names.get(slug(ref)))?.work)
        .filter(Boolean)
    if (!page.works.length || (page.type !== 'sources' && page.works.length !== page.refs.length)) {
      skipped++
      pages.delete(page.key)
    }
  }
  for (const page of pages.values()) {
    const ids = new Set([...page.body.matchAll(/\[\[([^\]\n]+)\]\]/g)].map((m) => names.get(slug(m[1]))))
    for (const key of ids) {
      const target = pages.get(key)
      if (!target || target === page) continue
      page.links.push(summary(target))
      target.backlinks.push(summary(page))
    }
  }
  function get(key) {
    const p = pages.get(key)
    if (!p) throw new Error('This page is unavailable or has unresolved sources.')
    return { ...summary(p), body: p.body, works: p.works, links: p.links, backlinks: p.backlinks }
  }
  const catalog = Array.from(pages.values(), (p) => ({
    ...summary(p),
    authors: [...new Set(p.works.map((w) => w.author))].join(', '),
  }))
  catalog.sort(
    (a, b) => Number(a.type === 'sources') - Number(b.type === 'sources') || a.title.localeCompare(b.title),
  )
  return { catalog, skipped, get }
}
