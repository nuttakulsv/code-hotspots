export interface TreeNode {
  /** Display name; collapsed single-child directories read like "src/main/java" */
  n: string
  /** Path from the analyzed root, directories end with "/" */
  p: string
  /** Size, the sum of LOC below this node */
  v: number
  /** Index into Report.files for leaves */
  f?: number
  c?: TreeNode[]
}

export interface Box {
  x: number
  y: number
  w: number
  h: number
  depth: number
  node: TreeNode
  /** Room for a directory label at the top of the box */
  label: boolean
}

export function buildTree(files: { path: string; loc: number }[]): TreeNode {
  const root: TreeNode = { n: '', p: '', v: 0, c: [] }
  files.forEach((file, index) => {
    if (file.loc <= 0) return
    const parts = file.path.split('/')
    let node = root
    for (let i = 0; i < parts.length - 1; i++) {
      const p = parts.slice(0, i + 1).join('/') + '/'
      let child = node.c!.find((c) => c.p === p)
      if (!child) {
        child = { n: parts[i]!, p, v: 0, c: [] }
        node.c!.push(child)
      }
      node = child
    }
    node.c!.push({ n: parts.at(-1)!, p: file.path, v: file.loc, f: index })
  })
  const total = (node: TreeNode): number =>
    (node.v = node.c ? node.c.reduce((n, c) => n + total(c), 0) : node.v)
  total(root)
  const collapse = (node: TreeNode): TreeNode => {
    if (!node.c) return node
    node.c = node.c.map(collapse)
    const only = node.c[0]
    if (node !== root && node.c.length === 1 && only?.c) {
      return { ...only, n: `${node.n}/${only.n}` }
    }
    return node
  }
  return collapse(root)
}

// layoutTree and squarify are also embedded in the HTML report via Function#toString, so they
// must stay self-contained: no imports, no references to anything outside their own bodies.

export function layoutTree(root: TreeNode, width: number, height: number): Box[] {
  const PAD = 3
  const HEAD = 18
  const out: Box[] = []
  const visit = (node: TreeNode, x: number, y: number, w: number, h: number, depth: number) => {
    const isDir = !!node.c
    const label = isDir && depth > 0 && w > 50 && h > HEAD * 2
    out.push({ x, y, w, h, depth, node, label })
    if (!node.c || !node.c.length) return
    let ix = x
    let iy = y
    let iw = w
    let ih = h
    if (depth > 0) {
      const head = label ? HEAD : 0
      ix += PAD
      iy += PAD + head
      iw -= PAD * 2
      ih -= PAD * 2 + head
      if (iw < 1 || ih < 1) return
    }
    const kids = node.c.filter((k) => k.v > 0).sort((a, b) => b.v - a.v)
    const rects = squarify(
      kids.map((k) => k.v),
      ix,
      iy,
      iw,
      ih,
    )
    kids.forEach((k, i) => {
      const r = rects[i]!
      visit(k, r[0], r[1], r[2], r[3], depth + 1)
    })
  }
  visit(root, 0, 0, width, height, 0)
  return out
}

/** Squarified treemap (Bruls, Huizing, van Wijk). Values must be sorted descending. */
export function squarify(
  values: number[],
  x: number,
  y: number,
  w: number,
  h: number,
): [number, number, number, number][] {
  const out: [number, number, number, number][] = []
  const total = values.reduce((a, b) => a + b, 0)
  if (total <= 0 || w <= 0 || h <= 0) return values.map(() => [x, y, 0, 0])
  const scale = (w * h) / total
  const worst = (row: number[], side: number) => {
    let s = 0
    let max = 0
    let min = Infinity
    for (const a of row) {
      s += a
      if (a > max) max = a
      if (a < min) min = a
    }
    return Math.max((side * side * max) / (s * s), (s * s) / (side * side * min))
  }
  let i = 0
  while (i < values.length) {
    const side = Math.min(w, h)
    let row = [values[i]! * scale]
    let best = worst(row, side)
    let j = i + 1
    while (j < values.length) {
      const next = [...row, values[j]! * scale]
      const ratio = worst(next, side)
      if (ratio > best) break
      row = next
      best = ratio
      j++
    }
    const area = row.reduce((a, b) => a + b, 0)
    if (w >= h) {
      const cw = area / h
      let cy = y
      for (const a of row) {
        out.push([x, cy, cw, a / cw])
        cy += a / cw
      }
      x += cw
      w -= cw
    } else {
      const rh = area / w
      let cx = x
      for (const a of row) {
        out.push([cx, y, a / rh, rh])
        cx += a / rh
      }
      y += rh
      h -= rh
    }
    i = j
  }
  return out
}
