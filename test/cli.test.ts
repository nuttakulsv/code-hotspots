import { execFile } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { sinceArg } from '../src/cli.js'
import { cleanup, makeRepo, nested } from './helpers.js'

const run = promisify(execFile)
const ROOT = join(import.meta.dirname, '..')
const CLI = join(ROOT, 'src/bin.ts')
const TSX = join(ROOT, 'node_modules/.bin/tsx')
let repo: string

async function cli(args: string[], cwd = repo) {
  try {
    const { stdout, stderr } = await run(TSX, [CLI, ...args], {
      cwd,
      env: { ...process.env, NO_COLOR: '1' },
    })
    return { code: 0, stdout, stderr }
  } catch (err) {
    const e = err as { code: number; stdout: string; stderr: string }
    return { code: e.code, stdout: e.stdout, stderr: e.stderr }
  }
}

beforeAll(() => {
  const now = new Date()
  const day = (n: number) => new Date(now.getTime() - n * 86_400_000).toISOString()
  repo = makeRepo([
    { author: 'Ann', date: day(900), files: { 'src/old.ts': nested(3, 'o') } },
    ...Array.from({ length: 5 }, (_, i) => ({
      author: i % 2 ? 'Ann' : 'Ben',
      date: day(30 - i),
      files: { 'src/core.ts': nested(8, `c${i}`), 'src/util.ts': nested(3, `u${i}`) },
    })),
  ])
})
afterAll(cleanup)

describe('cli', () => {
  it('prints the summary tables', async () => {
    const { code, stdout } = await cli([])
    expect(code).toBe(0)
    expect(stdout).toMatch(/Hotspots/)
    expect(stdout).toMatch(/1\s+src\/core\.ts\s+5/)
    expect(stdout).toMatch(/src\/core\.ts\s+<>\s+src\/util\.ts\s+5\s+100%/)
    // src/old.ts was last changed 900 days ago, outside the default 12 months
    expect(stdout).not.toMatch(/src\/old\.ts\s+1\s/)
  })

  it('takes the whole history with --all and prints JSON', async () => {
    const { code, stdout } = await cli(['--all', '--format', 'json'])
    expect(code).toBe(0)
    const report = JSON.parse(stdout)
    expect(report.totals.commits).toBe(6)
    expect(report.settings.since).toBeNull()
  })

  it('writes html, svg, csv and json reports', async () => {
    const out = (name: string) => join(repo, name)
    const { code, stdout } = await cli([
      '-o',
      'r.html',
      '-o',
      'r.svg',
      '-o',
      'r.csv',
      '-o',
      'r.json',
    ])
    expect(code).toBe(0)
    expect(stdout).toMatch(/Wrote r\.html/)
    expect(readFileSync(out('r.html'), 'utf8')).toMatch(/^<!doctype html>/)
    expect(readFileSync(out('r.svg'), 'utf8')).toMatch(/^<svg/)
    expect(readFileSync(out('r.csv'), 'utf8')).toMatch(/^path,commits/)
    expect(JSON.parse(readFileSync(out('r.json'), 'utf8')).files[0].path).toBe('src/core.ts')
  })

  it('analyzes a path given as argument', async () => {
    const { code, stdout } = await cli([join(repo, 'src'), '--format', 'csv'], '/')
    expect(code).toBe(0)
    expect(stdout.split('\n')[1]).toMatch(/^core\.ts,5,/)
  })

  it('fails clearly on bad input', async () => {
    expect((await cli(['--nope'])).code).toBe(2)
    const badFormat = await cli(['--format', 'xml'])
    expect(badFormat).toMatchObject({ code: 1 })
    expect(badFormat.stderr).toMatch(/Unknown --format/)
    expect((await cli(['-o', 'report.pdf'])).stderr).toMatch(/\.html, \.json, \.csv or \.svg/)
    expect((await cli(['--island', '150'])).stderr).toMatch(/between 0 and 100/)
    expect((await cli([], '/')).stderr).toMatch(/not inside a git repository/)
    expect(existsSync(join(repo, 'report.pdf'))).toBe(false)
  })

  it('shows help and version', async () => {
    expect((await cli(['--help'])).stdout).toMatch(/Usage/)
    expect((await cli(['-v'])).stdout.trim()).toBe(
      JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version,
    )
  })
})

describe('sinceArg', () => {
  it('expands short durations', () => {
    expect(sinceArg('6m')).toBe('6 months ago')
    expect(sinceArg('2y')).toBe('2 years ago')
    expect(sinceArg('12 months')).toBe('12 months ago')
    expect(sinceArg('2025-01-01')).toBe('2025-01-01')
    expect(sinceArg('3 weeks ago')).toBe('3 weeks ago')
  })
})
