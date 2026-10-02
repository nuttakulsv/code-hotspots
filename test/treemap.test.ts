import { describe, expect, it } from 'vitest'
import { parseLog } from '../src/git.js'
import { buildTree, layoutTree, squarify } from '../src/treemap.js'

describe('squarify', () => {
  it('fills the rectangle exactly and keeps areas proportional', () => {
    const values = [50, 25, 12, 8, 3, 2]
    const rects = squarify(values, 10, 20, 300, 200)
    const total = values.reduce((a, b) => a + b, 0)
    rects.forEach(([x, y, w, h], i) => {
      expect(w * h).toBeCloseTo((values[i]! / total) * 300 * 200, 6)
      expect(x).toBeGreaterThanOrEqual(10 - 1e-9)
      expect(y).toBeGreaterThanOrEqual(20 - 1e-9)
      expect(x + w).toBeLessThanOrEqual(310 + 1e-9)
      expect(y + h).toBeLessThanOrEqual(220 + 1e-9)
    })
  })

  it('keeps boxes reasonably square', () => {
    const rects = squarify([30, 30, 20, 10, 10], 0, 0, 400, 300)
    for (const [, , w, h] of rects) expect(Math.max(w / h, h / w)).toBeLessThan(3)
  })
})

describe('buildTree', () => {
  it('nests by directory, sums sizes and collapses single-child chains', () => {
    const tree = buildTree([
      { path: 'src/main/java/App.java', loc: 30 },
      { path: 'src/main/java/util/Strings.java', loc: 10 },
      { path: 'README', loc: 0 },
      { path: 'build.gradle', loc: 5 },
    ])
    expect(tree.v).toBe(45)
    const names = tree.c!.map((c) => c.n).sort()
    expect(names).toEqual(['build.gradle', 'src/main/java'])
    const java = tree.c!.find((c) => c.n === 'src/main/java')!
    expect(java.p).toBe('src/main/java/')
    expect(java.c!.map((c) => [c.n, c.v])).toEqual([
      ['App.java', 30],
      ['util', 10],
    ])
    expect(java.c![0]!.f).toBe(0)
  })
})

describe('layoutTree', () => {
  it('places every file inside its directory box', () => {
    const tree = buildTree([
      { path: 'a/x.ts', loc: 40 },
      { path: 'a/y.ts', loc: 20 },
      { path: 'b/z.ts', loc: 40 },
    ])
    const boxes = layoutTree(tree, 600, 400)
    const dirA = boxes.find((b) => b.node.p === 'a/')!
    for (const leaf of boxes.filter((b) => b.node.p.startsWith('a/') && !b.node.c)) {
      expect(leaf.x).toBeGreaterThanOrEqual(dirA.x)
      expect(leaf.y).toBeGreaterThanOrEqual(dirA.y)
      expect(leaf.x + leaf.w).toBeLessThanOrEqual(dirA.x + dirA.w + 1e-9)
      expect(leaf.y + leaf.h).toBeLessThanOrEqual(dirA.y + dirA.h + 1e-9)
    }
    expect(boxes.filter((b) => !b.node.c)).toHaveLength(3)
  })
})

describe('parseLog', () => {
  it('reads numstat with renames, binary files and odd names', () => {
    const raw =
      '\x1eaaa\x1fAnn\x1fann@x.test\x1f1700000000\0\n' +
      '3\t1\tsrc/ไฟล์ ใหม่.ts\0-\t-\tlogo.png\0' +
      '0\t0\t\0old/name.ts\0new/name.ts\0' +
      '\x1ebbb\x1fBen\x1fben@x.test\x1f1600000000\0'
    expect(parseLog(raw)).toEqual([
      {
        hash: 'aaa',
        author: 'Ann',
        email: 'ann@x.test',
        time: 1700000000,
        changes: [
          { path: 'src/ไฟล์ ใหม่.ts', added: 3, deleted: 1 },
          { path: 'logo.png', added: 0, deleted: 0 },
          { path: 'new/name.ts', from: 'old/name.ts', added: 0, deleted: 0 },
        ],
      },
      { hash: 'bbb', author: 'Ben', email: 'ben@x.test', time: 1600000000, changes: [] },
    ])
  })
})
