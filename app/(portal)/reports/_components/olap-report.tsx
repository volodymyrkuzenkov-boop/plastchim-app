"use client"

import { useEffect, useEffectEvent, useMemo, useState, type ReactNode } from "react"
import { cn } from "cn"
import {
  Database,
  FileSpreadsheet,
  Filter,
  ListCollapse,
  ListTree,
  Lock,
  LoaderCircle,
  PanelRightClose,
  PanelRightOpen,
  Plug,
  RefreshCw,
  TriangleAlert,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { chartZoneTitles } from "./chart-catalog"
import { ChartView } from "./chart-view"
import { ConnectDialog } from "./connect-dialog"
import { FieldPanel } from "./field-panel"
import { FiltersDialog } from "./filters-dialog"
import { olapApi, type OlapConfig } from "./olap-api"
import { collectParents, isFilterActive, PivotModel } from "./pivot"
import { PivotTable } from "./pivot-table"
import { emptyLayout, sourceKey, type Cells, type CubeMeta, type FieldFilter, type Filters, type Layout, type MembersResult, type Source } from "./types"
import { useLoad } from "./use-load"
import { ChartBuilderDialog } from "./chart-builder-dialog"
import { demoMeta, demoModel } from "./chart-demo"
import { ViewMenu, type SheetView } from "./view-picker"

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
function createMembersLoader(source: Source | null, onCaptions: (captions: Record<string, string>) => void) {
  const cache = new Map<string, Promise<MembersResult>>()
  return (field: string) => {
    let p = cache.get(field)
    if (!p) {
      p = source ? olapApi.members(source.cube, field) : Promise.reject(new Error("Куб не підключено"))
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

export interface OlapReportProps {
  /** Куб, збережений в аркуші звіту (сервер і база — з конфігу бекенду). */
  initialCube?: string | null
  /** Макет — спільна структура аркуша. */
  initialLayout?: Layout
  /** Фільтри — особисті для кожного користувача. */
  initialFilters?: Filters
  /** false — структуру (куб, поля, макет) змінювати не можна: це чужий спільний звіт. Фільтри працюють. */
  canEditStructure?: boolean
  /** Що показує аркуш: зведена таблиця або діаграма (спільне, змінює автор). */
  initialView?: SheetView
  onViewChange?: (view: SheetView) => void
  onCubeChange?: (cube: string) => void
  onLayoutChange?: (layout: Layout) => void
  onFiltersChange?: (filters: Filters) => void
}

/** Звіт з OLAP-куба: зведена таблиця + панель полів + фільтри. Джерело — куб SSAS. */
export function OlapReport({
  initialCube = null,
  initialLayout = emptyLayout,
  initialFilters = {},
  canEditStructure = true,
  initialView,
  onViewChange,
  onCubeChange,
  onLayoutChange,
  onFiltersChange,
}: OlapReportProps = {}) {
  const [source, setSource] = useState<Source | null>(initialCube ? { server: "", catalog: "", cube: initialCube } : null)
  const [draft, setDraft] = useState<Layout>(initialLayout)
  const [applied, setApplied] = useState<Layout>(initialLayout)
  const [defer, setDefer] = useState(false)
  const [filters, setFilters] = useState<Filters>(initialFilters)
  const [view, setView] = useState<SheetView>(initialView ?? { kind: "pivot", chart: null })
  const isChart = view.kind === "chart" && !!view.chart
  const changeView = (next: SheetView) => {
    setView(next)
    onViewChange?.(next)
  }

  // Конструктор «Тип і поля»: зміни застосовуються одразу, «Скасувати» повертає знімок на момент відкриття.
  // bg — знімок аркуша на момент відкриття: за вікном нічого не перемальовується, нове з'являється після «Готово».
  const [builder, setBuilder] = useState<{ layout: Layout; view: SheetView; bg: ReactNode } | null>(null)
  const openBuilder = (bg: ReactNode) => {
    setBuilder({ layout: draft, view, bg })
    setPanelOpen(false)
  }
  const applyNow = (next: Layout) => {
    setDraft(next)
    setApplied(next)
  }
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [panelOpen, setPanelOpen] = useState(true)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [filtersField, setFiltersField] = useState<string | undefined>()
  // Якщо куб ще не підключено — одразу пропонуємо (тільки тому, хто може змінювати структуру).
  const [connectOpen, setConnectOpen] = useState(!initialCube && canEditStructure)
  const [refreshTick, setRefreshTick] = useState(0)
  const [memberCaptions, setMemberCaptions] = useState<Record<string, string>>({})
  const [result, setResult] = useState<QueryResult | null>(null)

  const sKey = sourceKey(source)
  // Сервер і база для підпису: з вибору куба або з конфігу бекенду (для куба, збереженого у звіті).
  const cfg = useLoad<OlapConfig>(source && !source.server ? "config" : null, olapApi.config)
  const where = source ? `${source.server || cfg.data?.server || "…"} · ${source.catalog || cfg.data?.catalog || "…"}` : ""
  const olapMeta = useLoad<CubeMeta>(source ? `meta|${sKey}` : null, () =>
    source ? olapApi.fields(source.cube, where) : Promise.reject()
  )
  const meta: CubeMeta | undefined = olapMeta.data

  // Повідомляємо власника (аркуш звіту) про зміни — він вирішує, що й коли зберегти.
  const notifyLayout = useEffectEvent((layout: Layout) => onLayoutChange?.(layout))
  const notifyFilters = useEffectEvent((f: Filters) => onFiltersChange?.(f))
  useEffect(() => notifyLayout(applied), [applied])
  useEffect(() => notifyFilters(filters), [filters])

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

  // Запит на бекенд при зміні макета/фільтрів (і по кнопці «Оновити»).

  const includeKey = JSON.stringify(Object.entries(effectiveFilters).map(([k, f]) => [k, f?.include ?? null]))
  const queryKey =
    source && meta && applied.values.length > 0
      ? `${sKey}|${JSON.stringify(applied)}|${includeKey}|${refreshTick}`
      : null

  useEffect(() => {
    if (!queryKey || !source) return
    const ctrl = new AbortController()
    const layout = applied
    olapApi.query(source.cube, layout, effectiveFilters, ctrl.signal).then(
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
    result?.cells && result.key.startsWith(sKey + "|") ? { layout: result.layout, cells: result.cells } : null
  const loading = !!source && (olapMeta.loading || (!!queryKey && result?.key !== queryKey))
  const queryError = result?.key === queryKey ? result?.error : undefined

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
    onCubeChange?.(next.cube)
    setDraft(emptyLayout)
    setApplied(emptyLayout)
    setFilters({})
    setCollapsed(new Set())
    setMemberCaptions({})
    setResult(null)
    setPanelOpen(true)
  }

  // Поки не вибрано жодного показника — показуємо вигляд на демо-даних, щоб було видно, що вийде.
  const demoPreview = (
    <div className="flex flex-col" style={{ height: "100%", minHeight: 300 }}>
      <div className="bg-muted text-muted-foreground border-b px-3 py-1.5 text-xs">
        <b>Демо-дані</b> для наочності.{" "}
        {isChart
          ? "Додайте показник (Σ) в «Показники», вимір — в «Категорії», за потреби ще один — в «Серії»."
          : "Додайте показник (Σ) в «Значення», виміри — в «Рядки» чи «Стовпці»."}
      </div>
      <div className="relative min-h-0 flex-1 overflow-auto opacity-80">
        {isChart ? (
          <ChartView model={demoModel(view.chart!.type)} meta={demoMeta} config={view.chart!} />
        ) : (
          <PivotTable model={demoModel("bar")} meta={demoMeta} filters={{}} onFilterChange={() => {}} loadMembers={async () => ({ members: [], truncated: false })} collapsed={new Set()} onToggle={() => {}} />
        )}
      </div>
    </div>
  )

  // Вміст аркуша (таблиця / діаграма / підказки) — і на аркуші, і в попередньому перегляді конструктора.
  const body = (
    <>
      {!meta ? (
            <div className="text-muted-foreground flex h-64 items-center justify-center gap-2 text-sm">
              {!source ? (
                canEditStructure ? (
                  <Button variant="outline" onClick={() => setConnectOpen(true)}>
                    <Plug /> Підключити куб
                  </Button>
                ) : (
                  "Автор ще не підключив куб до цього аркуша"
                )
              ) : olapMeta.loading ? (
                <>
                  <LoaderCircle className="size-4 animate-spin" /> Читаю структуру куба…
                </>
              ) : (
                "Немає структури куба"
              )}
            </div>
          ) : applied.values.length === 0 && applied.rows.length + applied.cols.length === 0 && !canEditStructure ? (
            <div className="text-muted-foreground flex h-64 items-center justify-center text-sm">Автор ще не побудував цей аркуш</div>
          ) : applied.values.length === 0 ? (
            demoPreview
          ) : model && isChart ? (
            <ChartView model={model} meta={meta} config={view.chart!} />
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
    </>
  )

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden">
      <div className={cn("flex min-h-0 flex-1 flex-col gap-3 p-4 transition-[padding]", panelOpen && meta && canEditStructure && "lg:pr-[356px]")}>
        {/* Панель інструментів */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="mr-2 flex min-w-0 items-center gap-2">
            <Database className="text-primary size-5 shrink-0" />
            <div className="min-w-0">
              <h1 className="truncate text-lg leading-tight font-semibold">{source ? source.cube : "Звіт з OLAP-куба"}</h1>
              <p className="text-muted-foreground truncate text-xs">
                {source ? where : "Куб не підключено"}
              </p>
            </div>
          </div>

          {canEditStructure && (
            <Button variant="outline" size="sm" onClick={() => setConnectOpen(true)}>
              <Plug /> {source ? "Змінити куб" : "Підключити куб"}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => openFilters()} disabled={!meta}>
            <Filter /> Фільтри
            {activeCount > 0 && <span className="bg-primary text-primary-foreground ml-1 rounded-full px-1.5 text-[10px] leading-4">{activeCount}</span>}
          </Button>
          {canEditStructure && <ViewMenu value={view} onChange={changeView} onOpen={() => openBuilder(body)} disabled={!meta} />}
          {loading && <LoaderCircle className="text-muted-foreground size-4 animate-spin" aria-label="Завантаження" />}

          <div className="ml-auto flex items-center gap-1">
            {!isChart && (
              <>
                <ToolButton label="Розгорнути все" onClick={() => setCollapsed(new Set())}>
                  <ListTree />
                </ToolButton>
                <ToolButton label="Згорнути все" onClick={() => model && setCollapsed(new Set(collectParents(model.tree)))}>
                  <ListCollapse />
                </ToolButton>
              </>
            )}
            <ToolButton label="Оновити дані" onClick={() => setRefreshTick((t) => t + 1)} disabled={!source}>
              <RefreshCw />
            </ToolButton>
            <ToolButton label="Експорт в Excel (ще не зроблено)" disabled>
              <FileSpreadsheet />
            </ToolButton>
            {canEditStructure && (
              <ToolButton label={panelOpen ? "Сховати поля куба" : "Показати поля куба"} onClick={() => setPanelOpen((o) => !o)} active={panelOpen} disabled={!meta}>
                {panelOpen ? <PanelRightClose /> : <PanelRightOpen />}
              </ToolButton>
            )}
          </div>
        </div>

        {/* Фільтри звіту — як рядки над зведеною таблицею в Excel; клік відкриває модальне вікно */}
        {(applied.filters.length > 0 || !!meta?.fixed.length) && (
          <div className="flex flex-wrap gap-2">
            {meta?.fixed.map((f) => (
              <span
                key={f.title}
                title="Обов'язковий фільтр — задається в налаштуваннях сервера"
                className="bg-muted/60 text-muted-foreground flex items-center gap-2 rounded-md border px-2 py-1 text-xs"
              >
                <Lock className="size-3" />
                <span>{f.title}:</span>
                <span className="text-foreground font-medium">{f.caption}</span>
              </span>
            ))}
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
          {builder ? builder.bg : body}
        </div>

        {shown?.cells.mdx && (
          <details className="text-muted-foreground text-xs">
            <summary className="cursor-pointer select-none">MDX-запит</summary>
            <pre className="bg-muted mt-1 max-h-48 overflow-auto rounded-md p-2 font-mono whitespace-pre-wrap">{shown.cells.mdx}</pre>
          </details>
        )}
      </div>

      {/* Панель полів — поверх контенту, справа (тільки для того, хто змінює структуру) */}
      {meta && canEditStructure && (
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
            title={isChart ? "Поля діаграми" : undefined}
            zoneNames={isChart ? chartZoneTitles : undefined}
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

      {meta && canEditStructure && builder && (
        <ChartBuilderDialog
          open
          view={view}
          onViewChange={changeView}
          meta={meta}
          layout={draft}
          onLayoutChange={applyNow}
          preview={body}
          loading={loading}
          onCancel={() => {
            applyNow(builder.layout)
            if (JSON.stringify(builder.view) !== JSON.stringify(view)) changeView(builder.view)
            setBuilder(null)
          }}
          onDone={() => setBuilder(null)}
        />
      )}

      {canEditStructure && <ConnectDialog key={connectOpen ? "connect-open" : "connect-closed"} open={connectOpen} onOpenChange={setConnectOpen} current={source} onConnect={connect} />}
    </div>
  )
}
