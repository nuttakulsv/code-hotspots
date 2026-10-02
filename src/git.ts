import { execFile } from 'node:child_process'
import { basename } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)

export interface Change {
  path: string
  /** Previous path when git detected a rename in this commit */
  from?: string
  added: number
  deleted: number
}

export interface Commit {
  hash: string
  author: string
  email: string
  /** Committer time, Unix seconds (the same clock --since filters on) */
  time: number
  changes: Change[]
}

export interface RepoInfo {
  root: string
  /** Analyzed directory relative to the repository root, with a trailing slash, or '' */
  prefix: string
  name: string
  head: string
  shallow: boolean
}

export async function git(cwd: string, args: string[]): Promise<string> {
  // The whole log is buffered. That is fine up to a few hundred MB of numstat output.
  const { stdout } = await run('git', ['-c', 'core.quotePath=false', ...args], {
    cwd,
    maxBuffer: 2 ** 31 - 1,
    encoding: 'utf8',
  })
  return stdout
}

export async function repoInfo(dir: string): Promise<RepoInfo> {
  let out: string
  try {
    out = await git(dir, [
      'rev-parse',
      '--show-toplevel',
      '--show-prefix',
      '--is-shallow-repository',
      'HEAD',
    ])
  } catch (err) {
    const message = String((err as { stderr?: string }).stderr ?? err)
    const reason = /not a git repository/i.test(message)
      ? `${dir} is not inside a git repository`
      : /ambiguous argument 'HEAD'|unknown revision/i.test(message)
        ? `${dir} has no commits yet`
        : message.trim()
    throw new Error(reason, { cause: err })
  }
  const [root = dir, prefix = '', shallow = 'false', head = ''] = out.split('\n')
  return {
    root,
    prefix,
    name: basename(root),
    head: head.slice(0, 12),
    shallow: shallow === 'true',
  }
}

export async function listFiles(root: string): Promise<string[]> {
  const out = await git(root, ['ls-files', '-z'])
  return out.split('\0').filter(Boolean)
}

export async function readHistory(root: string, since?: string): Promise<Commit[]> {
  const args = [
    'log',
    '-z',
    '--no-merges',
    '-M',
    '--numstat',
    '--format=%x1e%H%x1f%aN%x1f%aE%x1f%ct',
  ]
  if (since) args.push(`--since=${since}`)
  return parseLog(await git(root, args))
}

/** Parses `git log -z --numstat --format=%x1e%H%x1f%aN%x1f%aE%x1f%ct`, newest commit first. */
export function parseLog(raw: string): Commit[] {
  const commits: Commit[] = []
  for (const chunk of raw.split('\x1e')) {
    if (!chunk) continue
    const end = chunk.search(/[\n\0]/)
    const header = end === -1 ? chunk : chunk.slice(0, end)
    const [hash = '', author = '', email = '', time = '0'] = header.split('\x1f')
    const changes: Change[] = []
    const tokens = end === -1 ? [] : chunk.slice(end).split('\0')
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i]?.replace(/^\n+/, '')
      if (!token) continue
      const m = /^(-|\d+)\t(-|\d+)\t(.*)$/s.exec(token)
      if (!m) continue
      const added = m[1] === '-' ? 0 : Number(m[1])
      const deleted = m[2] === '-' ? 0 : Number(m[2])
      if (m[3]) {
        changes.push({ path: m[3], added, deleted })
      } else {
        const from = tokens[++i] ?? ''
        const path = tokens[++i] ?? ''
        if (path) changes.push({ path, from, added, deleted })
      }
    }
    commits.push({ hash, author, email, time: Number(time), changes })
  }
  return commits
}
