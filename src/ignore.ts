export const DEFAULT_IGNORES = [
  // lockfiles
  'package-lock.json',
  'npm-shrinkwrap.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'bun.lock',
  'bun.lockb',
  'Cargo.lock',
  'Gemfile.lock',
  'poetry.lock',
  'Pipfile.lock',
  'uv.lock',
  'composer.lock',
  'go.sum',
  'flake.lock',
  // dependency manifests: they change with every release and dependency bump
  'package.json',
  'composer.json',
  'go.mod',
  'Cargo.toml',
  'pyproject.toml',
  'requirements*.txt',
  'Gemfile',
  // repository housekeeping
  '.gitignore',
  '.gitattributes',
  '.mailmap',
  '.editorconfig',
  // build output and vendored code
  'node_modules/',
  'dist/',
  'build/',
  'out/',
  'coverage/',
  'vendor/',
  'third_party/',
  '.next/',
  '.nuxt/',
  // minified, generated, snapshots
  '*.min.js',
  '*.min.css',
  '*.map',
  '*.snap',
  '*.pb.go',
  '*_pb2.py',
  '*.g.dart',
  '*.generated.*',
  '*.designer.cs',
  // prose and data, not code
  '*.md',
  '*.mdx',
  '*.rst',
  '*.txt',
  '*.csv',
  '*.tsv',
  '*.svg',
  'LICENSE*',
  'CHANGELOG*',
]

/**
 * gitignore-style matcher: `*`, `**`, `?`, `[abc]`, trailing `/` for directories,
 * a `/` inside the pattern anchors it to the root, `!` re-includes, last match wins.
 */
export function compileIgnore(patterns: string[]): (path: string) => boolean {
  const rules = patterns
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      const negate = line.startsWith('!')
      let pattern = negate ? line.slice(1) : line
      const dirOnly = pattern.endsWith('/')
      if (dirOnly) pattern = pattern.slice(0, -1)
      const anchored = pattern.includes('/')
      if (pattern.startsWith('/')) pattern = pattern.slice(1)
      const body = globToRegex(pattern)
      const start = anchored ? '^' : '(?:^|/)'
      const end = dirOnly ? '/' : '(?:$|/)'
      return { negate, re: new RegExp(start + body + end) }
    })

  return (path) => {
    let ignored = false
    for (const rule of rules) if (rule.re.test(path)) ignored = !rule.negate
    return ignored
  }
}

function globToRegex(glob: string): string {
  let re = ''
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]!
    if (c === '*') {
      if (glob[i + 1] === '*') {
        const slash = glob[i + 2] === '/'
        re += slash ? '(?:.*/)?' : '.*'
        i += slash ? 2 : 1
      } else {
        re += '[^/]*'
      }
    } else if (c === '?') {
      re += '[^/]'
    } else if (c === '[') {
      const close = glob.indexOf(']', i + 1)
      if (close === -1) {
        re += '\\['
      } else {
        re +=
          '[' +
          glob
            .slice(i + 1, close)
            .replace(/^!/, '^')
            .replace(/\\/g, '\\\\') +
          ']'
        i = close
      }
    } else {
      re += c.replace(/[.+^${}()|\\]/g, '\\$&')
    }
  }
  return re
}
