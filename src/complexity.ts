export interface Measure {
  /** Non-blank lines */
  loc: number
  /** Sum of logical indentation levels over all non-blank lines */
  complexity: number
  maxIndent: number
}

/**
 * Indentation-based complexity, as described in "Your Code as a Crime Scene".
 * Works for any language because nesting shows up as whitespace.
 */
export function measure(text: string): Measure {
  const lines = text.split(/\r?\n/)
  const unit = indentUnit(lines)
  let loc = 0
  let complexity = 0
  let maxIndent = 0
  for (const line of lines) {
    if (!line.trim()) continue
    loc++
    let tabs = 0
    let spaces = 0
    for (const c of line) {
      if (c === '\t') tabs++
      else if (c === ' ') spaces++
      else break
    }
    const indent = tabs + Math.floor(spaces / unit)
    complexity += indent
    if (indent > maxIndent) maxIndent = indent
  }
  return { loc, complexity, maxIndent }
}

function indentUnit(lines: string[]): number {
  const counts: number[] = []
  for (const line of lines) {
    const m = /^( +)\S/.exec(line)
    // One-space indents are alignment (" * " inside block comments), not nesting.
    if (m && m[1]!.length > 1) counts.push(m[1]!.length)
  }
  if (!counts.length) return 4
  // 4 when most indented lines are a multiple of 4, so a few odd alignments don't make it 2.
  for (const unit of [4, 2]) {
    if (counts.filter((n) => n % unit === 0).length >= counts.length * 0.8) return unit
  }
  return 2
}

/** Same heuristic git uses: a NUL byte in the first 8000 bytes means binary. */
export function isBinary(buf: Uint8Array): boolean {
  return buf.subarray(0, 8000).includes(0)
}
