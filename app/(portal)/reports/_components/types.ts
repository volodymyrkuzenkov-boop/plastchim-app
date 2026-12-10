// Спільні типи звіту: однакові для тестового куба і справжнього OLAP (SSAS).

export interface DimField {
  /** Ключ поля (для SSAS — унікальне ім'я рівня атрибута). */
  key: string
  title: string
  /** Папка в списку полів (для SSAS — вимір). */
  folder: string
  /** Підпапка (display folder у SSAS). */
  subfolder?: string
}

export interface MeasureField {
  key: string
  title: string
  /** Група показників (measure group у SSAS). */
  group: string
  folder?: string
  /** Рядок формату (як у SSAS: "#,#0.00", "#,#0.0%"…). */
  format?: string | null
}

/** Обов'язковий фільтр куба (задається на бекенді, напр. Компанія = 2200). */
export interface FixedFilter {
  title: string
  caption: string
}

export interface CubeMeta {
  title: string
  subtitle: string
  dimensions: DimField[]
  measures: MeasureField[]
  fixed: FixedFilter[]
}

export interface Layout {
  filters: string[]
  cols: string[]
  rows: string[]
  values: string[]
}

export const emptyLayout: Layout = { filters: [], cols: [], rows: [], values: [] }

export type LabelOp = "contains" | "notContains" | "begins" | "equals"
export type ValueOp = "gt" | "ge" | "lt" | "le" | "eq"

export interface FieldFilter {
  /** Вибрані елементи (ключі); undefined — усі. Застосовується джерелом даних (для SSAS — на сервері). */
  include?: string[]
  /** Фільтр підписів — у браузері, ховає рядки/стовпці. */
  label?: { op: LabelOp; text: string }
  /** Фільтр значень — у браузері, за підсумком рядка. */
  value?: { measure: string; op: ValueOp; amount: number }
  sort?: "asc" | "desc"
}

export type Filters = Record<string, FieldFilter | undefined>

/**
 * Результат запиту: кожен рядок — комбінація елементів (null = «усі», тобто підсумок) і значення показників.
 * Підсумки рахує джерело (SSAS сам, тестовий куб — у браузері), тож неадитивні показники (ціни, %) коректні.
 */
export interface Cells {
  dims: string[]
  measures: string[]
  rows: { k: (string | null)[]; v: (number | null)[] }[]
  captions: Record<string, string>
  truncated?: boolean
  mdx?: string
}

export interface MemberItem {
  key: string
  caption: string
}

export interface MembersResult {
  members: MemberItem[]
  truncated: boolean
}

/** Підключений куб SSAS. */
export interface Source {
  server: string
  catalog: string
  cube: string
}

export const sourceKey = (s: Source | null) => (s ? `olap|${s.server}|${s.catalog}|${s.cube}` : "none")

/** Що показує аркуш звіту. */
export type SheetKind = "pivot" | "chart"

export type ChartType =
  | "bar"
  | "barHorizontal"
  | "barStacked"
  | "bar100"
  | "line"
  | "area"
  | "areaStacked"
  | "combo"
  | "pie"
  | "donut"
  | "waterfall"
  | "funnel"
  | "scatter"
  | "heatmap"
  | "treemap"
  | "sunburst"
  | "radar"
  | "sankey"
  | "gauge"
  | "kpi"

/** Налаштування діаграми (зберігається в аркуші, спільне для всіх). */
export interface ChartConfig {
  type: ChartType
  /** Показувати легенду (за замовчуванням — так). */
  legend?: boolean
  /** Підписи значень на діаграмі. */
  labels?: boolean
  /** Ціль для спідометра (якщо не задано — округлений максимум). */
  target?: number
}
