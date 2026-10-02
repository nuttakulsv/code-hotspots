import { writeFileSync } from 'node:fs'
import { extname, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { analyze } from './analyze.js'
import { renderHtml } from './html.js'
import { renderSvg } from './svg.js'
import { renderCsv, renderText } from './text.js'
import { VERSION } from './version.js'

const HELP = `code-hotspots ${VERSION}
Find the files to refactor first, from your git history.

Usage
  code-hotspots [path] [options]

Options
  --since <when>           period to analyze (default "12 months"); 6m, 2y, 2025-01-01, "3 weeks"
  --all                    analyze the whole history
  -o, --output <file>      write a report; .html, .json, .csv or .svg (repeatable)
  --format <text|json|csv> what to print (default text)
  --top <n>                rows per table in the terminal (default 10)
  --exclude <glob>         ignore more files, gitignore syntax (repeatable)
  --no-default-ignores     also analyze lockfiles, build output, docs and data files
  --include-bots           keep commits from dependabot, renovate and other bots
  --depth <n>              directory depth for the bus factor table (default 1)
  --min-shared <n>         coupling: minimum shared commits (default 5)
  --min-coupling <pct>     coupling: minimum degree in percent (default 30)
  --max-commit-size <n>    coupling: skip commits touching more files (default 30)
  --island <pct>           knowledge island: main author share in percent (default 80)
  --inactive <months>      author counts as inactive after this long (default 6)
  --no-color               plain output
  -h, --help               show this help
  -v, --version            show the version

Examples
  npx code-hotspots
  npx code-hotspots ../api --since 2y -o report.html
  npx code-hotspots --format json | jq '.files[:5]'
`

export async function main(argv = process.argv.slice(2)): Promise<number> {
  let parsed
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        since: { type: 'string' },
        all: { type: 'boolean' },
        output: { type: 'string', short: 'o', multiple: true },
        format: { type: 'string' },
        top: { type: 'string' },
        exclude: { type: 'string', multiple: true },
        'no-default-ignores': { type: 'boolean' },
        'include-bots': { type: 'boolean' },
        depth: { type: 'string' },
        'min-shared': { type: 'string' },
        'min-coupling': { type: 'string' },
        'max-commit-size': { type: 'string' },
        island: { type: 'string' },
        inactive: { type: 'string' },
        'no-color': { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' },
      },
    })
  } catch (err) {
    process.stderr.write(`${(err as Error).message}\nRun code-hotspots --help for usage.\n`)
    return 2
  }
  const { values: o, positionals } = parsed
  if (o.help) {
    process.stdout.write(HELP)
    return 0
  }
  if (o.version) {
    process.stdout.write(`${VERSION}\n`)
    return 0
  }

  const format = o.format ?? 'text'
  const outputs = o.output ?? []
  try {
    if (!['text', 'json', 'csv'].includes(format)) throw new Error(`Unknown --format "${format}"`)
    for (const file of outputs) {
      if (!['.html', '.json', '.csv', '.svg'].includes(extname(file).toLowerCase())) {
        throw new Error(
          `Cannot tell the report format from "${file}", use .html, .json, .csv or .svg`,
        )
      }
    }
    if (positionals.length > 1) throw new Error('Pass at most one path')

    const report = await analyze(resolve(positionals[0] ?? '.'), {
      since: o.all ? undefined : sinceArg(o.since ?? '12 months'),
      exclude: o.exclude,
      defaultIgnores: !o['no-default-ignores'],
      includeBots: o['include-bots'],
      depth: int(o.depth, 'depth'),
      minShared: int(o['min-shared'], 'min-shared'),
      minCoupling: percent(o['min-coupling'], 'min-coupling'),
      maxCommitSize: int(o['max-commit-size'], 'max-commit-size'),
      islandShare: percent(o.island, 'island'),
      inactiveMonths: int(o.inactive, 'inactive'),
    })

    for (const file of outputs) {
      const ext = extname(file).toLowerCase()
      const body =
        ext === '.html'
          ? renderHtml(report)
          : ext === '.svg'
            ? renderSvg(report)
            : ext === '.csv'
              ? renderCsv(report)
              : JSON.stringify(report, null, 2) + '\n'
      writeFileSync(file, body)
    }

    if (format === 'json') process.stdout.write(JSON.stringify(report, null, 2) + '\n')
    else if (format === 'csv') process.stdout.write(renderCsv(report))
    else {
      const color = !o['no-color'] && !!process.stdout.isTTY && !process.env.NO_COLOR
      process.stdout.write(
        renderText(report, { top: int(o.top, 'top'), color, width: process.stdout.columns }),
      )
      for (const file of outputs) process.stdout.write(`Wrote ${file}\n`)
      if (!outputs.length) process.stdout.write('Add -o report.html for the interactive treemap.\n')
    }
    return 0
  } catch (err) {
    process.stderr.write(`code-hotspots: ${(err as Error).message}\n`)
    return 1
  }
}

/** "6m" → "6 months ago"; dates and anything else git understands pass through. */
export function sinceArg(value: string): string {
  const units: Record<string, string> = { d: 'days', w: 'weeks', m: 'months', y: 'years' }
  const short = /^(\d+)\s*([dwmy])$/i.exec(value.trim())
  if (short) return `${short[1]} ${units[short[2]!.toLowerCase()]} ago`
  if (/^\d+\s+[a-z]+$/i.test(value.trim())) return `${value.trim()} ago`
  return value
}

function int(value: string | undefined, name: string): number | undefined {
  if (value === undefined) return undefined
  const n = Number(value)
  if (!Number.isInteger(n) || n < 0) throw new Error(`--${name} must be a whole number`)
  return n
}

function percent(value: string | undefined, name: string): number | undefined {
  if (value === undefined) return undefined
  const n = Number(value.replace(/%$/, ''))
  if (!Number.isFinite(n) || n < 0 || n > 100)
    throw new Error(`--${name} must be between 0 and 100`)
  return n / 100
}
