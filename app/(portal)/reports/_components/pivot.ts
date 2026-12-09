import {
  formatDim,
  measureByKey,
  type DimKey,
  type Fact,
  type MeasureKey,
} from "./cube-data"

export interface Layout {
  filters: DimKey[]
  cols: DimKey[]
  rows: DimKey[]
  values: MeasureKey[]
}

export type LabelOp = "contains" | "notContains" | "begins" | "equals"
export type ValueOp = "gt" | "ge" | "lt" | "le" | "eq"

export interface FieldFilter {
  /** Вибрані значення; undefined — усі. */
  include?: string[]
  label?: { op: LabelOp; text: string }
  value?: { measure: MeasureKey; op: ValueOp; amount: number }
  sort?: "asc" | "desc"
}

export type Filters = Partial<Record<DimKey, FieldFilter>>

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

function labelMatches(key: DimKey, raw: string, label: NonNullable<FieldFilter["label"]>) {
  const text = formatDim(key, raw).toLowerCase()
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

/** Відбір фактів за списками значень і фільтрами підписів (діють на будь-яке поле, навіть не в макеті). */
export function filterFacts(all: Fact[], filters: Filters): Fact[] {
  const active = (Object.entries(filters) as [DimKey, FieldFilter][]).filter(
    ([, f]) => f.include || f.label
  )
  if (active.length === 0) return all
  const sets = active.map(([k, f]) => [k, f.include ? new Set(f.include) : null, f.label] as const)
  return all.filter((fact) =>
    sets.every(([k, set, label]) => (!set || set.has(fact[k])) && (!label || labelMatches(k, fact[k], label)))
  )
}

export function aggregate(list: Fact[], measure: MeasureKey): number | null {
  if (list.length === 0) return null
  let sum = 0
  for (const f of list) sum += f[measure]
  return measureByKey[measure].agg === "avg" ? sum / list.length : sum
}

export function formatValue(v: number | null, measure: MeasureKey) {
  if (v === null) return ""
  const digits = measureByKey[measure].digits
  return v.toLocaleString("uk-UA", { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

function groupBy(list: Fact[], key: DimKey) {
  const map = new Map<string, Fact[]>()
  for (const f of list) {
    const v = f[key]
    const bucket = map.get(v)
    if (bucket) bucket.push(f)
    else map.set(v, [f])
  }
  return map
}

/** Значення поля в потрібному порядку, з урахуванням фільтра значень (Excel: «Перші 10», «Більше ніж»…). */
function orderedGroups(list: Fact[], key: DimKey, filter?: FieldFilter) {
  let groups = [...groupBy(list, key).entries()]
  if (filter?.value) {
    const vf = filter.value
    groups = groups.filter(([, items]) => valueMatches(aggregate(items, vf.measure) ?? 0, vf))
  }
  const dir = filter?.sort === "desc" ? -1 : 1
  groups.sort(([a], [b]) => dir * a.localeCompare(b, "uk", { numeric: true }))
  return groups
}

export interface RowNode {
  id: string
  field: DimKey
  value: string
  depth: number
  facts: Fact[]
  children: RowNode[]
}

export function buildRowTree(list: Fact[], rows: DimKey[], filters: Filters, depth = 0, parentId = ""): RowNode[] {
  if (depth >= rows.length) return []
  const field = rows[depth]
  return orderedGroups(list, field, filters[field]).map(([value, items]) => {
    const id = `${parentId}/${value}`
    return {
      id,
      field,
      value,
      depth,
      facts: items,
      children: buildRowTree(items, rows, filters, depth + 1, id),
    }
  })
}

/** Усі комбінації значень полів стовпців (листя заголовка), у порядку відображення. */
export function buildColCombos(list: Fact[], cols: DimKey[], filters: Filters, depth = 0): string[][] {
  if (depth >= cols.length) return [[]]
  const field = cols[depth]
  return orderedGroups(list, field, filters[field]).flatMap(([value, items]) =>
    buildColCombos(items, cols, filters, depth + 1).map((rest) => [value, ...rest])
  )
}

export const comboKey = (combo: string[]) => combo.join("\u0001")

/** Розкладає факти вузла по стовпцях один раз, щоб клітинки рахувались швидко. */
export function splitByCols(list: Fact[], cols: DimKey[]) {
  const map = new Map<string, Fact[]>()
  for (const f of list) {
    const k = comboKey(cols.map((c) => f[c]))
    const bucket = map.get(k)
    if (bucket) bucket.push(f)
    else map.set(k, [f])
  }
  return map
}

/** Унікальні значення поля (для списку в фільтрі). */
export function distinctValues(list: Fact[], key: DimKey) {
  return [...new Set(list.map((f) => f[key]))].sort((a, b) => a.localeCompare(b, "uk", { numeric: true }))
}
