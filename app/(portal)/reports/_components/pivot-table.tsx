"use client"

import { Fragment, useState, type ReactNode } from "react"
import { cn } from "cn"
import { MinusSquare, PlusSquare } from "lucide-react"

import { FilterEditor, HeaderFilterButton, useMembers } from "./filter-editor"
import { formatValue, isFilterActive, type PivotModel, type RowNode } from "./pivot"
import type { CubeMeta, FieldFilter, Filters, MembersResult } from "./types"

interface FilterProps {
  meta: CubeMeta
  filters: Filters
  onFilterChange: (field: string, filter: FieldFilter) => void
  loadMembers: (field: string) => Promise<MembersResult>
}

function AxisFilterPanel({ fields, close, meta, filters, onFilterChange, loadMembers }: FilterProps & { fields: string[]; close: () => void }) {
  const [field, setField] = useState(fields[0])
  const members = useMembers(field, loadMembers)
  const title = (k: string) => meta.dimensions.find((d) => d.key === k)?.title ?? k
  return (
    <FilterEditor
      key={field}
      title={title(field)}
      field={field}
      fieldChoices={fields.map((f) => ({ key: f, title: title(f) }))}
      onFieldChange={setField}
      filter={filters[field] ?? {}}
      members={members}
      measures={meta.measures}
      onApply={(f) => {
        onFilterChange(field, f)
        close()
      }}
      onCancel={close}
    />
  )
}

/** Фільтр-кнопка для групи полів (рядки або стовпці) з вибором поля, як «Виділити поле» в Excel. */
function AxisFilter(props: FilterProps & { fields: string[]; label: string }) {
  return (
    <HeaderFilterButton label={props.label} active={props.fields.some((f) => isFilterActive(props.filters[f]))}>
      {(close) => <AxisFilterPanel {...props} close={close} />}
    </HeaderFilterButton>
  )
}

export function PivotTable({
  model,
  collapsed,
  onToggle,
  ...filterProps
}: FilterProps & {
  model: PivotModel
  collapsed: Set<string>
  onToggle: (id: string) => void
}) {
  const { rows, cols, measures, combos, tree } = model
  const { meta } = filterProps
  const measureMeta = measures.map((k) => meta.measures.find((m) => m.key === k))
  const mTitle = (i: number) => measureMeta[i]?.title ?? measures[i]

  const m = Math.max(measures.length, 1)
  const withTotalCol = cols.length > 0 && measures.length > 0
  const leafCount = combos.length * m + (withTotalCol ? measures.length : 0)
  const measureRow = measures.length > 1 || (cols.length === 0 && measures.length > 0)
  const headerRows: ReactNode[][] = []
  const th = "border-border/70 bg-muted border px-2 py-1 text-left font-semibold whitespace-nowrap"

  if (cols.length > 0) {
    headerRows.push([
      <th key="cols-label" colSpan={leafCount} className={th}>
        <span className="inline-flex items-center gap-2">
          Позначки стовпців
          <AxisFilter {...filterProps} fields={cols} label="Позначки стовпців" />
        </span>
      </th>,
    ])
    cols.forEach((_, level) => {
      const cells: ReactNode[] = []
      let i = 0
      while (i < combos.length) {
        const prefix = combos[i].slice(0, level + 1).join("\u0001")
        let j = i + 1
        while (j < combos.length && combos[j].slice(0, level + 1).join("\u0001") === prefix) j++
        cells.push(
          <th key={`${level}-${i}`} colSpan={(j - i) * m} className={cn(th, level < cols.length - 1 && "text-center")}>
            {model.caption(combos[i][level])}
          </th>
        )
        i = j
      }
      if (level === 0 && withTotalCol) {
        cells.push(
          <th key="total" rowSpan={cols.length} colSpan={measures.length} className={th}>
            Загальний підсумок
          </th>
        )
      }
      headerRows.push(cells)
    })
  }

  if (measureRow) {
    const cells: ReactNode[] = []
    combos.forEach((_, ci) => measures.forEach((_, mi) => cells.push(<th key={`${ci}-${mi}`} className={cn(th, "text-right")}>{mTitle(mi)}</th>)))
    if (cols.length === 0) measures.forEach((_, mi) => cells.push(<th key={`only-${mi}`} className={cn(th, "text-right")}>{mTitle(mi)}</th>))
    if (withTotalCol) measures.forEach((_, mi) => cells.push(<th key={`t-${mi}`} className={cn(th, "text-right")}>Σ {mTitle(mi)}</th>))
    headerRows.push(cells)
  }

  if (headerRows.length === 0) headerRows.push([])

  // Кут таблиці — «Позначки рядків» з фільтром, на всю висоту заголовка.
  headerRows[0].unshift(
    <th key="corner" rowSpan={headerRows.length} className={cn(th, "sticky left-0 z-20 min-w-56 align-bottom")}>
      <span className="inline-flex items-center gap-2">
        {rows.length > 0 ? "Позначки рядків" : measures.length === 1 && cols.length > 0 ? mTitle(0) : ""}
        {rows.length > 0 && <AxisFilter {...filterProps} fields={rows} label="Позначки рядків" />}
      </span>
    </th>
  )

  const cellsFor = (path: string[], key: string, bold: boolean) => {
    const td = cn("border-border/50 border px-2 py-0.5 text-right tabular-nums whitespace-nowrap", bold && "font-semibold")
    const out: ReactNode[] = []
    const push = (combo: string[] | null, mi: number, extra?: string) => {
      const v = model.value(path, combo, mi)
      out.push(
        <td key={`${key}-${combo?.join("|") ?? "t"}-${mi}`} className={cn(td, extra, v !== null && v < 0 && "text-destructive")}>
          {formatValue(v, measureMeta[mi])}
        </td>
      )
    }
    if (cols.length === 0) measures.forEach((_, mi) => push(null, mi))
    else {
      combos.forEach((combo) => measures.forEach((_, mi) => push(combo, mi)))
      if (withTotalCol) measures.forEach((_, mi) => push(null, mi, "bg-muted/30 font-semibold"))
    }
    return out
  }

  const renderNode = (node: RowNode): ReactNode => {
    const hasChildren = node.children.length > 0
    const isCollapsed = collapsed.has(node.id)
    return (
      <Fragment key={node.id}>
        <tr className="hover:bg-accent/40">
          <td className={cn("border-border/50 bg-background sticky left-0 z-[1] border px-2 py-0.5 whitespace-nowrap", hasChildren && "font-semibold")}>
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
              {model.caption(node.value)}
            </span>
          </td>
          {cellsFor(node.path, node.id, hasChildren)}
        </tr>
        {hasChildren && !isCollapsed && node.children.map(renderNode)}
      </Fragment>
    )
  }

  return (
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
          {cellsFor([], "grand", true)}
        </tr>
      </tbody>
    </table>
  )
}
