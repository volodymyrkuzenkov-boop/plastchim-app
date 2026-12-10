"use client"

import { useEffect, useRef, useState, type DragEvent } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { cn } from "cn"
import { ArrowLeft, ChevronDown, Copy, FolderInput, LoaderCircle, Pencil, Plus, Share2, Trash2, TriangleAlert, Users } from "lucide-react"

import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { AddSheetDialog } from "./add-sheet-dialog"
import { chartInfo, pivotInfo } from "./chart-catalog"
import { NameDialog } from "./name-dialog"
import { OlapReport } from "./olap-report"
import { reportsApi, type ReportDetail, type ReportSheet } from "./reports-api"
import { ShareDialog } from "./share-dialog"
import { emptyLayout, type Filters, type Layout } from "./types"

/** Відкладене збереження: остання зміна за `delay` мс іде на сервер, однакове значення вдруге не шлемо. */
function useDebouncedSaver<T>(initial: T, save: (value: T) => Promise<unknown>, onError: (e: unknown) => void, delay = 700) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  // Значення, яке вже лежить на сервері (щоб не зберігати те саме при відкритті).
  const last = useRef<string>(JSON.stringify(initial))
  useEffect(() => () => clearTimeout(timer.current), [])
  return {
    prime: (value: T) => {
      clearTimeout(timer.current)
      last.current = JSON.stringify(value)
    },
    push: (value: T) => {
      const json = JSON.stringify(value)
      if (json === last.current) return
      clearTimeout(timer.current)
      timer.current = setTimeout(() => {
        last.current = json
        save(value).catch(onError)
      }, delay)
    },
  }
}

/** Один аркуш: зведена таблиця. Автор зберігає структуру (куб, макет), кожен — свої фільтри. */
function SheetPane({
  sheet,
  canEdit,
  onError,
  onCubeSaved,
  onViewSaved,
}: {
  sheet: ReportSheet
  canEdit: boolean
  onError: (e: unknown) => void
  onCubeSaved: (cube: string) => void
  onViewSaved: (kind: ReportSheet["kind"], chart: ReportSheet["chart"]) => void
}) {
  const layoutSaver = useDebouncedSaver<Layout>(sheet.layout ?? emptyLayout, (l) => reportsApi.setSheetLayout(sheet.id, l), onError)
  const filterSaver = useDebouncedSaver<Filters>(sheet.filters ?? {}, (f) => reportsApi.saveSheetFilters(sheet.id, f), onError)

  return (
    <OlapReport
      initialCube={sheet.cube}
      initialLayout={sheet.layout ?? undefined}
      initialFilters={sheet.filters ?? undefined}
      canEditStructure={canEdit}
      initialView={{ kind: sheet.kind, chart: sheet.chart }}
      onViewChange={(v) => reportsApi.setSheetView(sheet.id, v.kind, v.chart).then(() => onViewSaved(v.kind, v.chart), onError)}
      onCubeChange={(cube) => {
        // Новий куб — макет скидається (так само робить і бекенд).
        layoutSaver.prime(emptyLayout)
        reportsApi.setSheetCube(sheet.id, cube).then(() => onCubeSaved(cube), onError)
      }}
      onLayoutChange={(l) => canEdit && layoutSaver.push(l)}
      onFiltersChange={(f) => filterSaver.push(f)}
    />
  )
}

type Dialog = { kind: "addSheet" } | { kind: "renameSheet"; sheet: ReportSheet } | { kind: "renameReport" } | { kind: "share" } | null

/**
 * Звіт як книга Excel: аркуші-вкладки внизу, кожен зі своїм кубом.
 * `section` — звідки відкрили (для посилання «назад»).
 */
export function ReportWorkbook({ section }: { section: "personal" | "shared" }) {
  const router = useRouter()
  const params = useParams<{ reportId: string }>()
  const reportId = Number(params.reportId)
  const [report, setReport] = useState<ReportDetail | null>(null)
  const [error, setError] = useState<string>()
  const [activeId, setActiveId] = useState<number | null>(null)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [dragSheet, setDragSheet] = useState<number | null>(null)
  const [menuSheet, setMenuSheet] = useState<number | null>(null)

  const showError = (e: unknown) => setError(e instanceof Error ? e.message : String(e))

  useEffect(() => {
    if (!Number.isInteger(reportId)) return
    let alive = true
    reportsApi.get(reportId).then(
      (r) => alive && (setReport(r), setError(undefined)),
      (e: unknown) => alive && showError(e)
    )
    return () => {
      alive = false
    }
  }, [reportId])

  if (!report) {
    return (
      <div className="text-muted-foreground flex h-64 items-center justify-center gap-2 text-sm">
        {error ? (
          <span className="text-destructive flex items-center gap-2">
            <TriangleAlert className="size-4" /> {error}
          </span>
        ) : (
          <>
            <LoaderCircle className="size-4 animate-spin" /> Відкриваю звіт…
          </>
        )}
      </div>
    )
  }

  const sheets = report.sheets
  const active = sheets.find((s) => s.id === activeId) ?? sheets[0]
  const updateSheets = (fn: (s: ReportSheet[]) => ReportSheet[]) => setReport((r) => (r ? { ...r, sheets: fn(r.sheets) } : r))

  const addSheet = (name: string, view: { kind: ReportSheet["kind"]; chart: ReportSheet["chart"] }) =>
    reportsApi.addSheet(report.id, name, view.kind, view.chart).then((s) => {
      updateSheets((list) => [...list, s])
      setActiveId(s.id)
    }, showError)

  const deleteSheet = (sheet: ReportSheet) => {
    if (!confirm(`Видалити аркуш «${sheet.name}»?`)) return
    reportsApi.deleteSheet(sheet.id).then(() => {
      updateSheets((list) => list.filter((s) => s.id !== sheet.id))
      if (active?.id === sheet.id) setActiveId(null)
    }, showError)
  }

  const dropSheet = (e: DragEvent, targetId: number) => {
    e.preventDefault()
    if (dragSheet === null || dragSheet === targetId) return
    const ids = sheets.map((s) => s.id).filter((id) => id !== dragSheet)
    ids.splice(ids.indexOf(targetId), 0, dragSheet)
    updateSheets((list) => ids.map((id) => list.find((s) => s.id === id)!))
    reportsApi.reorderSheets(report.id, ids).catch(showError)
    setDragSheet(null)
  }

  const owner = report.ownerName ?? report.ownerLogin

  return (
    <div className="flex h-[calc(100svh-3.5rem)] min-h-0 flex-col">
      {/* Заголовок звіту */}
      <div className="flex items-center gap-2 border-b px-4 py-2">
        <Button variant="ghost" size="icon-sm" nativeButton={false} render={<Link href={`/reports/${section}`} />} aria-label="До списку звітів">
          <ArrowLeft />
        </Button>
        <div className="min-w-0">
          <h1 className="truncate text-base leading-tight font-semibold">{report.name}</h1>
          <p className="text-muted-foreground truncate text-xs">
            {report.canEdit ? (report.isShared ? "Мій спільний звіт" : "Особистий звіт") : `Спільний звіт · автор: ${owner}`}
            {!report.canEdit && " · фільтри — тільки ваші, структуру змінює автор"}
          </p>
        </div>
        <div className="ml-auto flex gap-2">
          {report.canEdit && (
            <Button variant="ghost" size="sm" onClick={() => setDialog({ kind: "renameReport" })}>
              <Pencil /> Перейменувати
            </Button>
          )}
          {report.canEdit && report.isShared && (
            <Button variant="outline" size="sm" onClick={() => setDialog({ kind: "share" })}>
              <Users /> Доступ{report.shares?.length ? ` (${report.shares.length})` : ""}
            </Button>
          )}
          {/* Перенесення — той самий звіт в інший розділ; копія — незалежна, без синхронізації з оригіналом. */}
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
              <Copy /> Перенести / копіювати <ChevronDown />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {report.canEdit && !report.isShared && (
                <>
                  <DropdownMenuItem
                    onClick={() => {
                      if (!confirm("Перенести звіт у «Спільні»? В «Особистих» його більше не буде.")) return
                      reportsApi.moveToShared(report.id).then(() => {
                        setReport((r) => (r ? { ...r, isShared: true } : r))
                        router.replace(`/reports/shared/${report.id}`)
                      }, showError)
                    }}
                  >
                    <Share2 /> Перенести в спільні
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => reportsApi.copy(report.id, "shared").then((c) => router.push(`/reports/shared/${c.id}`), showError)}>
                    <Copy /> Скопіювати в спільні
                  </DropdownMenuItem>
                </>
              )}
              {report.canEdit && report.isShared && (
                <DropdownMenuItem
                  onClick={() => {
                    if (!confirm("Перенести звіт в «Особисті»? Ті, кому його надано, втратять доступ.")) return
                    reportsApi.moveToPersonal(report.id).then(() => {
                      setReport((r) => (r ? { ...r, isShared: false } : r))
                      router.replace(`/reports/personal/${report.id}`)
                    }, showError)
                  }}
                >
                  <FolderInput /> Перенести в особисті
                </DropdownMenuItem>
              )}
              {(report.isShared || !report.canEdit) && (
                <DropdownMenuItem onClick={() => reportsApi.copy(report.id, "personal").then((c) => router.push(`/reports/personal/${c.id}`), showError)}>
                  <Copy /> Скопіювати в особисті
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {error && (
        <div className="bg-destructive/10 text-destructive mx-4 mt-2 flex items-start gap-2 rounded-md px-3 py-2 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {error}
          <button type="button" className="ml-auto text-xs underline" onClick={() => setError(undefined)}>
            Закрити
          </button>
        </div>
      )}

      {/* Активний аркуш; key — щоб при перемиканні вкладки стан не змішувався */}
      <div className="min-h-0 flex-1">
        {active && (
          <SheetPane
            key={active.id}
            sheet={active}
            canEdit={report.canEdit}
            onError={showError}
            onCubeSaved={(cube) => updateSheets((list) => list.map((s) => (s.id === active.id ? { ...s, cube, layout: null } : s)))}
            onViewSaved={(kind, chart) => updateSheets((list) => list.map((s) => (s.id === active.id ? { ...s, kind, chart } : s)))}
          />
        )}
      </div>

      {/* Вкладки аркушів — як в Excel */}
      <div className="bg-muted/40 flex items-stretch gap-0.5 overflow-x-auto border-t px-2" role="tablist" aria-label="Аркуші звіту">
        {sheets.map((s) => {
          const selected = s.id === active?.id
          const TabIcon = s.kind === "chart" && s.chart ? chartInfo(s.chart.type).icon : pivotInfo.icon
          const tab = (
            <button
              type="button"
              role="tab"
              aria-selected={selected}
              draggable={report.canEdit}
              onDragStart={() => setDragSheet(s.id)}
              onDragOver={(e) => dragSheet !== null && e.preventDefault()}
              onDrop={(e) => dropSheet(e, s.id)}
              onClick={() => setActiveId(s.id)}
              onDoubleClick={() => report.canEdit && setDialog({ kind: "renameSheet", sheet: s })}
              title={s.cube ? `Куб: ${s.cube}` : "Куб не підключено"}
              className={cn(
                "-mt-px flex max-w-52 shrink-0 items-center gap-1.5 border-x border-b border-transparent px-3 py-1.5 text-xs",
                selected ? "bg-background border-border text-foreground border-t-primary border-t-2 font-medium" : "text-muted-foreground hover:bg-accent"
              )}
            >
              <TabIcon className="size-3.5 shrink-0 opacity-70" />
              <span className="truncate">{s.name}</span>
            </button>
          )
          if (!report.canEdit) return <span key={s.id}>{tab}</span>
          return (
            // Правий клік — меню аркуша, подвійний клік — перейменування (як в Excel).
            <DropdownMenu key={s.id} open={menuSheet === s.id} onOpenChange={(o) => setMenuSheet(o ? s.id : null)}>
              <span
                className="relative flex"
                onContextMenu={(e) => {
                  e.preventDefault()
                  setMenuSheet(s.id)
                }}
              >
                {tab}
                <DropdownMenuTrigger
                  render={<span className="pointer-events-none absolute inset-0" aria-hidden />}
                  nativeButton={false}
                  tabIndex={-1}
                />
              </span>
              <DropdownMenuContent side="top" align="start">
                <DropdownMenuItem onClick={() => setDialog({ kind: "renameSheet", sheet: s })}>
                  <Pencil /> Перейменувати
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" disabled={sheets.length <= 1} onClick={() => deleteSheet(s)}>
                  <Trash2 /> Видалити аркуш
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )
        })}
        {report.canEdit && (
          <Button variant="ghost" size="icon-sm" className="my-0.5 shrink-0" onClick={() => setDialog({ kind: "addSheet" })} aria-label="Новий аркуш" title="Новий аркуш: таблиця або діаграма">
            <Plus />
          </Button>
        )}
      </div>

      <AddSheetDialog
        key={dialog?.kind === "addSheet" ? "add-open" : "add-closed"}
        open={dialog?.kind === "addSheet"}
        onOpenChange={(o) => !o && setDialog(null)}
        defaultName={`Аркуш ${sheets.length + 1}`}
        onSubmit={(name, view) => void addSheet(name, view)}
      />
      <NameDialog
        open={dialog?.kind === "renameSheet"}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Перейменувати аркуш"
        maxLength={100}
        initial={dialog?.kind === "renameSheet" ? dialog.sheet.name : ""}
        onSubmit={(name) => {
          if (dialog?.kind !== "renameSheet") return
          const id = dialog.sheet.id
          reportsApi.renameSheet(id, name).then(() => updateSheets((list) => list.map((s) => (s.id === id ? { ...s, name } : s))), showError)
        }}
      />
      <NameDialog
        open={dialog?.kind === "renameReport"}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Перейменувати звіт"
        initial={report.name}
        onSubmit={(name) => reportsApi.rename(report.id, name).then(() => setReport((r) => (r ? { ...r, name } : r)), showError)}
      />
      {report.canEdit && report.isShared && (
        <ShareDialog
          key={dialog?.kind === "share" ? "share-open" : "share-closed"}
          open={dialog?.kind === "share"}
          onOpenChange={(o) => !o && setDialog(null)}
          report={report}
          onSaved={(shares) => setReport((r) => (r ? { ...r, shares } : r))}
        />
      )}
    </div>
  )
}
