import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { analyze } from '../src/analyze.js'
import { cleanup, makeRepo, nested } from './helpers.js'

afterAll(cleanup)

const file = (report: Awaited<ReturnType<typeof analyze>>, path: string) => {
  const f = report.files.find((x) => x.path === path)
  if (!f) throw new Error(`${path} not in report`)
  return f
}

describe('analyze', () => {
  it('counts commits, measures complexity and ranks hotspots', async () => {
    const dir = makeRepo([
      {
        author: 'Ann',
        date: '2026-01-01T10:00:00Z',
        files: {
          'src/a.ts': nested(6, 'a1'),
          'src/b.ts': nested(2, 'b1'),
          'README.md': '# x\n',
          'package-lock.json': '{}\n',
        },
      },
      {
        author: 'Ann',
        date: '2026-01-02T10:00:00Z',
        files: { 'src/a.ts': nested(6, 'a2'), 'README.md': '# y\n' },
      },
      {
        author: 'Ben',
        date: '2026-01-03T10:00:00Z',
        files: { 'src/a.ts': nested(6, 'a3'), 'src/b.ts': nested(2, 'b2') },
      },
      { author: 'Ben', date: '2026-01-04T10:00:00Z', files: { 'src/a.ts': nested(6, 'a4') } },
    ])
    const report = await analyze(dir)
    expect(report.files.map((f) => f.path)).toEqual(['src/a.ts', 'src/b.ts'])
    const a = file(report, 'src/a.ts')
    expect(a).toMatchObject({
      commits: 4,
      loc: 6,
      complexity: 15,
      maxIndent: 5,
      score: 1,
      authors: 2,
    })
    // b: 2 of 4 commits, complexity 1 of 15
    expect(file(report, 'src/b.ts').score).toBeCloseTo((2 / 4) * (1 / 15), 3)
    expect(report.totals).toMatchObject({ commits: 4, authors: 2, files: 2, loc: 8 })
    expect(report.period.first).toBe('2026-01-01T10:00:00.000Z')
    expect(report.period.last).toBe('2026-01-04T10:00:00.000Z')
  })

  it('follows renames so history stays with the current file name', async () => {
    const dir = makeRepo([
      { author: 'Ann', date: '2026-01-01T10:00:00Z', files: { 'lib/old.ts': nested(8, 'v1') } },
      { author: 'Ann', date: '2026-01-02T10:00:00Z', files: { 'lib/old.ts': nested(8, 'v2') } },
      { author: 'Ann', date: '2026-01-03T10:00:00Z', mv: [['lib/old.ts', 'lib/new.ts']] },
      { author: 'Ann', date: '2026-01-04T10:00:00Z', mv: [['lib', 'core']] },
      { author: 'Ann', date: '2026-01-05T10:00:00Z', files: { 'core/new.ts': nested(8, 'v3') } },
    ])
    const report = await analyze(dir)
    expect(report.files.map((f) => f.path)).toEqual(['core/new.ts'])
    expect(file(report, 'core/new.ts').commits).toBe(5)
  })

  it('merges author aliases and honours .mailmap', async () => {
    const dir = makeRepo(
      [
        {
          author: 'Somchai Jaidee',
          email: 'somchai@work.test',
          date: '2026-01-01T10:00:00Z',
          files: { 'a.ts': 'a\n' },
        },
        {
          author: 'somchai jaidee',
          email: 'sj@home.test',
          date: '2026-01-02T10:00:00Z',
          files: { 'a.ts': 'b\n' },
        },
        {
          author: 'SJ',
          email: 'sj@home.test',
          date: '2026-01-03T10:00:00Z',
          files: { 'a.ts': 'c\n' },
        },
        {
          author: 'old nick',
          email: 'nick@legacy.test',
          date: '2026-01-04T10:00:00Z',
          files: { 'a.ts': 'd\n' },
        },
        {
          author: 'Somchai Jaidee',
          email: 'somchai@work.test',
          date: '2026-01-05T10:00:00Z',
          files: { 'a.ts': 'e\n' },
        },
      ],
      { '.mailmap': 'Somchai Jaidee <somchai@work.test> old nick <nick@legacy.test>\n' },
    )
    const report = await analyze(dir)
    expect(report.authors.map((a) => [a.name, a.commits])).toEqual([['Somchai Jaidee', 5]])
    expect(file(report, 'a.ts')).toMatchObject({
      authors: 1,
      mainAuthor: 'Somchai Jaidee',
      mainAuthorShare: 1,
    })
  })

  it('does not merge different people who share a generic email', async () => {
    const dir = makeRepo([
      {
        author: 'Ann',
        email: 'you@example.com',
        date: '2026-01-01T10:00:00Z',
        files: { 'a.ts': 'a\n' },
      },
      {
        author: 'Ben',
        email: 'you@example.com',
        date: '2026-01-02T10:00:00Z',
        files: { 'a.ts': 'b\n' },
      },
    ])
    const report = await analyze(dir)
    expect(report.authors.map((a) => a.name).sort()).toEqual(['Ann', 'Ben'])
  })

  it('skips bot commits unless asked', async () => {
    const dir = makeRepo([
      { author: 'Ann', date: '2026-01-01T10:00:00Z', files: { 'a.ts': 'a\n' } },
      { author: 'dependabot[bot]', date: '2026-01-02T10:00:00Z', files: { 'a.ts': 'b\n' } },
      { author: 'renovate', date: '2026-01-03T10:00:00Z', files: { 'a.ts': 'c\n' } },
    ])
    expect(file(await analyze(dir), 'a.ts').commits).toBe(1)
    expect(file(await analyze(dir, { includeBots: true }), 'a.ts').commits).toBe(3)
  })

  it('finds change coupling and ignores huge commits for it', async () => {
    const together = Array.from({ length: 5 }, (_, i) => ({
      author: 'Ann',
      date: `2026-02-0${i + 1}T10:00:00Z`,
      files: { 'x.ts': `x${i}\n`, 'y.ts': `y${i}\n` },
    }))
    const bulk = Object.fromEntries(
      Array.from({ length: 40 }, (_, i) => [`gen/f${i}.ts`, `v2 ${i}\n`]),
    )
    const dir = makeRepo([
      ...together,
      { author: 'Ann', date: '2026-02-06T10:00:00Z', files: { 'x.ts': 'x alone\n' } },
      {
        author: 'Ann',
        date: '2026-02-07T10:00:00Z',
        files: { ...bulk, 'x.ts': 'xb\n', 'z.ts': 'zb\n' },
      },
      { author: 'Ann', date: '2026-02-08T10:00:00Z', files: { 'z.ts': 'z1\n', 'w.ts': 'w1\n' } },
    ])
    const report = await analyze(dir, { minShared: 1, minCoupling: 0.5 })
    const xy = report.coupling.find((p) => p.a === 'x.ts' && p.b === 'y.ts')
    // x: 7 commits, y: 5, shared 5 -> 5 / 6
    expect(xy).toEqual({ a: 'x.ts', b: 'y.ts', shared: 5, degree: 0.833 })
    // the 42-file commit is skipped, so x.ts and z.ts are not coupled through it
    expect(report.coupling.find((p) => p.a === 'x.ts' && p.b === 'z.ts')).toBeUndefined()
    expect(report.coupling.find((p) => p.a === 'w.ts' && p.b === 'z.ts')).toMatchObject({
      shared: 1,
    })
    expect(file(report, 'x.ts').commits).toBe(7)
  })

  it('reports knowledge islands, inactive owners and bus factor', async () => {
    const dir = makeRepo([
      {
        author: 'Alice',
        date: '2025-01-01T10:00:00Z',
        files: { 'billing/invoice.ts': nested(10, 'a') },
      },
      {
        author: 'Alice',
        date: '2025-01-02T10:00:00Z',
        files: { 'billing/invoice.ts': nested(10, 'b') },
      },
      { author: 'Bob', date: '2025-12-01T10:00:00Z', files: { 'web/page.ts': nested(4, 'a') } },
      { author: 'Carol', date: '2025-12-02T10:00:00Z', files: { 'web/page.ts': nested(4, 'b') } },
      { author: 'Carol', date: '2025-12-03T10:00:00Z', files: { 'web/form.ts': nested(4, 'c') } },
      { author: 'Bob', date: '2025-12-04T10:00:00Z', files: { 'web/form.ts': nested(4, 'd') } },
    ])
    const report = await analyze(dir, { since: undefined })
    expect(file(report, 'billing/invoice.ts')).toMatchObject({
      island: true,
      mainAuthor: 'Alice',
      mainAuthorShare: 1,
      ownerActive: false,
    })
    expect(file(report, 'web/page.ts').island).toBe(false)
    const billing = report.directories.find((d) => d.path === 'billing/')!
    expect(billing).toMatchObject({ busFactor: 1, inactiveShare: 1, commits: 2 })
    const web = report.directories.find((d) => d.path === 'web/')!
    // Bob and Carol each changed 12 lines, so neither alone made more than half
    expect(web.busFactor).toBe(2)
    expect(report.authors.find((a) => a.name === 'Alice')!.active).toBe(false)
    expect(report.totals.activeAuthors).toBe(2)
  })

  it('applies default ignores, .hotspotsignore and --exclude', async () => {
    const dir = makeRepo([
      {
        author: 'Ann',
        date: '2026-01-01T10:00:00Z',
        files: {
          'src/app.ts': 'a\n',
          'src/app.test.ts': 't\n',
          'src/legacy/keep.ts': 'k\n',
          'src/legacy/drop.ts': 'd\n',
          'dist/app.js': 'x\n',
          'docs/guide.md': '# g\n',
          'assets/logo.png': '\u0000PNG',
        },
      },
    ])
    writeFileSync(join(dir, '.hotspotsignore'), '# comment\nsrc/legacy/\n!src/legacy/keep.ts\n')
    const report = await analyze(dir, { exclude: ['*.test.ts'] })
    expect(report.files.map((f) => f.path).sort()).toEqual(['src/app.ts', 'src/legacy/keep.ts'])
    const all = await analyze(dir, { defaultIgnores: false })
    expect(all.files.map((f) => f.path)).toContain('dist/app.js')
    expect(all.files.map((f) => f.path)).not.toContain('assets/logo.png')
  })

  it('analyzes a subdirectory with paths relative to it', async () => {
    const dir = makeRepo([
      {
        author: 'Ann',
        date: '2026-01-01T10:00:00Z',
        files: { 'packages/api/src/a.ts': 'a\n', 'packages/web/b.ts': 'b\n' },
      },
      {
        author: 'Ann',
        date: '2026-01-02T10:00:00Z',
        files: { 'packages/api/src/a.ts': 'a2\n', 'packages/web/b.ts': 'b2\n' },
      },
    ])
    const report = await analyze(join(dir, 'packages/api'))
    expect(report.repo.path).toBe('packages/api/')
    expect(report.repo.name).toMatch(/\/packages\/api$/)
    expect(report.files.map((f) => [f.path, f.commits])).toEqual([['src/a.ts', 2]])
  })

  it('limits history with since', async () => {
    const dir = makeRepo([
      { author: 'Ann', date: '2019-06-01T10:00:00Z', files: { 'a.ts': 'old\n' } },
      { author: 'Ann', date: '2026-01-01T10:00:00Z', files: { 'a.ts': 'new\n' } },
    ])
    expect(file(await analyze(dir, { since: '2020-01-01' }), 'a.ts').commits).toBe(1)
    expect(file(await analyze(dir), 'a.ts').commits).toBe(2)
  })

  it('explains what is wrong with the directory', async () => {
    const empty = makeRepo([])
    await expect(analyze(empty)).rejects.toThrow(/no commits yet/)
    await expect(analyze('/')).rejects.toThrow(/not inside a git repository/)
    await expect(analyze(join(empty, 'missing'))).rejects.toThrow(/not a directory/)
  })
})
