import type { Cells, FieldFilter, Filters, LabelOp, Layout, MeasureField, ValueOp } from "./types"

export const labelOps: Record<LabelOp, string> = {
  contains: "Містить",
  notContains: "Не містить",
  begins: "Починається з",
  equals: "Дорівнює",
}

export const valueOps: Record<ValueOp, string> = {
  gt: "Більше ніж",
  ge: "Більше або дорівнює",
  lt: "Менше ніж",
  le: "Менше або дорівнює",
  eq: "Дорівнює",
}

export function isFilterActive(f?: FieldFilter) {
  return !!f && (!!f.include || !!f.label || !!f.value)
}

function labelMatches(caption: string, label: NonNullable<FieldFilter["label"]>) {
  const text = caption.toLowerCase()
  const needle = label.text.toLowerCase()
  switch (label.op) {
    case "contains": return text.includes(needle)
    case "notContains": return !text.includes(needle)
    case "begins": return text.startsWith(needle)
    case "equals": return text === needle
  }
}

function valueMatches(v: number, f: NonNullable<FieldFilter["value"]>) {
  switch (f.op) {
    case "gt": return v > f.amount
    case "ge": return v >= f.amount
    case "lt": return v < f.amount
    case "le": return v <= f.amount
    case "eq": return Math.abs(v - f.amount) < 0.005
  }
}

/** Форматування за рядком формату SSAS ("#,#0.00", "#,#0.0%"…). */
export function formatValue(v: number | null | undefined, measure?: MeasureField) {
  if (v === null || v === undefined) return ""
  const fmt = measure?.format ?? ""
  const percent = fmt.includes("%")
  const dot = fmt.indexOf(".")
  const digits = dot >= 0 ? (fmt.slice(dot + 1).match(/0/g)?.length ?? 0) : fmt ? 0 : 2
  const n = percent ? v * 100 : v
  return n.toLocaleString("uk-UA", { minimumFractionDigits: fmt ? digits : 0, maximumFractionDigits: digits }) + (percent ? "%" : "")
}

const NULL = "\u0000"
const keyOf = (k: (string | null)[]) => k.map((x) => x ?? NULL).join("\u0001")

export interface RowNode {
  id: string
  field: string
  value: string
  depth: number
  path: string[]
  children: RowNode[]
}

/**
 * Індекс над результатом запиту: дерево рядків, листові комбінації стовпців і швидкий пошук значення.
 * Сортування, фільтри підписів і значень — тут (у браузері); вибір елементів (include) уже зробило джерело.
 */
export class PivotModel {
  readonly rows: string[]
  readonly cols: string[]
  readonly measures: string[]
  readonly tree: RowNode[]
  readonly combos: string[][]
  private readonly index = new Map<string, (number | null)[]>()

  constructor(cells: Cells, layout: Layout, filters: Filters, private captionOf: (key: string) => string) {
    this.rows = layout.rows.filter((r) => cells.dims.includes(r))
    this.cols = layout.cols.filter((c) => cells.dims.includes(c) && !this.rows.includes(c))
    this.measures = cells.measures
    const R = this.rows.length
    const dimPos = [...this.rows, ...this.cols].map((d) => cells.dims.indexOf(d))

    const roots: RowNode[] = []
    const nodes = new Map<string, RowNode>()
    const comboMap = new Map<string, string[]>()

    for (const row of cells.rows) {
      const k = dimPos.map((p) => row.k[p] ?? null)
      this.index.set(keyOf(k), row.v)
      const rowPart = k.slice(0, R)
      const colPart = k.slice(R)
      const depth = rowPart.findIndex((x) => x === null)
      const d = depth === -1 ? R : depth
      if (rowPart.slice(d).some((x) => x !== null)) continue
      const colAll = colPart.every((x) => x === null)
      const colLeaf = colPart.every((x) => x !== null)

      if (d === 0 && colLeaf && colPart.length > 0) {
        const ck = keyOf(colPart)
        if (!comboMap.has(ck)) comboMap.set(ck, colPart as string[])
      }
      if (colAll && d > 0) {
        // Гарантуємо батьків (на випадок, якщо проміжного підсумку немає в даних).
        let parentList = roots
        let id = ""
        for (let i = 0; i < d; i++) {
          id += "\u0002" + rowPart[i]
          let node = nodes.get(id)
          if (!node) {
            node = { id, field: this.rows[i], value: rowPart[i]!, depth: i, path: rowPart.slice(0, i + 1) as string[], children: [] }
            nodes.set(id, node)
            parentList.push(node)
          }
          parentList = node.children
        }
      }
    }

    this.tree = this.applyRowFilters(roots, filters)
    this.combos = this.applyColFilters([...comboMap.values()], filters)
  }

  caption(key: string) {
    return this.captionOf(key)
  }

  /** Значення клітинки: path — елементи рядків від кореня (може бути коротшим = підсумок), combo — стовпці або null (загальний). */
  value(path: string[], combo: string[] | null, measureIndex: number) {
    const k = [
      ...this.rows.map((_, i) => path[i] ?? null),
      ...this.cols.map((_, i) => (combo ? combo[i] : null)),
    ]
    return this.index.get(keyOf(k))?.[measureIndex] ?? null
  }

  private applyRowFilters(list: RowNode[], filters: Filters): RowNode[] {
    if (list.length === 0) return list
    const f = filters[list[0].field]
    let out = list
    if (f?.include) {
      const set = new Set(f.include)
      out = out.filter((n) => set.has(n.value))
    }
    if (f?.label) out = out.filter((n) => labelMatches(this.captionOf(n.value), f.label!))
    if (f?.value) {
      const vf = f.value
      const mi = this.measures.indexOf(vf.measure)
      if (mi >= 0) out = out.filter((n) => valueMatches(this.value(n.path, null, mi) ?? 0, vf))
    }
    if (f?.sort) {
      const dir = f.sort === "desc" ? -1 : 1
      out = [...out].sort((a, b) => dir * this.captionOf(a.value).localeCompare(this.captionOf(b.value), "uk", { numeric: true }))
    }
    return out.map((n) => ({ ...n, children: this.applyRowFilters(n.children, filters) }))
  }

  private applyColFilters(combos: string[][], filters: Filters): string[][] {
    let out = combos
    this.cols.forEach((field, i) => {
      const f = filters[field]
      if (f?.include) {
        const set = new Set(f.include)
        out = out.filter((c) => set.has(c[i]))
      }
      if (f?.label) out = out.filter((c) => labelMatches(this.captionOf(c[i]), f.label!))
    })
    // Сортування по рівнях зліва направо, щоб групи заголовка лишались суцільними.
    // Рівні без явного сортування — у порядку джерела (як прийшли з SSAS).
    const rank = this.cols.map((_, i) => {
      const m = new Map<string, number>()
      for (const c of out) if (!m.has(c[i])) m.set(c[i], m.size)
      return m
    })
    return [...out].sort((a, b) => {
      for (let i = 0; i < this.cols.length; i++) {
        if (a[i] === b[i]) continue
        const f = filters[this.cols[i]]
        if (f?.sort) {
          const dir = f.sort === "desc" ? -1 : 1
          return dir * this.captionOf(a[i]).localeCompare(this.captionOf(b[i]), "uk", { numeric: true })
        }
        return rank[i].get(a[i])! - rank[i].get(b[i])!
      }
      return 0
    })
  }
}

export function collectParents(nodes: RowNode[], out: string[] = []) {
  for (const n of nodes) {
    if (n.children.length) {
      out.push(n.id)
      collectParents(n.children, out)
    }
  }
  return out
}
