import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { isBinary, measure } from './complexity.js'
import { listFiles, readHistory, repoInfo, type Commit } from './git.js'
import { compileIgnore, DEFAULT_IGNORES } from './ignore.js'
import { VERSION } from './version.js'

export interface Options {
  /** Anything `git log --since` accepts. Omit for the whole history. */
  since?: string
  exclude?: string[]
  defaultIgnores?: boolean
  includeBots?: boolean
  /** Directory depth used for the bus factor table */
  depth?: number
  /** Minimum commits two files must share to count as coupled */
  minShared?: number
  /** Minimum coupling degree, 0..1 */
  minCoupling?: number
  /** Commits touching more files than this are skipped for coupling */
  maxCommitSize?: number
  /** Main-author share that marks a knowledge island, 0..1 */
  islandShare?: number
  /** Authors with no commit for this many months count as inactive */
  inactiveMonths?: number
}

export interface FileReport {
  path: string
  loc: number
  complexity: number
  maxIndent: number
  commits: number
  added: number
  deleted: number
  /** Normalized commits × normalized complexity, relative to the top hotspot (1) */
  score: number
  lastChanged: string | null
  authors: number
  mainAuthor: string | null
  /** Share of changed lines by the main author, 0..1 */
  mainAuthorShare: number
  ownerActive: boolean | null
  island: boolean
}

export interface CouplingPair {
  a: string
  b: string
  shared: number
  /** shared / average commits of the two files, 0..1 */
  degree: number
}

export interface DirectoryReport {
  path: string
  files: number
  loc: number
  commits: number
  /** Fewest authors who together made more than half of the changes */
  busFactor: number
  topAuthors: { name: string; share: number }[]
  /** Share of changes made by authors who are now inactive, 0..1 */
  inactiveShare: number
}

export interface AuthorReport {
  name: string
  commits: number
  lines: number
  lastCommit: string
  active: boolean
}

export interface Report {
  tool: { name: 'code-hotspots'; version: string }
  repo: { name: string; root: string; path: string; head: string; shallow: boolean }
  period: { since: string | null; first: string | null; last: string | null }
  totals: {
    commits: number
    authors: number
    activeAuthors: number
    files: number
    loc: number
    busFactor: number
  }
  files: FileReport[]
  coupling: CouplingPair[]
  directories: DirectoryReport[]
  authors: AuthorReport[]
  settings: Required<Omit<Options, 'since'>> & { since: string | null }
  elapsedMs: number
}

const BOT = /\[bot\]$|^(dependabot|renovate|github-actions|greenkeeper|snyk-bot|mergify)\b/i
const MAX_FILE_BYTES = 2_000_000
const MONTH = 30.44 * 24 * 3600

interface Acc {
  commits: number
  added: number
  deleted: number
  last: number
  authors: Map<string, number>
}

export async function analyze(dir: string, options: Options = {}): Promise<Report> {
  const started = Date.now()
  const settings = {
    since: options.since ?? null,
    exclude: options.exclude ?? [],
    defaultIgnores: options.defaultIgnores ?? true,
    includeBots: options.includeBots ?? false,
    depth: options.depth ?? 1,
    minShared: options.minShared ?? 5,
    minCoupling: options.minCoupling ?? 0.3,
    maxCommitSize: options.maxCommitSize ?? 30,
    islandShare: options.islandShare ?? 0.8,
    inactiveMonths: options.inactiveMonths ?? 6,
  }

  if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(`${dir} is not a directory`)
  }
  const info = await repoInfo(dir)
  const ignored = compileIgnore([
    ...(settings.defaultIgnores ? DEFAULT_IGNORES : []),
    ...readLines(join(dir, '.hotspotsignore')),
    ...settings.exclude,
  ])

  const [tracked, history] = await Promise.all([
    listFiles(info.root),
    readHistory(info.root, settings.since ?? undefined),
  ])

  const files = new Map<string, ReturnType<typeof measure>>()
  for (const full of tracked) {
    if (!full.startsWith(info.prefix)) continue
    const path = full.slice(info.prefix.length)
    if (ignored(path)) continue
    const m = readMeasure(join(info.root, full))
    if (m) files.set(path, m)
  }

  const commits = unifyAuthors(
    settings.includeBots ? history : history.filter((c) => !BOT.test(c.author)),
  )
  const now = commits.reduce((max, c) => Math.max(max, c.time), 0)
  const lastSeen = new Map<string, number>()
  for (const c of commits) if (!lastSeen.has(c.author)) lastSeen.set(c.author, c.time)
  const isActive = (author: string) =>
    now - (lastSeen.get(author) ?? 0) <= settings.inactiveMonths * MONTH

  const acc = new Map<string, Acc>()
  const authorStats = new Map<string, { commits: number; lines: number }>()
  const commitFiles: string[][] = []
  const renamed = new Map<string, string>()
  const resolve = (path: string) => {
    const seen = new Set<string>()
    while (renamed.has(path) && !seen.has(path)) {
      seen.add(path)
      path = renamed.get(path)!
    }
    return path
  }

  // git log lists the newest commit first, so a rename is seen before the older history of the
  // file and every earlier path can be pointed at the current name.
  for (const commit of commits) {
    const touched = new Set<string>()
    for (const change of commit.changes) {
      const current = resolve(change.path)
      if (change.from !== undefined && change.from !== current) renamed.set(change.from, current)
      if (!current.startsWith(info.prefix)) continue
      const path = current.slice(info.prefix.length)
      if (!files.has(path)) continue
      const weight = Math.max(1, change.added + change.deleted)
      const a = acc.get(path) ?? { commits: 0, added: 0, deleted: 0, last: 0, authors: new Map() }
      if (!touched.has(path)) a.commits++
      a.added += change.added
      a.deleted += change.deleted
      a.last = Math.max(a.last, commit.time)
      a.authors.set(commit.author, (a.authors.get(commit.author) ?? 0) + weight)
      acc.set(path, a)
      touched.add(path)
      const s = authorStats.get(commit.author) ?? { commits: 0, lines: 0 }
      s.lines += change.added + change.deleted
      authorStats.set(commit.author, s)
    }
    if (touched.size) {
      authorStats.get(commit.author)!.commits++
      commitFiles.push([...touched])
    }
  }

  let maxCommits = 0
  let maxComplexity = 0
  for (const [path, m] of files) {
    maxCommits = Math.max(maxCommits, acc.get(path)?.commits ?? 0)
    maxComplexity = Math.max(maxComplexity, m.complexity)
  }
  const raw = (path: string, complexity: number) =>
    maxCommits && maxComplexity
      ? ((acc.get(path)?.commits ?? 0) / maxCommits) * (complexity / maxComplexity)
      : 0
  let maxRaw = 0
  for (const [path, m] of files) maxRaw = Math.max(maxRaw, raw(path, m.complexity))

  const fileReports: FileReport[] = []
  for (const [path, m] of files) {
    const a = acc.get(path)
    const commitsN = a?.commits ?? 0
    const [mainAuthor, mainWeight] = top(a?.authors)
    const total = sum(a?.authors)
    const share = total ? mainWeight / total : 0
    fileReports.push({
      path,
      loc: m.loc,
      complexity: m.complexity,
      maxIndent: m.maxIndent,
      commits: commitsN,
      added: a?.added ?? 0,
      deleted: a?.deleted ?? 0,
      score: maxRaw ? round(raw(path, m.complexity) / maxRaw) : 0,
      lastChanged: a ? iso(a.last) : null,
      authors: a?.authors.size ?? 0,
      mainAuthor,
      mainAuthorShare: round(share),
      ownerActive: mainAuthor ? isActive(mainAuthor) : null,
      island: share >= settings.islandShare && m.loc > 0,
    })
  }
  fileReports.sort(
    (x, y) => y.score - x.score || y.commits - x.commits || x.path.localeCompare(y.path),
  )

  const coupling = couple(commitFiles, acc, settings)
  const directories = byDirectory(fileReports, acc, commitFiles, settings.depth, isActive)
  const allWeights = new Map<string, number>()
  for (const a of acc.values())
    for (const [name, w] of a.authors) {
      allWeights.set(name, (allWeights.get(name) ?? 0) + w)
    }

  const authors: AuthorReport[] = [...authorStats]
    .map(([name, s]) => ({
      name,
      commits: s.commits,
      lines: s.lines,
      lastCommit: iso(lastSeen.get(name) ?? 0),
      active: isActive(name),
    }))
    .sort((x, y) => y.lines - x.lines || y.commits - x.commits)

  const scoped = commitFiles.length
  const first = commits.reduce((min, c) => Math.min(min, c.time), Infinity)
  return {
    tool: { name: 'code-hotspots', version: VERSION },
    repo: {
      name: info.prefix ? `${info.name}/${info.prefix.replace(/\/$/, '')}` : info.name,
      root: info.root,
      path: info.prefix,
      head: info.head,
      shallow: info.shallow,
    },
    period: {
      since: settings.since,
      first: commits.length ? iso(first) : null,
      last: commits.length ? iso(now) : null,
    },
    totals: {
      commits: scoped,
      authors: authors.length,
      activeAuthors: authors.filter((a) => a.active).length,
      files: fileReports.length,
      loc: fileReports.reduce((n, f) => n + f.loc, 0),
      busFactor: busFactor(allWeights),
    },
    files: fileReports,
    coupling,
    directories,
    authors,
    settings,
    elapsedMs: Date.now() - started,
  }
}

const GENERIC_EMAIL =
  /^(none|nobody|root|noreply|no-reply|unknown|user|you|me|test)@|@(example\.(com|org)|localhost(\.localdomain)?|\(none\))$|^noreply@github\.com$/i

/**
 * One person often commits as "TJ Holowaychuk" and "Tj Holowaychuk", or with two emails.
 * .mailmap is applied by git first; on top of that, names that only differ in case and
 * commits sharing a non-generic email are treated as the same author.
 */
function unifyAuthors(commits: Commit[]): Commit[] {
  const parent = new Map<string, string>()
  const find = (k: string): string => {
    let root = k
    while ((parent.get(root) ?? root) !== root) root = parent.get(root)!
    parent.set(k, root)
    return root
  }
  const add = (k: string) => {
    if (!parent.has(k)) parent.set(k, k)
  }
  const keys = (c: Commit) => {
    const out = [`n:${c.author.toLowerCase()}`]
    const email = c.email.toLowerCase()
    if (email.includes('@') && !GENERIC_EMAIL.test(email)) out.push(`e:${email}`)
    return out
  }
  for (const c of commits) {
    const [first, ...rest] = keys(c)
    add(first!)
    for (const k of rest) {
      add(k)
      parent.set(find(k), find(first!))
    }
  }
  const names = new Map<string, Map<string, number>>()
  for (const c of commits) {
    const group = find(keys(c)[0]!)
    const counts = names.get(group) ?? new Map<string, number>()
    counts.set(c.author, (counts.get(c.author) ?? 0) + 1)
    names.set(group, counts)
  }
  const display = new Map<string, string>()
  for (const [group, counts] of names) display.set(group, top(counts)[0]!)
  return commits.map((c) => ({ ...c, author: display.get(find(keys(c)[0]!))! }))
}

function couple(
  commitFiles: string[][],
  acc: Map<string, Acc>,
  settings: { maxCommitSize: number; minShared: number; minCoupling: number },
): CouplingPair[] {
  const shared = new Map<string, number>()
  for (const files of commitFiles) {
    if (files.length < 2 || files.length > settings.maxCommitSize) continue
    const sorted = [...files].sort()
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        const key = `${sorted[i]}\0${sorted[j]}`
        shared.set(key, (shared.get(key) ?? 0) + 1)
      }
    }
  }
  const pairs: CouplingPair[] = []
  for (const [key, n] of shared) {
    if (n < settings.minShared) continue
    const [a = '', b = ''] = key.split('\0')
    const avg = ((acc.get(a)?.commits ?? 0) + (acc.get(b)?.commits ?? 0)) / 2
    const degree = avg ? n / avg : 0
    if (degree >= settings.minCoupling) pairs.push({ a, b, shared: n, degree: round(degree) })
  }
  return pairs
    .sort((x, y) => y.degree - x.degree || y.shared - x.shared || x.a.localeCompare(y.a))
    .slice(0, 500)
}

function byDirectory(
  files: FileReport[],
  acc: Map<string, Acc>,
  commitFiles: string[][],
  depth: number,
  isActive: (author: string) => boolean,
): DirectoryReport[] {
  const dirOf = (path: string) => {
    const parts = path.split('/').slice(0, -1)
    return parts.length ? parts.slice(0, depth).join('/') + '/' : './'
  }
  const dirs = new Map<string, { files: number; loc: number; weights: Map<string, number> }>()
  for (const f of files) {
    const key = dirOf(f.path)
    const d = dirs.get(key) ?? { files: 0, loc: 0, weights: new Map() }
    d.files++
    d.loc += f.loc
    for (const [name, w] of acc.get(f.path)?.authors ?? []) {
      d.weights.set(name, (d.weights.get(name) ?? 0) + w)
    }
    dirs.set(key, d)
  }
  const commitsPerDir = new Map<string, number>()
  for (const touched of commitFiles) {
    for (const key of new Set(touched.map(dirOf))) {
      commitsPerDir.set(key, (commitsPerDir.get(key) ?? 0) + 1)
    }
  }
  return [...dirs]
    .map(([path, d]) => {
      const total = sum(d.weights)
      const ranked = [...d.weights].sort((x, y) => y[1] - x[1])
      const inactive = ranked.filter(([name]) => !isActive(name)).reduce((n, [, w]) => n + w, 0)
      return {
        path,
        files: d.files,
        loc: d.loc,
        commits: commitsPerDir.get(path) ?? 0,
        busFactor: busFactor(d.weights),
        topAuthors: ranked.slice(0, 3).map(([name, w]) => ({ name, share: round(w / total) })),
        inactiveShare: total ? round(inactive / total) : 0,
      }
    })
    .sort((x, y) => y.commits - x.commits || y.loc - x.loc)
}

function busFactor(weights: Map<string, number>): number {
  const total = sum(weights)
  if (!total) return 0
  let covered = 0
  let n = 0
  for (const w of [...weights.values()].sort((x, y) => y - x)) {
    covered += w
    n++
    if (covered > total / 2) break
  }
  return n
}

function readMeasure(file: string) {
  try {
    if (statSync(file).size > MAX_FILE_BYTES) return null
    const buf = readFileSync(file)
    if (isBinary(buf)) return null
    return measure(buf.toString('utf8'))
  } catch {
    return null
  }
}

function readLines(file: string): string[] {
  try {
    return readFileSync(file, 'utf8').split(/\r?\n/)
  } catch {
    return []
  }
}

function top(map?: Map<string, number>): [string | null, number] {
  let best: [string | null, number] = [null, 0]
  for (const [k, v] of map ?? [])
    if (v > best[1] || (v === best[1] && best[0] && k < best[0])) best = [k, v]
  return best
}

const sum = (map?: Map<string, number>) => [...(map?.values() ?? [])].reduce((a, b) => a + b, 0)
const round = (n: number) => Math.round(n * 1000) / 1000
const iso = (seconds: number) => new Date(seconds * 1000).toISOString()
