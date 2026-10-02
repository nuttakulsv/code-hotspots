import { describe, expect, it } from 'vitest'
import { compileIgnore, DEFAULT_IGNORES } from '../src/ignore.js'

describe('compileIgnore', () => {
  it('matches like .gitignore', () => {
    const ignored = compileIgnore([
      '*.log',
      'build/',
      '/root-only.ts',
      'docs/**/draft-*.md',
      'src/gen/',
      '!src/gen/keep.ts',
      'file?.ts',
      '[ab].js',
    ])
    const cases: [string, boolean][] = [
      ['debug.log', true],
      ['deep/dir/debug.log', true],
      ['build/out.js', true],
      ['packages/x/build/out.js', true],
      ['builder.ts', false],
      ['root-only.ts', true],
      ['nested/root-only.ts', false],
      ['docs/a/b/draft-1.md', true],
      ['docs/draft-1.md', true],
      ['src/gen/a.ts', true],
      ['src/gen/keep.ts', false],
      ['file1.ts', true],
      ['file10.ts', false],
      ['a.js', true],
      ['c.js', false],
    ]
    for (const [path, expected] of cases) expect([path, ignored(path)]).toEqual([path, expected])
  })

  it('skips comments and blank lines', () => {
    const ignored = compileIgnore(['# *.ts', '', '   '])
    expect(ignored('a.ts')).toBe(false)
  })

  it('default list catches lockfiles, output, prose and manifests', () => {
    const ignored = compileIgnore(DEFAULT_IGNORES)
    for (const path of [
      'package-lock.json',
      'apps/web/pnpm-lock.yaml',
      'dist/index.js',
      'lib/x.min.js',
      'README.md',
      'package.json',
      'requirements-dev.txt',
      'src/__snapshots__/a.test.ts.snap',
    ]) {
      expect([path, ignored(path)]).toEqual([path, true])
    }
    for (const path of [
      'src/index.ts',
      'main.go',
      'app/models/user.rb',
      'tsconfig.json',
      '.github/workflows/ci.yml',
    ]) {
      expect([path, ignored(path)]).toEqual([path, false])
    }
  })
})
