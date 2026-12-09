"use client"

import { Fragment, useMemo, useState, type ReactNode } from "react"
import { cn } from "cn"
import { MinusSquare, PlusSquare } from "lucide-react"

import { formatDim, measureByKey, type DimKey, type Fact } from "./cube-data"
import { FilterEditor, HeaderFilterButton } from "./filter-editor"
import {
  aggregate,
  buildColCombos,
  buildRowTree,
  comboKey,
  distinctValues,
  formatValue,
  isFilterActive,
  splitByCols,
  type FieldFilter,
  type Filters,
  type Layout,
  type RowNode,
} from "./pivot"

/** Фільтр-кнопка для групи полів (рядки або стовпці) з вибором поля, як «Виділити поле» в Excel. */
function AxisFilter({
  fields,
  label,
  allFacts,
  filters,
  onFilterChange,
}: {
  fields: DimKey[]
  label: string
  allFacts: Fact[]
  filters: Filters
  onFilterChange: (field: DimKey, filter: FieldFilter) => void
}) {
  const [field, setField] = useState<DimKey>(fields[0])
  const current = fields.includes(field) ? field : fields[0]
  const values = useMemo(() => distinctValues(allFacts, current), [allFacts, current])
  return (
    <HeaderFilterButton label={label} active={fields.some((f) => isFilterActive(filters[f]))}>
      {(close) => (
        <FilterEditor
          key={current}
          field={current}
          fieldChoices={fields}
          onFieldChange={setField}
          filter={filters[current] ?? {}}
          values={values}
          onApply={(f) => {
            onFilterChange(current, f)
            close()
          }}
          onCancel={close}
        />
      )}
    </HeaderFilterButton>
  )
}

export function PivotTable({
  layout,
  facts,
  allFacts,
  filters,
  onFilterChange,
  collapsed,
  onToggle,
}: {
  layout: Layout
  /** Факти після фільтрів. */
  facts: Fact[]
  /** Усі факти — для списків значень у фільтрах. */
  allFacts: Fact[]
  filters: Filters
  onFilterChange: (field: DimKey, filter: FieldFilter) => void
  collapsed: Set<string>
  onToggle: (id: string) => void
}) {
  const { rows, cols, values } = layout

  const tree = useMemo(() => buildRowTree(facts, rows, filters), [facts, rows, filters])
  const combos = useMemo(() => buildColCombos(facts, cols, filters), [facts, cols, filters])

  if (rows.length === 0 && cols.length === 0 && values.length === 0) {
    return (
      <div className="text-muted-foreground flex h-64 items-center justify-center rounded-md border border-dashed text-sm">
        Щоб побудувати звіт, виберіть поля на панелі «Поля зведеної таблиці»
      </div>
    )
  }

  const m = Math.max(values.length, 1)
  const withTotalCol = cols.length > 0 && values.length > 0
  const leafCount = combos.length * m + (withTotalCol ? values.length : 0)
  const measureRow = values.length > 1 || (cols.length === 0 && values.length > 0)
  const headerRows: ReactNode[][] = []

  const th = "border-border/70 bg-muted/70 border px-2 py-1 text-left font-semibold whitespace-nowrap"

  if (cols.length > 0) {
    headerRows.push([
      <th key="cols-label" colSpan={leafCount} className={th}>
        <span className="inline-flex items-center gap-2">
          Позначки стовпців
          <AxisFilter fields={cols} label="Позначки стовпців" allFacts={allFacts} filters={filters} onFilterChange={onFilterChange} />
        </span>
      </th>,
    ])
    cols.forEach((field, level) => {
      const cells: ReactNode[] = []
      let i = 0
      while (i < combos.length) {
        const prefix = comboKey(combos[i].slice(0, level + 1))
        let j = i + 1
        while (j < combos.length && comboKey(combos[j].slice(0, level + 1)) === prefix) j++
        cells.push(
          <th key={`${level}-${i}`} colSpan={(j - i) * m} className={cn(th, level < cols.length - 1 && "text-center")}>
            {formatDim(field, combos[i][level])}
          </th>
        )
        i = j
      }
      if (level === 0 && withTotalCol) {
        cells.push(
          <th key="total" rowSpan={cols.length} colSpan={values.length} className={th}>
            Загальний підсумок
          </th>
        )
      }
      headerRows.push(cells)
    })
  }

  if (measureRow) {
    const cells: ReactNode[] = []
    combos.forEach((combo, ci) =>
      values.forEach((v) =>
        cells.push(
          <th key={`${ci}-${v}`} className={cn(th, "text-right")}>
            {measureByKey[v].title}
          </th>
        )
      )
    )
    if (withTotalCol) {
      values.forEach((v) =>
        cells.push(
          <th key={`t-${v}`} className={cn(th, "text-right")}>
            Σ {measureByKey[v].title}
          </th>
        )
      )
    }
    headerRows.push(cells)
  }

  if (headerRows.length === 0) headerRows.push([])

  // Кут таблиці — «Позначки рядків» з фільтром, на всю висоту заголовка.
  headerRows[0].unshift(
    <th
      key="corner"
      rowSpan={headerRows.length}
      className={cn(th, "bg-muted sticky left-0 z-20 min-w-56 align-bottom")}
    >
      <span className="inline-flex items-center gap-2">
        {rows.length > 0 ? "Позначки рядків" : values.length === 1 && cols.length > 0 ? measureByKey[values[0]].title : ""}
        {rows.length > 0 && (
          <AxisFilter fields={rows} label="Позначки рядків" allFacts={allFacts} filters={filters} onFilterChange={onFilterChange} />
        )}
      </span>
    </th>
  )

  const cellsFor = (list: Fact[], key: string, bold: boolean) => {
    const byCol = splitByCols(list, cols)
    const td = cn("border-border/50 border px-2 py-0.5 text-right tabular-nums whitespace-nowrap", bold && "font-semibold")
    const out: ReactNode[] = []
    if (values.length === 0) {
      combos.forEach((_, ci) => out.push(<td key={`${key}-${ci}`} className={td} />))
      return out
    }
    combos.forEach((combo, ci) => {
      const part = byCol.get(comboKey(combo)) ?? []
      values.forEach((v) => {
        const val = aggregate(part, v)
        out.push(
          <td key={`${key}-${ci}-${v}`} className={cn(td, val !== null && val < 0 && "text-destructive")}>
            {formatValue(val, v)}
          </td>
        )
      })
    })
    if (withTotalCol) {
      values.forEach((v) => {
        const val = aggregate(list, v)
        out.push(
          <td key={`${key}-t-${v}`} className={cn(td, "bg-muted/30 font-semibold", val !== null && val < 0 && "text-destructive")}>
            {formatValue(val, v)}
          </td>
        )
      })
    }
    return out
  }

  const renderNode = (node: RowNode): ReactNode => {
    const hasChildren = node.children.length > 0
    const isCollapsed = collapsed.has(node.id)
    return (
      <Fragment key={node.id}>
        <tr className="hover:bg-accent/40">
          <td
            className={cn(
              "border-border/50 bg-background sticky left-0 z-[1] border px-2 py-0.5 whitespace-nowrap",
              hasChildren && "font-semibold"
            )}
          >
            <span className="flex items-center gap-1" style={{ paddingLeft: node.depth * 16 }}>
              {hasChildren ? (
                <button
                  type="button"
                  onClick={() => onToggle(node.id)}
                  className="text-muted-foreground hover:text-foreground"
                  aria-label={isCollapsed ? "Розгорнути" : "Згорнути"}
                >
                  {isCollapsed ? <PlusSquare className="size-3.5" /> : <MinusSquare className="size-3.5" />}
                </button>
              ) : (
                rows.length > 1 && <span className="inline-block size-3.5" />
              )}
              {formatDim(node.field, node.value)}
            </span>
          </td>
          {cellsFor(node.facts, node.id, hasChildren)}
        </tr>
        {hasChildren && !isCollapsed && node.children.map(renderNode)}
      </Fragment>
    )
  }

  return (
    <div className="min-h-0 flex-1 overflow-auto rounded-md border">
      <table className="w-max min-w-full border-collapse text-xs">
        <thead className="sticky top-0 z-10">
          {headerRows.map((cells, i) => (
            <tr key={i}>{cells}</tr>
          ))}
        </thead>
        <tbody>
          {tree.map(renderNode)}
          <tr className="bg-muted/70 font-semibold">
            <td className="border-border/70 bg-muted sticky left-0 z-[1] border px-2 py-1">Загальний підсумок</td>
            {cellsFor(facts, "grand", true)}
          </tr>
        </tbody>
      </table>
    </div>
  )
}
