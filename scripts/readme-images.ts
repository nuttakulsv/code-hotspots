// Renders the README images: npm run images -- <repo-path> <name> [--all]
import { writeFileSync } from 'node:fs'
import { Resvg } from '@resvg/resvg-js'
import { analyze } from '../src/analyze.js'
import { renderSvg } from '../src/svg.js'

const [repo, name, flag] = process.argv.slice(2)
if (!repo || !name) {
  console.error('usage: npm run images -- <repo-path> <name> [--all]')
  process.exit(2)
}
const report = await analyze(repo, { since: flag === '--all' ? undefined : '12 months ago' })
const svg = renderSvg(report)
const png = new Resvg(svg, { fitTo: { mode: 'width', value: 2400 } }).render().asPng()
writeFileSync(`docs/${name}.png`, png)
console.log(`docs/${name}.png ${(png.length / 1024).toFixed(0)} KB`)
