import type { Report } from './analyze.js'
import { buildTree, layoutTree } from './treemap.js'

export interface SvgOptions {
  width?: number
  height?: number
}

/** Static treemap: size is lines of code, colour is the hotspot score. */
export function renderSvg(report: Report, options: SvgOptions = {}): string {
  const width = options.width ?? 1200
  const height = options.height ?? 760
  const top = 64
  const bottom = 44
  const mapH = height - top - bottom
  const tree = buildTree(report.files)
  const boxes = layoutTree(tree, width - 32, mapH)
  const max = report.files.reduce((m, f) => Math.max(m, f.score), 0)

  const parts: string[] = []
  for (const b of boxes) {
    if (b.depth === 0) continue
    const x = (b.x + 16).toFixed(1)
    const y = (b.y + top).toFixed(1)
    const w = b.w.toFixed(1)
    const h = b.h.toFixed(1)
    if (b.node.c) {
      parts.push(
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#b9c0ca" stroke-width="${b.depth === 1 ? 1.2 : 0.6}"/>`,
      )
      if (b.label) parts.push(text(b.x + 20, b.y + top + 13, b.node.n, b.w - 8, 11, '#3b4350', 600))
      continue
    }
    const file = report.files[b.node.f!]!
    const t = max ? Math.sqrt(file.score / max) : 0
    const fill = heat(t, [233, 236, 240])
    parts.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="#ffffff" stroke-width="0.6"><title>${esc(file.path)}</title></rect>`,
    )
    if (b.w > 46 && b.h > 16) {
      parts.push(
        text(
          b.x + 19,
          b.y + top + 12,
          b.node.n,
          b.w - 6,
          10,
          t > 0.72 ? '#ffffff' : '#1f2630',
          400,
        ),
      )
    }
  }

  // Report.files is sorted by score, so a leaf's file index is its rank minus one.
  for (const b of boxes) {
    const rank = (b.node.f ?? 99) + 1
    if (b.node.c || rank > 5 || b.w < 24 || b.h < 24 || !report.files[rank - 1]!.score) continue
    const cx = b.x + 16 + b.w - 11
    const cy = b.y + top + 11
    parts.push(
      `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="8" fill="#1f2630"/><text x="${cx.toFixed(1)}" y="${(cy + 3.5).toFixed(1)}" font-size="10" font-weight="700" fill="#ffffff" text-anchor="middle">${rank}</text>`,
    )
  }

  const since = report.period.since ? `since ${report.period.since}` : 'whole history'
  const legendY = height - 22
  const stops = [0, 0.25, 0.5, 0.75, 1]
    .map((t) => `<stop offset="${t * 100}%" stop-color="${heat(t, [233, 236, 240])}"/>`)
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Inter, -apple-system, 'Segoe UI', Roboto, 'Noto Sans Thai', sans-serif">
<defs><linearGradient id="heat">${stops}</linearGradient></defs>
<rect width="${width}" height="${height}" fill="#ffffff"/>
<text x="16" y="30" font-size="20" font-weight="700" fill="#1f2630">${esc(report.repo.name)}</text>
<text x="16" y="50" font-size="12" fill="#5b6472">${esc(`${since} · ${report.totals.commits} commits · ${report.totals.authors} authors · ${report.totals.files} files · ${report.totals.loc.toLocaleString('en-US')} lines`)}</text>
${parts.join('\n')}
<text x="16" y="${legendY + 4}" font-size="11" fill="#5b6472">size = lines of code, colour = hotspot score (change frequency × complexity)</text>
<text x="${width - 256}" y="${legendY + 4}" font-size="11" fill="#5b6472" text-anchor="end">calm</text>
<rect x="${width - 248}" y="${legendY - 6}" width="180" height="12" rx="2" fill="url(#heat)"/>
<text x="${width - 60}" y="${legendY + 4}" font-size="11" fill="#5b6472">hotspot</text>
</svg>
`
}

/** 0..1 to a colour from `base` through amber to red. Self-contained: the HTML report embeds it. */
export function heat(t: number, base: [number, number, number]): string {
  const stops: [number, number, number][] = [base, [247, 196, 84], [214, 66, 46]]
  const v = Math.min(1, Math.max(0, t)) * 2
  const i = Math.min(1, Math.floor(v))
  const f = v - i
  const a = stops[i]!
  const b = stops[i + 1]!
  const c = (k: number) => Math.round(a[k]! + (b[k]! - a[k]!) * f)
  return `rgb(${c(0)},${c(1)},${c(2)})`
}

function text(
  x: number,
  y: number,
  value: string,
  room: number,
  size: number,
  fill: string,
  weight: number,
) {
  const fit = Math.floor(room / (size * 0.6))
  if (fit < 3) return ''
  const label = value.length > fit ? value.slice(0, fit - 1) + '…' : value
  return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(label)}</text>`
}

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}
