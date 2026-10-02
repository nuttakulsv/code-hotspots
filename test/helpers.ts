import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

export interface Step {
  author: string
  email?: string
  date: string
  /** path -> content, or null to delete */
  files?: Record<string, string | null>
  mv?: [string, string][]
}

const dirs: string[] = []

export function makeRepo(steps: Step[], extra: Record<string, string> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'code-hotspots-'))
  dirs.push(dir)
  const git = (args: string[], env: Record<string, string> = {}) =>
    execFileSync('git', args, { cwd: dir, env: { ...process.env, ...env }, stdio: 'pipe' })
  git(['init', '-q', '-b', 'main'])
  git(['config', 'commit.gpgsign', 'false'])
  for (const [path, content] of Object.entries(extra)) write(dir, path, content)
  steps.forEach((step, i) => {
    for (const [from, to] of step.mv ?? []) {
      mkdirSync(dirname(join(dir, to)), { recursive: true })
      git(['mv', from, to])
    }
    for (const [path, content] of Object.entries(step.files ?? {})) {
      if (content === null) git(['rm', '-q', path])
      else write(dir, path, content)
    }
    git(['add', '-A'])
    const email = step.email ?? `${step.author.toLowerCase().replace(/\W+/g, '.')}@example.test`
    const env = {
      GIT_AUTHOR_NAME: step.author,
      GIT_AUTHOR_EMAIL: email,
      GIT_COMMITTER_NAME: step.author,
      GIT_COMMITTER_EMAIL: email,
      GIT_AUTHOR_DATE: step.date,
      GIT_COMMITTER_DATE: step.date,
    }
    git(['commit', '-q', '--allow-empty', '-m', `step ${i + 1}`], env)
  })
  return dir
}

function write(dir: string, path: string, content: string) {
  mkdirSync(dirname(join(dir, path)), { recursive: true })
  writeFileSync(join(dir, path), content)
}

export function cleanup() {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
}

/** Text with `depth` levels of 2-space indentation per line, e.g. nested(3) has complexity 0+1+2. */
export function nested(levels: number, tag = 'x'): string {
  return Array.from({ length: levels }, (_, i) => '  '.repeat(i) + `${tag}${i}`).join('\n') + '\n'
}
