"use client"

import { useEffect, useMemo, useState, type ReactNode } from "react"
import { cn } from "cn"
import {
  Database,
  FileSpreadsheet,
  Filter,
  FlaskConical,
  ListCollapse,
  ListTree,
  LoaderCircle,
  PanelRightClose,
  PanelRightOpen,
  Plug,
  RefreshCw,
  TriangleAlert,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { ConnectDialog } from "./connect-dialog"
import { FieldPanel } from "./field-panel"
import { FiltersDialog } from "./filters-dialog"
import { mockInitialFilters, mockInitialLayout, mockMembers, mockMeta, mockQuery } from "./mock-cube"
import { olapApi } from "./olap-api"
import { collectParents, isFilterActive, PivotModel } from "./pivot"
import { PivotTable } from "./pivot-table"
import { emptyLayout, sourceKey, type Cells, type CubeMeta, type FieldFilter, type Filters, type Layout, type MembersResult, type Source } from "./types"
import { useLoad } from "./use-load"

function ToolButton({ label, onClick, children, active, disabled }: { label: string; onClick?: () => void; children: ReactNode; active?: boolean; disabled?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger render={<Button variant={active ? "secondary" : "ghost"} size="icon-sm" onClick={onClick} aria-label={label} disabled={disabled} />}>
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/** Завантажувач елементів поля з кешем (поза компонентом, щоб кеш жив між рендерами одного джерела). */
function createMembersLoader(source: Source, onCaptions: (captions: Record<string, string>) => void) {
  const cache = new Map<string, Promise<MembersResult>>()
  return (field: string) => {
    let p = cache.get(field)
    if (!p) {
      p = source.kind === "mock" ? Promise.resolve(mockMembers(field)) : olapApi.members(source.server, source.catalog, source.cube, field)
      p.then(
        (r) => onCaptions(Object.fromEntries(r.members.map((m) => [m.key, m.caption]))),
        () => cache.delete(field)
      )
      cache.set(field, p)
    }
    return p
  }
}

interface QueryResult {
  key: string
  layout: Layout
  cells?: Cells
  error?: string
}

/** Звіт з OLAP-куба: зведена таблиця + панель полів + фільтри. Джерело — тестові дані або куб SSAS. */
export function OlapReport() {
  const [source, setSource] = useState<Source>({ kind: "mock" })
  const [draft, setDraft] = useState<Layout>(mockInitialLayout)
  const [applied, setApplied] = useState<Layout>(mockInitialLayout)
  const [defer, setDefer] = useState(false)
  const [filters, setFilters] = useState<Filters>(mockInitialFilters)
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [panelOpen, setPanelOpen] = useState(true)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [filtersField, setFiltersField] = useState<string | undefined>()
  const [connectOpen, setConnectOpen] = useState(false)
  const [refreshTick, setRefreshTick] = useState(0)
  const [memberCaptions, setMemberCaptions] = useState<Record<string, string>>({})
  const [result, setResult] = useState<QueryResult | null>(null)

  const sKey = sourceKey(source)
  const olapMeta = useLoad<CubeMeta>(source.kind === "olap" ? `meta|${sKey}` : null, () =>
    source.kind === "olap" ? olapApi.fields(source.server, source.catalog, source.cube) : Promise.reject()
  )
  const meta: CubeMeta | undefined = source.kind === "mock" ? mockMeta : olapMeta.data

  const changeLayout = (next: Layout) => {
    setDraft(next)
    if (!defer) setApplied(next)
  }

  // Фільтр діє, поки поле є в макеті (як в Excel: прибрали поле — фільтр знято).
  const effectiveFilters = useMemo(() => {
    const used = new Set([...applied.filters, ...applied.rows, ...applied.cols])
    return Object.fromEntries(Object.entries(filters).filter(([k]) => used.has(k))) as Filters
  }, [filters, applied])

  // Елементи для списків у фільтрах — з кешем на поточне джерело.
  const loadMembers = useMemo(
    () => createMembersLoader(source, (captions) => setMemberCaptions((prev) => ({ ...prev, ...captions }))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sKey]
  )

  // Тестові дані — рахуємо одразу; OLAP — запит на бекенд при зміні макета/фільтрів.
  const mockCells = useMemo(() => (source.kind === "mock" ? mockQuery(applied, effectiveFilters) : null), [source.kind, applied, effectiveFilters])

  const includeKey = JSON.stringify(Object.entries(effectiveFilters).map(([k, f]) => [k, f?.include ?? null]))
  const queryKey =
    source.kind === "olap" && meta && applied.values.length > 0
      ? `${sKey}|${JSON.stringify(applied)}|${includeKey}|${refreshTick}`
      : null

  useEffect(() => {
    if (!queryKey || source.kind !== "olap") return
    const ctrl = new AbortController()
    const layout = applied
    olapApi.query(source.server, source.catalog, source.cube, layout, effectiveFilters, ctrl.signal).then(
      (cells) => setResult({ key: queryKey, layout, cells }),
      (e: unknown) => {
        if (!ctrl.signal.aborted) setResult((prev) => ({ key: queryKey, layout: prev?.layout ?? layout, cells: prev?.cells, error: e instanceof Error ? e.message : String(e) }))
      }
    )
    return () => ctrl.abort()
    // Запит залежить від того, що входить у queryKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryKey])

  const shown: { layout: Layout; cells: Cells } | null =
    source.kind === "mock"
      ? { layout: applied, cells: mockCells! }
      : result?.cells && result.key.startsWith(sKey + "|")
        ? { layout: result.layout, cells: result.cells }
        : null
  const loading = source.kind === "olap" && (olapMeta.loading || (!!queryKey && result?.key !== queryKey))
  const queryError = source.kind === "olap" && result?.key === queryKey ? result?.error : undefined

  const model = useMemo(() => {
    if (!shown) return null
    const captions = shown.cells.captions
    return new PivotModel(shown.cells, shown.layout, effectiveFilters, (k) => captions[k] ?? memberCaptions[k] ?? k)
  }, [shown?.cells, shown?.layout, effectiveFilters, memberCaptions]) // eslint-disable-line react-hooks/exhaustive-deps

  const setFieldFilter = (field: string, f: FieldFilter) => setFilters((prev) => ({ ...prev, [field]: f }))
  const activeCount = applied.filters.filter((f) => isFilterActive(filters[f])).length
  const dimTitle = (k: string) => meta?.dimensions.find((d) => d.key === k)?.title ?? k

  const filterSummary = (field: string) => {
    const f = filters[field]
    if (!f || !isFilterActive(f)) return "(Усі)"
    if (f.include?.length === 1 && !f.label) return memberCaptions[f.include[0]] ?? shown?.cells.captions[f.include[0]] ?? "(1 елемент)"
    return "(Кілька елементів)"
  }

  const openFilters = (field?: string) => {
    setFiltersField(field)
    setFiltersOpen(true)
  }

  const connect = (next: Source) => {
    setSource(next)
    const layout = next.kind === "mock" ? mockInitialLayout : emptyLayout
    setDraft(layout)
    setApplied(layout)
    setFilters(next.kind === "mock" ? mockInitialFilters : {})
    setCollapsed(new Set())
    setMemberCaptions({})
    setResult(null)
    setPanelOpen(true)
  }

  return (
    <div className="relative flex h-[calc(100svh-3.5rem)] min-h-0 flex-col overflow-hidden">
      <div className={cn("flex min-h-0 flex-1 flex-col gap-3 p-4 transition-[padding]", panelOpen && meta && "lg:pr-[356px]")}>
        {/* Панель інструментів */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="mr-2 flex min-w-0 items-center gap-2">
            {source.kind === "mock" ? <FlaskConical className="text-primary size-5 shrink-0" /> : <Database className="text-primary size-5 shrink-0" />}
            <div className="min-w-0">
              <h1 className="truncate text-lg leading-tight font-semibold">{source.kind === "olap" ? source.cube : mockMeta.title}</h1>
              <p className="text-muted-foreground truncate text-xs">
                {source.kind === "olap" ? `${source.server} · ${source.catalog}` : mockMeta.subtitle}
              </p>
            </div>
          </div>

          <Button variant="outline" size="sm" onClick={() => setConnectOpen(true)}>
            <Plug /> {source.kind === "olap" ? "Змінити куб" : "Підключити куб"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => openFilters()} disabled={!meta}>
            <Filter /> Фільтри
            {activeCount > 0 && <span className="bg-primary text-primary-foreground ml-1 rounded-full px-1.5 text-[10px] leading-4">{activeCount}</span>}
          </Button>
          {loading && <LoaderCircle className="text-muted-foreground size-4 animate-spin" aria-label="Завантаження" />}

          <div className="ml-auto flex items-center gap-1">
            <ToolButton label="Розгорнути все" onClick={() => setCollapsed(new Set())}>
              <ListTree />
            </ToolButton>
            <ToolButton label="Згорнути все" onClick={() => model && setCollapsed(new Set(collectParents(model.tree)))}>
              <ListCollapse />
            </ToolButton>
            <ToolButton label="Оновити дані" onClick={() => setRefreshTick((t) => t + 1)} disabled={source.kind !== "olap"}>
              <RefreshCw />
            </ToolButton>
            <ToolButton label="Експорт в Excel (ще не зроблено)" disabled>
              <FileSpreadsheet />
            </ToolButton>
            <ToolButton label={panelOpen ? "Сховати поля куба" : "Показати поля куба"} onClick={() => setPanelOpen((o) => !o)} active={panelOpen} disabled={!meta}>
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
                className={cn("hover:bg-accent flex items-center gap-2 rounded-md border px-2 py-1 text-xs", isFilterActive(filters[f]) && "border-primary/50 bg-primary/5")}
              >
                <span className="text-muted-foreground">{dimTitle(f)}:</span>
                <span className="font-medium">{filterSummary(f)}</span>
                <Filter className={cn("size-3", isFilterActive(filters[f]) ? "text-primary" : "text-muted-foreground")} />
              </button>
            ))}
          </div>
        )}

        {(olapMeta.error || queryError) && (
          <div className="bg-destructive/10 text-destructive flex items-start gap-2 rounded-md px-3 py-2 text-sm">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            <span className="whitespace-pre-wrap">{olapMeta.error ?? queryError}</span>
          </div>
        )}
        {shown?.cells.truncated && (
          <div className="flex items-center gap-2 rounded-md bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
            <TriangleAlert className="size-4" /> Забагато рядків — показано лише частину. Додайте фільтр або приберіть поле.
          </div>
        )}

        <div className={cn("min-h-0 flex-1 overflow-auto rounded-md border", loading && "opacity-60")}>
          {!meta ? (
            <div className="text-muted-foreground flex h-64 items-center justify-center gap-2 text-sm">
              {olapMeta.loading ? <><LoaderCircle className="size-4 animate-spin" /> Читаю структуру куба…</> : "Немає структури куба"}
            </div>
          ) : applied.values.length === 0 && applied.rows.length + applied.cols.length === 0 ? (
            <div className="text-muted-foreground flex h-64 flex-col items-center justify-center gap-1 text-center text-sm">
              <p>Щоб побудувати звіт, виберіть поля на панелі «Поля зведеної таблиці»:</p>
              <p>показник (Σ) — в «Значення», виміри — в «Рядки» чи «Стовпці».</p>
            </div>
          ) : source.kind === "olap" && applied.values.length === 0 ? (
            <div className="text-muted-foreground flex h-64 items-center justify-center text-sm">Додайте хоча б один показник (Σ) в область «Значення»</div>
          ) : model ? (
            <PivotTable
              model={model}
              meta={meta}
              filters={effectiveFilters}
              onFilterChange={setFieldFilter}
              loadMembers={loadMembers}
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
          ) : (
            <div className="text-muted-foreground flex h-64 items-center justify-center gap-2 text-sm">
              <LoaderCircle className="size-4 animate-spin" /> Виконую запит до куба…
            </div>
          )}
        </div>

        {source.kind === "olap" && shown?.cells.mdx && (
          <details className="text-muted-foreground text-xs">
            <summary className="cursor-pointer select-none">MDX-запит</summary>
            <pre className="bg-muted mt-1 max-h-48 overflow-auto rounded-md p-2 font-mono whitespace-pre-wrap">{shown.cells.mdx}</pre>
          </details>
        )}
      </div>

      {/* Панель полів — поверх контенту, справа */}
      {meta && (
        <div className={cn("absolute inset-y-0 right-0 z-20 transition-transform duration-200", panelOpen ? "translate-x-0" : "pointer-events-none translate-x-full")}>
          <FieldPanel
            key={sKey}
            meta={meta}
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
      )}

      {meta && (
        <FiltersDialog
          key={filtersOpen ? `filters-open-${filtersField ?? ""}` : "filters-closed"}
          open={filtersOpen}
          onOpenChange={setFiltersOpen}
          fields={applied.filters}
          initialField={filtersField}
          meta={meta}
          filters={filters}
          loadMembers={loadMembers}
          onFilterChange={setFieldFilter}
        />
      )}

      <ConnectDialog key={connectOpen ? "connect-open" : "connect-closed"} open={connectOpen} onOpenChange={setConnectOpen} current={source} onConnect={connect} />
    </div>
  )
}
