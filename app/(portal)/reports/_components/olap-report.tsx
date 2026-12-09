"use client"

import { useMemo, useState } from "react"
import { cn } from "cn"
import {
  Database,
  FileSpreadsheet,
  Filter,
  ListCollapse,
  ListTree,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { facts as allFacts, fieldTitle, formatDim, type DimKey } from "./cube-data"
import { FieldPanel } from "./field-panel"
import { FiltersDialog } from "./filters-dialog"
import { buildRowTree, filterFacts, isFilterActive, type FieldFilter, type Filters, type Layout, type RowNode } from "./pivot"
import { PivotTable } from "./pivot-table"

// Стартовий макет — як у прикладі з Excel: фільтри Компанія/Рік, рядки Рахунок ГК → День → Фактура, значення Прод Eur.
const initialLayout: Layout = {
  filters: ["company", "year"],
  cols: [],
  rows: ["account", "day", "invoice"],
  values: ["salesEur"],
}

const initialFilters: Filters = {
  company: { include: ["PLASTCHIM UKRAINE"] },
  year: { include: ["2026"] },
}

function collectParents(nodes: RowNode[], out: string[] = []) {
  for (const n of nodes) {
    if (n.children.length) {
      out.push(n.id)
      collectParents(n.children, out)
    }
  }
  return out
}

function filterSummary(field: DimKey, f?: FieldFilter) {
  if (!f || !isFilterActive(f)) return "(Усі)"
  if (f.include?.length === 1 && !f.label) return formatDim(field, f.include[0])
  return "(Кілька елементів)"
}

function ToolButton({ label, onClick, children, active }: { label: string; onClick?: () => void; children: React.ReactNode; active?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger render={<Button variant={active ? "secondary" : "ghost"} size="icon-sm" onClick={onClick} aria-label={label} />}>
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/** ПРОТОТИП звіту з OLAP-куба: зведена таблиця + панель полів + фільтри (дані тестові). */
export function OlapReport() {
  const [draft, setDraft] = useState<Layout>(initialLayout)
  const [applied, setApplied] = useState<Layout>(initialLayout)
  const [defer, setDefer] = useState(false)
  const [filters, setFilters] = useState<Filters>(initialFilters)
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [panelOpen, setPanelOpen] = useState(true)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [filtersField, setFiltersField] = useState<DimKey | undefined>()

  const changeLayout = (next: Layout) => {
    setDraft(next)
    if (!defer) setApplied(next)
  }

  // Фільтр діє, поки поле є в макеті (як в Excel: прибрали поле — фільтр знято).
  const effectiveFilters = useMemo(() => {
    const used = new Set<DimKey>([...applied.filters, ...applied.rows, ...applied.cols])
    return Object.fromEntries(Object.entries(filters).filter(([k]) => used.has(k as DimKey))) as Filters
  }, [filters, applied])

  const facts = useMemo(() => filterFacts(allFacts, effectiveFilters), [effectiveFilters])
  const tree = useMemo(() => buildRowTree(facts, applied.rows, effectiveFilters), [facts, applied.rows, effectiveFilters])

  const setFieldFilter = (field: DimKey, f: FieldFilter) => setFilters((prev) => ({ ...prev, [field]: f }))

  const activeCount = applied.filters.filter((f) => isFilterActive(filters[f])).length

  const openFilters = (field?: DimKey) => {
    setFiltersField(field)
    setFiltersOpen(true)
  }

  return (
    <div className="relative flex h-[calc(100svh-3.5rem)] min-h-0 flex-col overflow-hidden">
      <div className={cn("flex min-h-0 flex-1 flex-col gap-3 p-4 transition-[padding]", panelOpen && "lg:pr-[356px]")}>
        {/* Панель інструментів */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="mr-2 flex items-center gap-2">
            <Database className="text-primary size-5" />
            <div>
              <h1 className="text-lg leading-tight font-semibold">Продажі</h1>
              <p className="text-muted-foreground text-xs">Куб «Sales» · тестові дані (прототип)</p>
            </div>
          </div>

          <Button variant="outline" size="sm" onClick={() => openFilters()}>
            <Filter /> Фільтри
            {activeCount > 0 && (
              <span className="bg-primary text-primary-foreground ml-1 rounded-full px-1.5 text-[10px] leading-4">{activeCount}</span>
            )}
          </Button>

          <div className="ml-auto flex items-center gap-1">
            <ToolButton label="Розгорнути все" onClick={() => setCollapsed(new Set())}>
              <ListTree />
            </ToolButton>
            <ToolButton label="Згорнути все" onClick={() => setCollapsed(new Set(collectParents(tree)))}>
              <ListCollapse />
            </ToolButton>
            <ToolButton label="Оновити дані (прототип)">
              <RefreshCw />
            </ToolButton>
            <ToolButton label="Експорт в Excel (прототип)">
              <FileSpreadsheet />
            </ToolButton>
            <ToolButton
              label={panelOpen ? "Сховати поля куба" : "Показати поля куба"}
              onClick={() => setPanelOpen((o) => !o)}
              active={panelOpen}
            >
              {panelOpen ? <PanelRightClose /> : <PanelRightOpen />}
            </ToolButton>
          </div>
        </div>

        {/* Фільтри звіту — як рядки над зведеною таблицею в Excel; клік відкриває модальне вікно */}
        {applied.filters.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {applied.filters.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => openFilters(f)}
                className={cn(
                  "hover:bg-accent flex items-center gap-2 rounded-md border px-2 py-1 text-xs",
                  isFilterActive(filters[f]) && "border-primary/50 bg-primary/5"
                )}
              >
                <span className="text-muted-foreground">{fieldTitle(f)}:</span>
                <span className="font-medium">{filterSummary(f, filters[f])}</span>
                <Filter className={cn("size-3", isFilterActive(filters[f]) ? "text-primary" : "text-muted-foreground")} />
              </button>
            ))}
          </div>
        )}

        <PivotTable
          layout={applied}
          facts={facts}
          allFacts={allFacts}
          filters={effectiveFilters}
          onFilterChange={setFieldFilter}
          collapsed={collapsed}
          onToggle={(id) =>
            setCollapsed((prev) => {
              const next = new Set(prev)
              if (next.has(id)) next.delete(id)
              else next.add(id)
              return next
            })
          }
        />
      </div>

      {/* Панель полів — поверх контенту, справа */}
      <div
        className={cn(
          "absolute inset-y-0 right-0 z-20 transition-transform duration-200",
          panelOpen ? "translate-x-0" : "pointer-events-none translate-x-full"
        )}
      >
        <FieldPanel
          layout={draft}
          onLayoutChange={changeLayout}
          defer={defer}
          onDeferChange={(d) => {
            setDefer(d)
            if (!d) setApplied(draft)
          }}
          dirty={draft !== applied}
          onUpdate={() => setApplied(draft)}
          onClose={() => setPanelOpen(false)}
        />
      </div>

      <FiltersDialog
        key={filtersOpen ? `open-${filtersField ?? ""}` : "closed"}
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        fields={applied.filters}
        initialField={filtersField}
        filters={filters}
        allFacts={allFacts}
        onFilterChange={setFieldFilter}
      />
    </div>
  )
}
