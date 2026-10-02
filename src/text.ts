import type { Report } from './analyze.js'

export interface TextOptions {
  top?: number
  color?: boolean
  width?: number
}

export function renderText(report: Report, options: TextOptions = {}): string {
  const top = options.top ?? 10
  const width = Math.max(80, options.width ?? 100)
  const paint = (code: string) => (s: string) => (options.color ? `\x1b[${code}m${s}\x1b[0m` : s)
  const bold = paint('1')
  const dim = paint('2')
  const red = paint('31')
  const yellow = paint('33')
  const pct = (n: number) => `${Math.round(n * 100)}%`
  const scoreColor = (s: number) => (s >= 0.5 ? red : s >= 0.2 ? yellow : (x: string) => x)

  const { repo, totals, period } = report
  const range =
    period.first && period.last
      ? `${period.first.slice(0, 10)} to ${period.last.slice(0, 10)}`
      : 'no commits'
  const lines: string[] = [
    `${bold(repo.name)}  ${dim(`${range} · ${totals.commits} commits · ${totals.authors} authors (${totals.activeAuthors} active) · ${totals.files} files · ${totals.loc.toLocaleString('en-US')} lines`)}`,
  ]
  if (repo.shallow)
    lines.push(
      yellow('Shallow clone: history is incomplete. Run `git fetch --unshallow` for real numbers.'),
    )
  if (!totals.commits) {
    lines.push(
      '',
      'No commits touched the analyzed files in this period. Try --since "2 years" or --all.',
    )
    return lines.join('\n') + '\n'
  }

  const pathRoom = Math.max(24, width - 62)
  const hot = report.files.filter((f) => f.score > 0).slice(0, top)
  lines.push('', bold('Hotspots') + dim('  changed often and complex: refactor these first'))
  lines.push(
    table(
      ['#', 'File', 'Commits', 'Lines', 'Complexity', 'Score', 'Main author'],
      hot.map((f, i) => [
        String(i + 1),
        shorten(f.path, pathRoom),
        String(f.commits),
        String(f.loc),
        String(f.complexity),
        scoreColor(f.score)(f.score.toFixed(2)),
        f.mainAuthor ? `${f.mainAuthor} ${pct(f.mainAuthorShare)}` : '',
      ]),
      [false, false, true, true, true, true, false],
    ),
  )

  lines.push('', bold('Change coupling') + dim('  files that keep changing together'))
  lines.push(
    report.coupling.length
      ? table(
          ['File', '', 'File', 'Shared', 'Degree'],
          report.coupling
            .slice(0, top)
            .map((p) => [
              shorten(p.a, (width - 24) / 2),
              '<>',
              shorten(p.b, (width - 24) / 2),
              String(p.shared),
              pct(p.degree),
            ]),
          [false, false, false, true, true],
        )
      : dim(
          `  none above ${pct(report.settings.minCoupling)} with at least ${report.settings.minShared} shared commits`,
        ),
  )

  const islands = report.files
    .filter((f) => f.island && f.commits > 0)
    .sort((a, b) => b.complexity - a.complexity)
    .slice(0, top)
  lines.push(
    '',
    bold('Knowledge islands') +
      dim(`  one person made ${pct(report.settings.islandShare)}+ of the changes`),
  )
  lines.push(
    islands.length
      ? table(
          ['File', 'Lines', 'Owner', 'Share', ''],
          islands.map((f) => [
            shorten(f.path, pathRoom),
            String(f.loc),
            f.mainAuthor ?? '',
            pct(f.mainAuthorShare),
            f.ownerActive ? '' : red('inactive'),
          ]),
          [false, true, false, true, false],
        )
      : dim('  none'),
  )

  lines.push(
    '',
    bold('Bus factor by directory') + dim('  fewest people who made over half of the changes'),
  )
  lines.push(
    table(
      ['Directory', 'Commits', 'Bus factor', 'Top authors'],
      report.directories
        .filter((d) => d.commits > 0)
        .slice(0, top)
        .map((d) => [
          shorten(d.path, 40),
          String(d.commits),
          d.busFactor <= 1 ? red(String(d.busFactor)) : String(d.busFactor),
          d.topAuthors.map((a) => `${a.name} ${pct(a.share)}`).join(', '),
        ]),
      [false, true, true, false],
    ),
  )
  lines.push(
    '',
    dim(
      `Whole repository bus factor: ${totals.busFactor}. Analyzed in ${(report.elapsedMs / 1000).toFixed(1)}s.`,
    ),
  )
  return lines.join('\n') + '\n'
}

export function renderCsv(report: Report): string {
  const head =
    'path,commits,added,deleted,loc,complexity,score,main_author,main_author_share,authors,last_changed,island'
  const rows = report.files.map((f) =>
    [
      f.path,
      f.commits,
      f.added,
      f.deleted,
      f.loc,
      f.complexity,
      f.score,
      f.mainAuthor ?? '',
      f.mainAuthorShare,
      f.authors,
      f.lastChanged ?? '',
      f.island,
    ]
      .map(csvCell)
      .join(','),
  )
  return [head, ...rows].join('\n') + '\n'
}

function csvCell(value: string | number | boolean): string {
  const s = String(value)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

// oxlint-disable-next-line no-control-regex
const ANSI = /\x1b\[[0-9;]*m/g
// Combining marks (Thai vowels and tone marks above or below a letter) take no column.
const visible = (s: string) => [...s.replace(ANSI, '').replace(/\p{M}/gu, '')].length

function table(head: string[], rows: string[][], right: boolean[]): string {
  const widths = head.map((h, i) => Math.max(visible(h), ...rows.map((r) => visible(r[i] ?? ''))))
  const fmt = (cells: string[]) =>
    '  ' +
    cells
      .map((c, i) => {
        const pad = ' '.repeat(widths[i]! - visible(c))
        return right[i] ? pad + c : c + pad
      })
      .join('  ')
      .trimEnd()
  return [fmt(head), ...rows.map(fmt)].join('\n')
}

/** Keeps the file name and the first directory, drops the middle: "examples/…/users/index.ejs". */
function shorten(path: string, room: number): string {
  const max = Math.floor(room)
  if ([...path].length <= max) return path
  const parts = path.split('/')
  const name = parts.pop()!
  if (parts.length) {
    let tail = name
    for (let i = parts.length - 1; i >= 1; i--) {
      const next = `${parts[i]}/${tail}`
      if ([...`${parts[0]}/…/${next}`].length > max) break
      tail = next
    }
    const short =
      tail === `${parts.slice(1).join('/')}/${name}`
        ? `${parts[0]}/${tail}`
        : `${parts[0]}/…/${tail}`
    if ([...short].length <= max) return short
    if ([...`…/${name}`].length <= max) return `…/${name}`
  }
  const chars = [...name]
  return '…' + chars.slice(chars.length - (max - 1)).join('')
}
