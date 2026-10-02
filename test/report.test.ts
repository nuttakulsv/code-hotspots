import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { runInNewContext } from 'node:vm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { analyze, type Report } from '../src/analyze.js'
import { renderHtml } from '../src/html.js'
import { renderSvg } from '../src/svg.js'
import { renderCsv, renderText } from '../src/text.js'
import { buildTree, layoutTree } from '../src/treemap.js'
import { cleanup, makeRepo, nested } from './helpers.js'

let report: Report

beforeAll(async () => {
  const steps = Array.from({ length: 6 }, (_, i) => ({
    author: i % 2 ? 'Ann & Co' : 'Ben',
    date: `2026-03-0${i + 1}T10:00:00Z`,
    files: {
      'api/orders.ts': nested(9, `o${i}`),
      'api/payments.ts': nested(6, `p${i}`),
      ...(i < 2 ? { 'web/<script>.ts': nested(3, `w${i}`), 'web/app.ts': nested(4, `a${i}`) } : {}),
    },
  }))
  report = await analyze(makeRepo(steps), { minShared: 2 })
})
afterAll(cleanup)

interface Stub {
  [key: string]: unknown
  innerHTML: string
  dataset: Record<string, string>
}

function runReport(html: string) {
  const data = /<script type="application\/json" id="data">([\s\S]*?)<\/script>/.exec(html)![1]!
  const code = /<script>\n([\s\S]*?)<\/script>/.exec(html)![1]!
  const listeners: Record<string, Record<string, (e: unknown) => void>> = {}
  const els: Record<string, Stub> = {}
  const el = (id: string): Stub => ({
    id,
    innerHTML: '',
    textContent: id === 'data' ? data : '',
    value: '',
    hidden: true,
    style: {},
    dataset: {},
    offsetWidth: 120,
    offsetHeight: 60,
    setAttribute(this: Stub, k: string, v: unknown) {
      this[k] = v
    },
    addEventListener(event: string, fn: (e: unknown) => void) {
      ;(listeners[id] ??= {})[event] = fn
    },
    getBoundingClientRect: () => ({ width: 900, height: 520, left: 0, top: 0 }),
    scrollIntoView() {},
  })
  const get = (id: string) => (els[id] ??= el(id))
  const tabs = ['hotspots', 'coupling', 'islands', 'dirs', 'authors'].map((t) => ({
    ...el(`tab-${t}`),
    dataset: { tab: t },
  }))
  const document = {
    getElementById: get,
    documentElement: {},
    querySelectorAll: () => tabs,
    querySelector: () => get('tabs'),
    addEventListener: (event: string, fn: (e: unknown) => void) => {
      ;(listeners.document ??= {})[event] = fn
    },
  }
  const context: Record<string, unknown> = {
    document,
    getComputedStyle: () => ({ getPropertyValue: () => ' 233,236,240' }),
    addEventListener: () => {},
  }
  runInNewContext(`${code}\nglobalThis.__layout = layout`, context)
  return { get, listeners, context }
}

describe('HTML report', () => {
  it('escapes untrusted names and paths', () => {
    const html = renderHtml(report)
    expect(html).not.toContain('<script>.ts')
    expect(html.match(/<script/g)).toHaveLength(2)
  })

  it('runs in a page: treemap, zoom, tooltip, tabs, sorting, filter', () => {
    const { get, listeners, context } = runReport(renderHtml(report))
    const svg = get('svg').innerHTML
    expect(svg).toContain('class="f"')
    expect(get('table').innerHTML).toContain('api/orders.ts')

    const dirK = /class="d" data-k="(\d+)"/.exec(svg)![1]!
    listeners.svg!.click!({ target: { dataset: { k: dirK } } })
    expect(get('crumbs').innerHTML).toContain('<button data-i="0">')

    const fileK = /class="f" data-k="(\d+)"/.exec(get('svg').innerHTML)![1]!
    listeners.svg!.mousemove!({ target: { dataset: { k: fileK } }, clientX: 20, clientY: 20 })
    expect(get('tip').hidden).toBe(false)
    expect(get('tip').innerHTML).toMatch(/commits/)

    listeners.tabs!.click!({ target: { dataset: { tab: 'coupling' } } })
    expect(get('table').innerHTML).toContain('Changes with')
    expect(get('table').innerHTML).toContain('api/payments.ts')

    listeners.tabs!.click!({ target: { dataset: { tab: 'authors' } } })
    expect(get('table').innerHTML).toContain('Ann &#38; Co')
    listeners.table!.click!({ target: { closest: () => ({ dataset: { k: 'commits' } }) } })
    expect(get('table').innerHTML).toContain('Commits ↓')

    listeners.tabs!.click!({ target: { dataset: { tab: 'hotspots' } } })
    get('filter').value = 'payments'
    listeners.filter!.input!({})
    expect(get('table').innerHTML).toContain('api/payments.ts')
    expect(get('table').innerHTML).not.toContain('api/orders.ts')

    // the embedded layout code is the same code the module runs
    const tree = buildTree(report.files)
    const embedded = (context.__layout as typeof layoutTree)(tree, 800, 500)
    expect(JSON.stringify(embedded)).toBe(JSON.stringify(layoutTree(tree, 800, 500)))
  })
})

const DIST = join(import.meta.dirname, '../dist/index.js')

describe.skipIf(!existsSync(DIST))('bundled build', () => {
  // The browser code is copied out of the bundle with Function#toString, so check it there too.
  it('produces a report whose script runs', async () => {
    const dist = (await import(pathToFileURL(DIST).href)) as { renderHtml: typeof renderHtml }
    const { get } = runReport(dist.renderHtml(report))
    expect(get('svg').innerHTML).toContain('class="f"')
    expect(get('table').innerHTML).toContain('api/orders.ts')
  })
})

describe('other formats', () => {
  it('renders an SVG with the repository name and file boxes', () => {
    const svg = renderSvg(report)
    expect(svg.startsWith('<svg')).toBe(true)
    expect(svg).toContain('api/orders.ts')
    expect(svg).not.toContain('<script>')
  })

  it('renders text tables', () => {
    const text = renderText(report, { color: false })
    expect(text).toMatch(/Hotspots/)
    expect(text).toMatch(/1\s+api\/orders\.ts\s+6\s+9\s+36\s+1\.00/)
    expect(text).toMatch(/api\/orders\.ts\s+<>\s+api\/payments\.ts\s+6\s+100%/)
    expect(text).toMatch(/Bus factor by directory/)
  })

  it('renders CSV with quoting', () => {
    const csv = renderCsv(report).split('\n')
    expect(csv[0]).toBe(
      'path,commits,added,deleted,loc,complexity,score,main_author,main_author_share,authors,last_changed,island',
    )
    expect(csv[1]).toMatch(/^api\/orders\.ts,6,/)
  })
})
