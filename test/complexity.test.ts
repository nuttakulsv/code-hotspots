import { describe, expect, it } from 'vitest'
import { isBinary, measure } from '../src/complexity.js'

describe('measure', () => {
  it('counts logical indentation with a 2-space unit', () => {
    expect(measure('a\n  b\n    c\n\n  d\n')).toEqual({ loc: 4, complexity: 4, maxIndent: 2 })
  })

  it('detects 4-space files', () => {
    expect(measure('a\n    b\n        c\n    d\n')).toEqual({ loc: 4, complexity: 4, maxIndent: 2 })
  })

  it('counts each tab as one level', () => {
    expect(measure('a\n\tb\n\t\tc\n')).toEqual({ loc: 3, complexity: 3, maxIndent: 2 })
  })

  it('is not thrown off by block comment alignment', () => {
    const src = [
      '/**',
      ' * doc',
      ' */',
      'function f() {',
      '    if (x) {',
      '        y()',
      '    }',
      '}',
    ].join('\n')
    expect(measure(src).complexity).toBe(4)
  })

  it('handles CRLF and empty input', () => {
    expect(measure('a\r\n  b\r\n')).toEqual({ loc: 2, complexity: 1, maxIndent: 1 })
    expect(measure('')).toEqual({ loc: 0, complexity: 0, maxIndent: 0 })
  })
})

describe('isBinary', () => {
  it('looks for a NUL byte', () => {
    expect(isBinary(Buffer.from('plain text'))).toBe(false)
    expect(isBinary(Buffer.from([0x89, 0x50, 0x00, 0x47]))).toBe(true)
  })
})
