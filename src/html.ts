import type { Report } from './analyze.js'
import { esc, heat } from './svg.js'
import { buildTree, layoutTree, squarify } from './treemap.js'

/** A single self-contained HTML file: no CDN, no network, works from file://. */
export function renderHtml(report: Report): string {
  const data = JSON.stringify({ report, tree: buildTree(report.files) }).replace(/</g, '\\u003c')
  const { repo, period, totals } = report
  const range =
    period.first && period.last
      ? `${period.first.slice(0, 10)} to ${period.last.slice(0, 10)}`
      : 'no commits in range'
  const card = (label: string, value: string | number, note = '') =>
    `<div class="card"><span>${label}</span><b>${value}</b>${note ? `<small>${note}</small>` : ''}</div>`

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(repo.name)} · code-hotspots</title>
<style>${CSS}</style>
</head>
<body>
<header>
  <h1>${esc(repo.name)}</h1>
  <p>${esc(range)}${report.period.since ? ` · since ${esc(report.period.since)}` : ' · whole history'}${repo.head ? ` · ${esc(repo.head)}` : ''}</p>
  ${repo.shallow ? '<p class="warn">Shallow clone: history is incomplete, numbers are lower than they should be.</p>' : ''}
</header>
<section class="cards">
  ${card('Commits', totals.commits)}
  ${card('Authors', totals.authors, `${totals.activeAuthors} active`)}
  ${card('Files', totals.files)}
  ${card('Lines', totals.loc.toLocaleString('en-US'))}
  ${card('Bus factor', totals.busFactor, 'whole repository')}
</section>
<section class="panel">
  <div class="toolbar">
    <nav id="crumbs" aria-label="Directory"></nav>
    <label>Colour
      <select id="mode">
        <option value="score">Hotspot score</option>
        <option value="commits">Change frequency</option>
        <option value="complexity">Complexity</option>
        <option value="share">Main author share</option>
        <option value="owner">Owner inactive</option>
      </select>
    </label>
  </div>
  <div id="map"><svg id="svg" role="img" aria-label="Treemap of files"></svg><div id="tip" hidden></div></div>
  <p class="hint">Box size is lines of code. Click a directory frame to zoom in, a file to look it up in the table. <span id="legend"></span></p>
</section>
<section class="panel">
  <div class="toolbar">
    <div class="tabs" role="tablist">
      <button data-tab="hotspots" aria-selected="true">Hotspots</button>
      <button data-tab="coupling">Change coupling</button>
      <button data-tab="islands">Knowledge islands</button>
      <button data-tab="dirs">Directories</button>
      <button data-tab="authors">Authors</button>
    </div>
    <input id="filter" type="search" placeholder="Filter by path or author" aria-label="Filter">
  </div>
  <p class="hint" id="about"></p>
  <div class="scroll"><table id="table"></table></div>
</section>
<footer>code-hotspots ${esc(report.tool.version)} · coupling: at least ${report.settings.minShared} shared commits and ${Math.round(report.settings.minCoupling * 100)}% · knowledge island: ${Math.round(report.settings.islandShare * 100)}% by one author · inactive after ${report.settings.inactiveMonths} months</footer>
<script type="application/json" id="data">${data}</script>
<script>
${squarify.toString()}
${layoutTree.toString()}
${heat.toString()}
const layout = ${layoutTree.name}
const heatOf = ${heat.name}
${APP}
</script>
</body>
</html>
`
}

const CSS = `
:root{--bg:#f6f7f9;--fg:#1f2630;--muted:#5b6472;--panel:#fff;--line:#dfe3e8;--accent:#c2410c;--frame:#b9c0ca;--base:233,236,240}
@media (prefers-color-scheme:dark){:root{--bg:#14171c;--fg:#e6e9ee;--muted:#9aa3b0;--panel:#1c2027;--line:#2c323b;--accent:#fb923c;--frame:#4a525e;--base:44,49,58}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.5 Inter,-apple-system,"Segoe UI",Roboto,"Noto Sans Thai",sans-serif;padding:24px clamp(16px,4vw,48px)}
h1{margin:0;font-size:24px}
header p{margin:4px 0 0;color:var(--muted)}
.warn{color:var(--accent)}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin:20px 0}
.card{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:12px 14px;display:flex;flex-direction:column}
.card span{color:var(--muted);font-size:12px}.card b{font-size:22px}.card small{color:var(--muted)}
.panel{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:16px;margin-bottom:20px}
.toolbar{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;margin-bottom:12px}
select,input,button{font:inherit;color:inherit;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:6px 10px}
input{min-width:220px}
#crumbs button{border:0;background:none;padding:2px 4px;color:var(--accent);cursor:pointer}
#crumbs span{color:var(--muted)}
#map{position:relative}
#svg{display:block;width:100%}
#svg rect.f{stroke:var(--panel);stroke-width:.6;cursor:pointer}
#svg rect.d{fill:transparent;stroke:var(--frame);cursor:zoom-in}
#svg text{pointer-events:none}
#tip{position:absolute;pointer-events:none;background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:8px 10px;font-size:12px;box-shadow:0 6px 24px rgba(0,0,0,.18);max-width:360px;z-index:2}
#tip b{display:block;word-break:break-all;margin-bottom:4px}
.hint{color:var(--muted);font-size:12px;margin:8px 0 0}
.tabs{display:flex;flex-wrap:wrap;gap:6px}
.tabs button{cursor:pointer}
.tabs button[aria-selected=true]{background:var(--fg);color:var(--panel);border-color:var(--fg)}
.scroll{overflow-x:auto}
table{border-collapse:collapse;width:100%;font-size:13px}
th,td{padding:6px 8px;border-bottom:1px solid var(--line);text-align:left;white-space:nowrap}
td.path{white-space:normal;word-break:break-all;min-width:240px}
th{cursor:pointer;user-select:none;color:var(--muted);font-weight:600}
td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}
.bad{color:var(--accent);font-weight:600}
footer{color:var(--muted);font-size:12px}
`

const APP = String.raw`
const data = JSON.parse(document.getElementById('data').textContent)
const R = data.report
const files = R.files
const base = getComputedStyle(document.documentElement).getPropertyValue('--base').split(',').map(Number)
const $ = (id) => document.getElementById(id)
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
const pct = (n) => Math.round(n * 100) + '%'
const max = {}
for (const k of ['score', 'commits', 'complexity']) max[k] = files.reduce((m, f) => Math.max(m, f[k]), 0)
const stack = [data.tree]
let mode = 'score'
let boxes = []

function strength(f) {
  if (mode === 'share') return f.mainAuthor ? Math.max(0, (f.mainAuthorShare - 0.5) * 2) : 0
  if (mode === 'owner') return f.mainAuthor && !f.ownerActive ? 1 : 0
  return max[mode] ? Math.sqrt(f[mode] / max[mode]) : 0
}

function draw() {
  const W = Math.max(320, Math.round($('map').getBoundingClientRect().width))
  const H = Math.round(Math.min(Math.max(W * 0.56, 360), 780))
  boxes = layout(stack[stack.length - 1], W, H)
  let s = ''
  boxes.forEach((b, k) => {
    if (b.depth === 0) return
    const g = 'x="' + b.x.toFixed(1) + '" y="' + b.y.toFixed(1) + '" width="' + Math.max(0, b.w).toFixed(1) + '" height="' + Math.max(0, b.h).toFixed(1) + '"'
    if (b.node.c) {
      s += '<rect class="d" data-k="' + k + '" ' + g + ' stroke-width="' + (b.depth === 1 ? 1.2 : 0.6) + '"/>'
      if (b.label) s += label(b.x + 4, b.y + 13, b.node.n, b.w - 8, 11, 600, 'var(--fg)')
      return
    }
    const t = strength(files[b.node.f])
    s += '<rect class="f" data-k="' + k + '" ' + g + ' fill="' + heatOf(t, base) + '"/>'
    if (b.w > 46 && b.h > 16) s += label(b.x + 3, b.y + 12, b.node.n, b.w - 6, 10, 400, t > 0.72 ? '#fff' : '#1f2630')
  })
  const svg = $('svg')
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H)
  svg.setAttribute('height', H)
  svg.innerHTML = s
  $('crumbs').innerHTML = stack
    .map((n, i) => (i === stack.length - 1 ? '<span>' + esc(i ? n.n : R.repo.name) + '</span>' : '<button data-i="' + i + '">' + esc(i ? n.n : R.repo.name) + '</button>'))
    .join(' / ')
  const legends = { score: 'Colour: hotspot score, changes × complexity.', commits: 'Colour: number of commits.', complexity: 'Colour: indentation complexity.', share: 'Colour: share of changes by the main author, red means one person.', owner: 'Red: the main author has been inactive for ' + R.settings.inactiveMonths + '+ months.' }
  $('legend').textContent = legends[mode]
}

function label(x, y, text, room, size, weight, fill) {
  const fit = Math.floor(room / (size * 0.6))
  if (fit < 3) return ''
  const t = text.length > fit ? text.slice(0, fit - 1) + '…' : text
  return '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" font-size="' + size + '" font-weight="' + weight + '" fill="' + fill + '">' + esc(t) + '</text>'
}

$('svg').addEventListener('click', (e) => {
  const b = boxes[e.target.dataset.k]
  if (!b) return
  if (b.node.c) {
    stack.push(b.node)
    draw()
  } else {
    $('filter').value = b.node.p
    show('hotspots')
    $('table').scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }
})
$('crumbs').addEventListener('click', (e) => {
  if (e.target.dataset.i === undefined) return
  stack.length = Number(e.target.dataset.i) + 1
  draw()
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && stack.length > 1) {
    stack.pop()
    draw()
  }
})
$('svg').addEventListener('mousemove', (e) => {
  const b = boxes[e.target.dataset.k]
  const tip = $('tip')
  if (!b || b.node.c) return (tip.hidden = true)
  const f = files[b.node.f]
  tip.innerHTML = '<b>' + esc(f.path) + '</b>Score ' + f.score.toFixed(2) + ' · ' + f.commits + ' commits · ' + f.loc + ' lines · complexity ' + f.complexity +
    (f.mainAuthor ? '<br>Main author ' + esc(f.mainAuthor) + ' ' + pct(f.mainAuthorShare) + (f.ownerActive ? '' : ' (inactive)') + ' · ' + f.authors + ' authors' : '<br>No changes in this period') +
    (f.lastChanged ? '<br>Last changed ' + f.lastChanged.slice(0, 10) : '')
  tip.hidden = false
  const r = $('map').getBoundingClientRect()
  const x = e.clientX - r.left + 14
  const y = e.clientY - r.top + 14
  tip.style.left = Math.min(x, r.width - tip.offsetWidth - 4) + 'px'
  tip.style.top = (y + tip.offsetHeight > r.height ? y - tip.offsetHeight - 24 : y) + 'px'
})
$('svg').addEventListener('mouseleave', () => ($('tip').hidden = true))
$('mode').addEventListener('change', (e) => {
  mode = e.target.value
  draw()
})
addEventListener('resize', () => draw())

const num = (v) => (typeof v === 'number' ? v.toLocaleString('en-US') : v)
const TABS = {
  hotspots: {
    about: 'Files that change often and are complex. The score multiplies normalized commits by normalized complexity.',
    rows: () => files,
    cols: [['path', 'File'], ['score', 'Score', (v) => v.toFixed(2)], ['commits', 'Commits'], ['loc', 'Lines'], ['complexity', 'Complexity'], ['mainAuthor', 'Main author', (v, r) => (v ? esc(v) + ' ' + pct(r.mainAuthorShare) : '')], ['authors', 'Authors'], ['lastChanged', 'Last changed', (v) => (v ? v.slice(0, 10) : '')]],
  },
  coupling: {
    about: 'Pairs of files that are committed together. Degree is shared commits divided by the average commits of the two files.',
    rows: () => R.coupling,
    cols: [['a', 'File'], ['b', 'Changes with'], ['shared', 'Shared'], ['degree', 'Degree', (v) => pct(v)]],
  },
  islands: {
    about: 'Files where one person made most of the changes in this period. Bold red means that person is inactive.',
    rows: () => files.filter((f) => f.island && f.commits > 0).sort((a, b) => b.complexity - a.complexity),
    cols: [['path', 'File'], ['loc', 'Lines'], ['complexity', 'Complexity'], ['mainAuthor', 'Owner', (v, r) => (r.ownerActive ? esc(v) : '<span class="bad">' + esc(v) + '</span>')], ['mainAuthorShare', 'Share', (v) => pct(v)], ['commits', 'Commits']],
  },
  dirs: {
    about: 'Bus factor is the fewest authors who together made more than half of the changes in the directory.',
    rows: () => R.directories,
    cols: [['path', 'Directory'], ['busFactor', 'Bus factor', (v) => (v <= 1 ? '<span class="bad">' + v + '</span>' : v)], ['commits', 'Commits'], ['files', 'Files'], ['loc', 'Lines'], ['topAuthors', 'Top authors', (v) => v.map((a) => esc(a.name) + ' ' + pct(a.share)).join(', ')], ['inactiveShare', 'By inactive authors', (v) => pct(v)]],
  },
  authors: {
    about: 'Everyone who changed the analyzed files in this period.',
    rows: () => R.authors,
    cols: [['name', 'Author'], ['commits', 'Commits'], ['lines', 'Lines changed'], ['lastCommit', 'Last commit', (v) => v.slice(0, 10)], ['active', 'Active', (v) => (v ? 'yes' : '<span class="bad">no</span>')]],
  },
}
let tab = 'hotspots'
let sortKey = null
let sortDir = -1

function show(name) {
  tab = name
  sortKey = null
  for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', String(b.dataset.tab === name))
  renderTable()
}

function renderTable() {
  const def = TABS[tab]
  const q = $('filter').value.trim().toLowerCase()
  let rows = def.rows()
  if (q) rows = rows.filter((r) => JSON.stringify(r).toLowerCase().includes(q))
  if (sortKey) {
    rows = [...rows].sort((a, b) => {
      const x = a[sortKey]
      const y = b[sortKey]
      return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y))) * sortDir
    })
  }
  const LIMIT = 300
  const shown = rows.slice(0, LIMIT)
  $('about').textContent = def.about + (rows.length > LIMIT ? ' Showing ' + LIMIT + ' of ' + rows.length + ', filter to narrow it down.' : '')
  const isNum = (k) => shown.length && typeof shown[0][k] === 'number'
  $('table').innerHTML =
    '<thead><tr>' + def.cols.map(([k, h]) => '<th data-k="' + k + '" class="' + (isNum(k) ? 'n' : '') + '">' + h + (sortKey === k ? (sortDir < 0 ? ' ↓' : ' ↑') : '') + '</th>').join('') + '</tr></thead><tbody>' +
    shown.map((r) => '<tr>' + def.cols.map(([k, , fmt]) => {
      const v = r[k]
      const cls = k === 'path' || k === 'a' || k === 'b' ? 'path' : isNum(k) ? 'n' : ''
      return '<td class="' + cls + '">' + (fmt ? fmt(v, r) : esc(num(v ?? ''))) + '</td>'
    }).join('') + '</tr>').join('') + '</tbody>'
}

document.querySelector('.tabs').addEventListener('click', (e) => e.target.dataset.tab && show(e.target.dataset.tab))
$('table').addEventListener('click', (e) => {
  const k = e.target.closest('th')?.dataset.k
  if (!k) return
  sortDir = sortKey === k ? -sortDir : -1
  sortKey = k
  renderTable()
})
$('filter').addEventListener('input', renderTable)
draw()
renderTable()
`
